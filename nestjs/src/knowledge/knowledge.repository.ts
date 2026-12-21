import { Inject, Injectable } from '@nestjs/common';
import type pg from 'pg';
import { KG_PG_POOL } from './knowledge.constants.js';
import type {
  Chunk,
  ChunkExtraction,
  GraphSnapshot,
  KnowledgeSource,
  SourceKind,
  SourceStatus,
} from './knowledge.types.js';

const SCHEMA_SQL = `
CREATE SCHEMA IF NOT EXISTS kg;
CREATE TABLE IF NOT EXISTS kg.source (
  id           text PRIMARY KEY,
  kind         text NOT NULL,
  title        text NOT NULL,
  content      text NOT NULL,
  status       text NOT NULL DEFAULT 'pending',
  error        text,
  chunk_count  int  NOT NULL DEFAULT 0,
  entity_count int  NOT NULL DEFAULT 0,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  ingested_at  timestamptz
);
CREATE TABLE IF NOT EXISTS kg.chunk (
  id         text PRIMARY KEY,
  source_id  text NOT NULL REFERENCES kg.source(id) ON DELETE CASCADE,
  heading    text NOT NULL,
  content    text NOT NULL,
  hash       text NOT NULL,
  embedding  real[] NOT NULL
);
CREATE TABLE IF NOT EXISTS kg.entity (
  source_id   text NOT NULL REFERENCES kg.source(id) ON DELETE CASCADE,
  key         text NOT NULL,
  name        text NOT NULL,
  type        text NOT NULL,
  description text NOT NULL,
  embedding   real[] NOT NULL,
  PRIMARY KEY (source_id, key)
);
CREATE TABLE IF NOT EXISTS kg.relation (
  id          bigserial PRIMARY KEY,
  source_id   text NOT NULL REFERENCES kg.source(id) ON DELETE CASCADE,
  source_key  text NOT NULL,
  target_key  text NOT NULL,
  type        text NOT NULL,
  description text NOT NULL,
  chunk_id    text NOT NULL REFERENCES kg.chunk(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS relation_source_idx ON kg.relation (source_id);
CREATE TABLE IF NOT EXISTS kg.mention (
  entity_key text NOT NULL,
  chunk_id   text NOT NULL REFERENCES kg.chunk(id) ON DELETE CASCADE,
  PRIMARY KEY (entity_key, chunk_id)
);
-- Claude's extraction per chunk content: an unchanged chunk is never sent again.
CREATE TABLE IF NOT EXISTS kg.extraction_cache (
  chunk_hash text PRIMARY KEY,
  extraction jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

export interface GraphWrite {
  chunks: (Chunk & { embedding: Float32Array })[];
  entities: { key: string; name: string; type: string; description: string; embedding: Float32Array }[];
  relations: { sourceKey: string; targetKey: string; type: string; description: string; chunkId: string }[];
  mentions: { entityKey: string; chunkId: string }[];
}

@Injectable()
export class KnowledgeRepository {
  constructor(@Inject(KG_PG_POOL) private readonly pool: pg.Pool) {}

  async ensureSchema(): Promise<void> {
    await this.pool.query(SCHEMA_SQL);
  }

  async countSources(): Promise<number> {
    const { rows } = await this.pool.query<{ n: string }>('SELECT count(*) AS n FROM kg.source');
    return Number(rows[0].n);
  }

  async listSources(): Promise<KnowledgeSource[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM kg.source ORDER BY kind DESC, title`,
    );
    return rows.map(toSource);
  }

  async getSource(id: string): Promise<KnowledgeSource | null> {
    const { rows } = await this.pool.query('SELECT * FROM kg.source WHERE id = $1', [id]);
    return rows[0] ? toSource(rows[0]) : null;
  }

  /** Saving new content marks the source pending; ingest picks it up from there. */
  async upsertSource(id: string, kind: SourceKind, title: string, content: string): Promise<KnowledgeSource> {
    const { rows } = await this.pool.query(
      `INSERT INTO kg.source (id, kind, title, content, status, updated_at)
       VALUES ($1, $2, $3, $4, 'pending', now())
       ON CONFLICT (id) DO UPDATE
         SET title = EXCLUDED.title, content = EXCLUDED.content, status = 'pending', error = NULL, updated_at = now()
       RETURNING *`,
      [id, kind, title, content],
    );
    return toSource(rows[0]);
  }

  async deleteSource(id: string): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM kg.source WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async setStatus(id: string, status: SourceStatus, error: string | null = null): Promise<void> {
    await this.pool.query('UPDATE kg.source SET status = $2, error = $3 WHERE id = $1', [id, status, error]);
  }

  /**
   * Swaps one source's slice of the graph in a single transaction, so readers never see it half-written.
   * Only if the content is still the one that was ingested: an admin edit made meanwhile wins and stays pending.
   */
  async replaceGraph(sourceId: string, ingestedContent: string, graph: GraphWrite): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{ content: string }>(
        'SELECT content FROM kg.source WHERE id = $1 FOR UPDATE',
        [sourceId],
      );
      if (!rows[0] || rows[0].content !== ingestedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      await client.query('DELETE FROM kg.chunk WHERE source_id = $1', [sourceId]);
      await client.query('DELETE FROM kg.entity WHERE source_id = $1', [sourceId]);

      for (const c of graph.chunks) {
        await client.query(
          'INSERT INTO kg.chunk (id, source_id, heading, content, hash, embedding) VALUES ($1, $2, $3, $4, $5, $6)',
          [c.id, sourceId, c.heading, c.content, c.hash, Array.from(c.embedding)],
        );
      }
      for (const e of graph.entities) {
        await client.query(
          'INSERT INTO kg.entity (source_id, key, name, type, description, embedding) VALUES ($1, $2, $3, $4, $5, $6)',
          [sourceId, e.key, e.name, e.type, e.description, Array.from(e.embedding)],
        );
      }
      for (const r of graph.relations) {
        await client.query(
          `INSERT INTO kg.relation (source_id, source_key, target_key, type, description, chunk_id)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [sourceId, r.sourceKey, r.targetKey, r.type, r.description, r.chunkId],
        );
      }
      for (const m of graph.mentions) {
        await client.query(
          'INSERT INTO kg.mention (entity_key, chunk_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [m.entityKey, m.chunkId],
        );
      }
      await client.query(
        `UPDATE kg.source SET status = 'ready', error = NULL, chunk_count = $2, entity_count = $3, ingested_at = now()
         WHERE id = $1`,
        [sourceId, graph.chunks.length, graph.entities.length],
      );
      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Changes whenever any source is (re)ingested or deleted: the in-memory index reloads when it moves. */
  async version(): Promise<string> {
    const { rows } = await this.pool.query<{ v: string }>(
      `SELECT coalesce(max(ingested_at)::text, '') || ':' || count(*) || ':' ||
              (SELECT count(*) FROM kg.chunk) AS v
       FROM kg.source`,
    );
    return rows[0].v;
  }

  async loadGraph(): Promise<GraphSnapshot> {
    const [chunks, entities, relations, mentions] = await Promise.all([
      this.pool.query(
        `SELECT c.id, c.source_id, s.title AS source_title, c.heading, c.content, c.hash, c.embedding
         FROM kg.chunk c JOIN kg.source s ON s.id = c.source_id`,
      ),
      this.pool.query('SELECT source_id, key, name, type, description, embedding FROM kg.entity'),
      this.pool.query('SELECT source_id, source_key, target_key, type, description, chunk_id FROM kg.relation'),
      this.pool.query('SELECT entity_key, chunk_id FROM kg.mention'),
    ]);
    return {
      chunks: chunks.rows.map((r) => ({
        id: r.id,
        sourceId: r.source_id,
        sourceTitle: r.source_title,
        heading: r.heading,
        content: r.content,
        hash: r.hash,
        embedding: r.embedding,
      })),
      entities: entities.rows.map((r) => ({
        sourceId: r.source_id,
        key: r.key,
        name: r.name,
        type: r.type,
        description: r.description,
        embedding: r.embedding,
      })),
      relations: relations.rows.map((r) => ({
        sourceId: r.source_id,
        sourceKey: r.source_key,
        targetKey: r.target_key,
        type: r.type,
        description: r.description,
        chunkId: r.chunk_id,
      })),
      mentions: mentions.rows.map((r) => ({ entityKey: r.entity_key, chunkId: r.chunk_id })),
    };
  }

  async cachedExtractions(hashes: string[]): Promise<Map<string, ChunkExtraction>> {
    if (!hashes.length) return new Map();
    const { rows } = await this.pool.query<{ chunk_hash: string; extraction: ChunkExtraction }>(
      'SELECT chunk_hash, extraction FROM kg.extraction_cache WHERE chunk_hash = ANY($1)',
      [hashes],
    );
    return new Map(rows.map((r) => [r.chunk_hash, r.extraction]));
  }

  async cacheExtraction(hash: string, extraction: ChunkExtraction): Promise<void> {
    await this.pool.query(
      `INSERT INTO kg.extraction_cache (chunk_hash, extraction) VALUES ($1, $2)
       ON CONFLICT (chunk_hash) DO UPDATE SET extraction = EXCLUDED.extraction`,
      [hash, JSON.stringify(extraction)],
    );
  }
}

function toSource(row: Record<string, unknown>): KnowledgeSource {
  return {
    id: row.id as string,
    kind: row.kind as SourceKind,
    title: row.title as string,
    content: row.content as string,
    status: row.status as SourceStatus,
    error: (row.error as string | null) ?? null,
    chunkCount: row.chunk_count as number,
    entityCount: row.entity_count as number,
    updatedAt: (row.updated_at as Date).toISOString(),
    ingestedAt: row.ingested_at ? (row.ingested_at as Date).toISOString() : null,
  };
}
