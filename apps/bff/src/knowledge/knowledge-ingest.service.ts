import { Injectable, Logger } from '@nestjs/common';
import { chunkEmbeddingText, chunkMarkdown } from './chunker.js';
import { EmbedderService } from './embedder.service.js';
import { ExtractorService } from './extractor.service.js';
import { KnowledgeRepository, type GraphWrite } from './knowledge.repository.js';
import type { Chunk, ChunkExtraction, KnowledgeSource } from './knowledge.types.js';
import { entityKey } from './text.js';

export interface IngestOutcome {
  sourceId: string;
  chunks: number;
  entities: number;
  relations: number;
  extracted: number;
  skipped?: 'missing' | 'superseded';
}

/**
 * Source -> graph slice: chunk the markdown, get each chunk's entities/relations (cache first, Claude
 * for new or edited chunks), embed chunks and entities, then swap the slice in one transaction.
 */
@Injectable()
export class KnowledgeIngestService {
  private readonly logger = new Logger(KnowledgeIngestService.name);

  constructor(
    private readonly repository: KnowledgeRepository,
    private readonly extractor: ExtractorService,
    private readonly embedder: EmbedderService,
  ) {}

  async ingest(sourceId: string): Promise<IngestOutcome> {
    const source = await this.repository.getSource(sourceId);
    if (!source) return { sourceId, chunks: 0, entities: 0, relations: 0, extracted: 0, skipped: 'missing' };

    await this.repository.setStatus(sourceId, 'ingesting');
    try {
      const outcome = await this.build(source);
      this.logger.log(
        `Ingested ${sourceId}: ${outcome.chunks} chunks, ${outcome.entities} entities, ${outcome.relations} relations` +
          (outcome.extracted ? `, ${outcome.extracted} newly extracted` : ''),
      );
      return outcome;
    } catch (err) {
      await this.repository.setStatus(sourceId, 'failed', (err as Error).message.slice(0, 1000));
      throw err;
    }
  }

  private async build(source: KnowledgeSource): Promise<IngestOutcome> {
    const { chunks } = chunkMarkdown(source.id, source.content);
    const cached = await this.repository.cachedExtractions(chunks.map((c) => c.hash));

    let extracted = 0;
    const extractions = new Map<string, ChunkExtraction>();
    for (const chunk of chunks) {
      let extraction = cached.get(chunk.hash);
      if (!extraction) {
        if (source.kind === 'catalog') {
          // The catalog sync caches its own extraction before ingesting; a miss means a stale job.
          throw new Error(`Catalog chunk ${chunk.id} has no extraction - run the catalog sync again`);
        }
        extraction = await this.extractor.extract(chunk);
        await this.repository.cacheExtraction(chunk.hash, extraction);
        extracted++;
      }
      extractions.set(chunk.id, extraction);
    }

    const graph = await this.assemble(chunks, extractions);
    const written = await this.repository.replaceGraph(source.id, source.content, graph);
    if (!written) {
      this.logger.log(`Source ${source.id} changed while ingesting - the newer content will be ingested next`);
      return { sourceId: source.id, chunks: 0, entities: 0, relations: 0, extracted, skipped: 'superseded' };
    }
    return {
      sourceId: source.id,
      chunks: graph.chunks.length,
      entities: graph.entities.length,
      relations: graph.relations.length,
      extracted,
    };
  }

  /** Exported for the offline eval, which builds the same graph without a database. */
  async assemble(chunks: Chunk[], extractions: Map<string, ChunkExtraction>): Promise<GraphWrite> {
    const entities = new Map<string, { key: string; name: string; type: string; description: string }>();
    const relations: GraphWrite['relations'] = [];
    const mentions: GraphWrite['mentions'] = [];

    for (const chunk of chunks) {
      const extraction = extractions.get(chunk.id);
      if (!extraction) continue;
      const keyByName = new Map<string, string>();
      for (const entity of extraction.entities) {
        const key = entityKey(entity.name);
        if (!key) continue;
        keyByName.set(entity.name.toLowerCase(), key);
        const existing = entities.get(key);
        if (!existing) {
          entities.set(key, { key, name: entity.name, type: entity.type, description: entity.description });
        } else if (entity.description && !existing.description.includes(entity.description)) {
          // One entity across several chunks: its description gathers what each says about it.
          existing.description = `${existing.description} ${entity.description}`.trim();
        }
        mentions.push({ entityKey: key, chunkId: chunk.id });
      }
      for (const relation of extraction.relations) {
        const sourceKey = keyByName.get(relation.source.toLowerCase());
        const targetKey = keyByName.get(relation.target.toLowerCase());
        if (!sourceKey || !targetKey || sourceKey === targetKey) continue;
        relations.push({ sourceKey, targetKey, type: relation.type, description: relation.description, chunkId: chunk.id });
      }
    }

    const entityList = [...entities.values()];
    const [chunkVectors, entityVectors] = [
      await this.embedder.embed(chunks.map(chunkEmbeddingText), 'passage'),
      await this.embedder.embed(entityList.map((e) => `${e.name}: ${e.description}`), 'passage'),
    ];
    return {
      chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: chunkVectors[i] })),
      entities: entityList.map((entity, i) => ({ ...entity, embedding: entityVectors[i] })),
      relations,
      mentions: dedupeMentions(mentions),
    };
  }
}

function dedupeMentions(mentions: GraphWrite['mentions']): GraphWrite['mentions'] {
  const seen = new Set<string>();
  return mentions.filter((m) => {
    const key = `${m.entityKey}|${m.chunkId}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
