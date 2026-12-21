import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';
import { notifyDatabaseUrl } from '../notification/pg-pool.provider.js';
import { CatalogSyncService } from './catalog-sync.service.js';
import { KG_CATALOG_SYNC_CRON, KG_CATALOG_SYNC_QUEUE, KG_INGEST_QUEUE } from './knowledge.constants.js';
import { KnowledgeIngestService } from './knowledge-ingest.service.js';

/**
 * Ingest and catalog sync run as pg-boss jobs, not inside the HTTP request: they take seconds to
 * minutes (embedding, Claude extraction, many gRPC reads), and with several gateway instances the
 * queue makes sure each runs once. `stately` keeps at most one queued and one running job per
 * source, so ten quick edits in a row cost one extra ingest, not ten.
 */
@Injectable()
export class KnowledgeJobsService implements OnModuleDestroy {
  private readonly logger = new Logger(KnowledgeJobsService.name);
  private boss: PgBoss | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly ingest: KnowledgeIngestService,
    private readonly catalog: CatalogSyncService,
  ) {}

  async start(): Promise<void> {
    if (this.boss) return;
    const boss = new PgBoss({ connectionString: notifyDatabaseUrl(this.config), schema: 'pgboss', max: 3 });
    boss.on('error', (err) => this.logger.error(`pg-boss: ${err.message}`));
    await boss.start();

    await boss.createQueue(KG_INGEST_QUEUE, { policy: 'stately', retryLimit: 3, retryDelay: 30, retryBackoff: true, expireInSeconds: 30 * 60 });
    await boss.createQueue(KG_CATALOG_SYNC_QUEUE, { policy: 'stately', retryLimit: 2, retryDelay: 60, expireInSeconds: 30 * 60 });

    await boss.work<{ sourceId: string }>(KG_INGEST_QUEUE, { batchSize: 1 }, async ([job]) => {
      await this.ingest.ingest(job.data.sourceId);
    });
    await boss.work(KG_CATALOG_SYNC_QUEUE, { batchSize: 1 }, async () => {
      await this.catalog.sync();
    });
    await boss.schedule(KG_CATALOG_SYNC_QUEUE, KG_CATALOG_SYNC_CRON);

    this.boss = boss;
    this.logger.log(`Knowledge jobs started (catalog sync cron "${KG_CATALOG_SYNC_CRON}")`);
  }

  async onModuleDestroy() {
    await this.boss?.stop({ graceful: true, timeout: 10_000 }).catch(() => undefined);
  }

  async enqueueIngest(sourceId: string): Promise<void> {
    if (!this.boss) throw new Error('Knowledge jobs are not started');
    await this.boss.send(KG_INGEST_QUEUE, { sourceId }, { singletonKey: sourceId });
  }

  async enqueueCatalogSync(): Promise<void> {
    if (!this.boss) throw new Error('Knowledge jobs are not started');
    await this.boss.send(KG_CATALOG_SYNC_QUEUE, {}, { singletonKey: 'catalog' });
  }
}
