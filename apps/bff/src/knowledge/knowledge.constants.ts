import { Logger, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { notifyDatabaseUrl } from '../notification/pg-pool.provider.js';

export const KG_PG_POOL = Symbol('KG_PG_POOL');

/** Source id of the graph slice generated from the ticket DB. */
export const CATALOG_SOURCE_ID = 'catalog:ticket-network';

/** pg-boss queues: one ingest per source, one catalog sync at a time. */
export const KG_INGEST_QUEUE = 'knowledge.ingest';
export const KG_CATALOG_SYNC_QUEUE = 'knowledge.catalog-sync';
/** Re-sync the catalog at minute 15 of every hour (new trips, price changes). */
export const KG_CATALOG_SYNC_CRON = '15 * * * *';

/** The knowledge graph lives in the same Postgres as the notifications, in its own `kg` schema. */
export const kgPoolProvider: Provider = {
  provide: KG_PG_POOL,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const pool = new pg.Pool({ connectionString: notifyDatabaseUrl(config), max: 4 });
    pool.on('error', (err) => new Logger('KnowledgePgPool').error(`Idle client error: ${err.message}`));
    return pool;
  },
};
