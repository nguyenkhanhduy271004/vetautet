import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { chunkMarkdown } from './chunker.js';
import { EmbedderService } from './embedder.service.js';
import { GraphIndex, type SearchOptions } from './graph-index.js';
import { KnowledgeJobsService } from './knowledge-jobs.service.js';
import { KnowledgeRepository } from './knowledge.repository.js';
import type { ChunkExtraction, RetrievalResult } from './knowledge.types.js';

const RELOAD_CHECK_MS = 30_000;
const KNOWLEDGE_DIR = join(process.cwd(), 'knowledge');

/** Seed extractions shipped with the sample policies, keyed by chunk id with the hash they were made from. */
type SeedExtractions = Record<string, { hash: string } & ChunkExtraction>;

/**
 * Owns the in-memory graph index and answers searches from it. Boots in the background (a Postgres
 * outage must not stop the gateway), seeds the sample policies into an empty store, and reloads the
 * index whenever any instance finishes an ingest (checked every 30 s, one cheap query).
 */
@Injectable()
export class KnowledgeService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(KnowledgeService.name);
  private index: GraphIndex | null = null;
  private loadedVersion = '';
  private timer: NodeJS.Timeout | null = null;
  private destroyed = false;

  constructor(
    private readonly repository: KnowledgeRepository,
    private readonly embedder: EmbedderService,
    private readonly jobs: KnowledgeJobsService,
  ) {}

  onApplicationBootstrap() {
    void this.boot();
  }

  onModuleDestroy() {
    this.destroyed = true;
    if (this.timer) clearTimeout(this.timer);
  }

  get ready(): boolean {
    return this.index !== null;
  }

  get stats() {
    return { ready: this.ready, version: this.loadedVersion, ...(this.index?.stats ?? { chunks: 0, entities: 0, relations: 0 }) };
  }

  async search(query: string, options?: SearchOptions): Promise<RetrievalResult> {
    if (!this.index) throw new Error('The knowledge base is still loading');
    const vector = await this.embedder.embedOne(query, 'query');
    return this.index.search(query, vector, options);
  }

  /** Forces a reload now (after an admin action on this instance), instead of waiting for the poll. */
  async reload(): Promise<void> {
    const version = await this.repository.version();
    const snapshot = await this.repository.loadGraph();
    this.index = new GraphIndex(snapshot);
    this.loadedVersion = version;
    const { chunks, entities, relations } = this.index.stats;
    this.logger.log(`Knowledge index loaded: ${chunks} chunks, ${entities} entities, ${relations} relations`);
  }

  private async boot(attempt = 0): Promise<void> {
    try {
      await this.repository.ensureSchema();
      await this.jobs.start();
      if ((await this.repository.countSources()) === 0) await this.seed();
      await this.reload();
      this.scheduleCheck();
    } catch (err) {
      if (this.destroyed) return;
      const delay = Math.min(60_000, 2_000 * 2 ** attempt);
      this.logger.error(`Knowledge base failed to start (${(err as Error).message}); retry in ${delay}ms`);
      this.timer = setTimeout(() => void this.boot(attempt + 1), delay);
    }
  }

  private scheduleCheck() {
    if (this.destroyed) return;
    this.timer = setTimeout(async () => {
      try {
        if ((await this.repository.version()) !== this.loadedVersion) await this.reload();
      } catch (err) {
        this.logger.warn(`Knowledge reload check failed: ${(err as Error).message}`);
      }
      this.scheduleCheck();
    }, RELOAD_CHECK_MS);
  }

  /**
   * First start on an empty store: import knowledge/policies/*.md and the extractions shipped for
   * them (so the sample graph builds without calling Claude), then queue their ingest and a catalog sync.
   */
  private async seed(): Promise<void> {
    const dir = join(KNOWLEDGE_DIR, 'policies');
    const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.md')).sort();
    const seedExtractions = await readSeedExtractions();

    for (const file of files) {
      const id = `policy:${basename(file, '.md')}`;
      const markdown = await readFile(join(dir, file), 'utf8');
      const { title, chunks } = chunkMarkdown(id, markdown);
      for (const chunk of chunks) {
        const seed = seedExtractions[chunk.id];
        // Only when the chunk is still exactly what the extraction was made from.
        if (seed?.hash === chunk.hash) {
          await this.repository.cacheExtraction(chunk.hash, { entities: seed.entities, relations: seed.relations });
        }
      }
      await this.repository.upsertSource(id, 'policy', title, markdown);
      await this.jobs.enqueueIngest(id);
    }
    await this.jobs.enqueueCatalogSync();
    this.logger.log(`Seeded ${files.length} policy documents; ingest and catalog sync queued`);
  }
}

export async function readSeedExtractions(): Promise<SeedExtractions> {
  try {
    return JSON.parse(await readFile(join(KNOWLEDGE_DIR, 'graph', 'extraction.json'), 'utf8')) as SeedExtractions;
  } catch {
    return {};
  }
}
