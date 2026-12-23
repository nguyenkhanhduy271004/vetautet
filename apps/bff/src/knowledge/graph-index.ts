import type {
  GraphSnapshot,
  RetrievalResult,
  RetrievedChunk,
  RetrievedFact,
  StoredChunk,
  StoredRelation,
} from './knowledge.types.js';
import { normalize, tokens } from './text.js';

/** Words that say nothing about the topic; matching on them would make every chunk look relevant. */
const STOPWORDS = new Set(
  (
    'la co the khong toi minh ban cua va cho duoc nhu nao gi bao nhieu thi o tai voi neu khi de mot cac nhung ' +
    've tu den trong ra vao di lam sao the nao a a oi nhe vay roi chua da se dang can muon hay hoac nay do ay ' +
    'em anh chi ho bi boi phai theo tren duoi sau truoc moi'
  ).split(' '),
);

export interface SearchOptions {
  /** Chunks to return. */
  limit?: number;
  /** Entities that seed the graph walk. */
  seeds?: number;
  /** Only chunks from these sources (e.g. just the ticket catalog). */
  sourceIds?: string[];
}

interface IndexedChunk {
  chunk: StoredChunk;
  vector: Float32Array;
  terms: Set<string>;
  entityKeys: Set<string>;
}

interface IndexedEntity {
  key: string;
  name: string;
  type: string;
  description: string;
  vector: Float32Array;
  normalizedName: string;
  chunkIds: Set<string>;
}

/**
 * The knowledge graph held in memory (a few hundred chunks and entities: a full scan is microseconds).
 *
 * Retrieval is the local Graph RAG walk:
 *  1. score every entity against the question (embedding similarity + the entity's name appearing in it);
 *  2. take the best as seeds and spread activation one hop along relations;
 *  3. rank chunks by their own similarity, the activation of the entities they mention, and term overlap;
 *  4. return the top chunks plus the relations around the seeds as explicit facts.
 * Step 2 is what plain vector search lacks: "trả vé Tết" reaches the Tết chunk through the
 * "Tết" -> "phí trả vé 30%" relation even when the refund chunk words it differently.
 */
export class GraphIndex {
  private readonly chunks: IndexedChunk[] = [];
  private readonly entities = new Map<string, IndexedEntity>();
  private readonly adjacency = new Map<string, StoredRelation[]>();
  private readonly relations: StoredRelation[];

  constructor(snapshot: GraphSnapshot) {
    for (const entity of snapshot.entities) {
      const existing = this.entities.get(entity.key);
      if (existing) {
        // Same entity named in several sources: keep the fuller description.
        if (entity.description.length > existing.description.length) existing.description = entity.description;
        continue;
      }
      this.entities.set(entity.key, {
        key: entity.key,
        name: entity.name,
        type: entity.type,
        description: entity.description,
        vector: Float32Array.from(entity.embedding),
        normalizedName: normalize(entity.name),
        chunkIds: new Set(),
      });
    }

    const byChunk = new Map<string, Set<string>>();
    for (const mention of snapshot.mentions) {
      if (!this.entities.has(mention.entityKey)) continue;
      this.entities.get(mention.entityKey)!.chunkIds.add(mention.chunkId);
      if (!byChunk.has(mention.chunkId)) byChunk.set(mention.chunkId, new Set());
      byChunk.get(mention.chunkId)!.add(mention.entityKey);
    }

    for (const chunk of snapshot.chunks) {
      this.chunks.push({
        chunk,
        vector: Float32Array.from(chunk.embedding),
        terms: new Set(tokens(`${chunk.heading} ${chunk.content}`)),
        entityKeys: byChunk.get(chunk.id) ?? new Set(),
      });
    }

    this.relations = snapshot.relations.filter((r) => this.entities.has(r.sourceKey) && this.entities.has(r.targetKey));
    for (const relation of this.relations) {
      for (const key of [relation.sourceKey, relation.targetKey]) {
        if (!this.adjacency.has(key)) this.adjacency.set(key, []);
        this.adjacency.get(key)!.push(relation);
      }
    }
  }

  get stats() {
    return { chunks: this.chunks.length, entities: this.entities.size, relations: this.relations.length };
  }

  search(query: string, queryVector: Float32Array, options: SearchOptions = {}): RetrievalResult {
    const limit = options.limit ?? 4;
    const seedCount = options.seeds ?? 6;
    const normalizedQuery = ` ${normalize(query)} `;
    const queryTerms = tokens(query).filter((t) => !STOPWORDS.has(t) && t.length > 1);

    // 1. Entities: similarity, plus a bonus when the question names the entity outright.
    const entityScores = [...this.entities.values()]
      .map((entity) => {
        let score = dot(queryVector, entity.vector);
        if (entity.normalizedName.length > 2 && normalizedQuery.includes(` ${entity.normalizedName} `)) score += 0.15;
        return { entity, score };
      })
      .sort((a, b) => b.score - a.score);
    const seeds = entityScores.slice(0, seedCount);

    // 2. Spread activation one hop: a neighbour gets half its seed's score (the best one if several).
    const activation = new Map<string, number>();
    for (const { entity, score } of seeds) activation.set(entity.key, Math.max(activation.get(entity.key) ?? 0, score));
    for (const { entity, score } of seeds) {
      for (const relation of this.adjacency.get(entity.key) ?? []) {
        const other = relation.sourceKey === entity.key ? relation.targetKey : relation.sourceKey;
        activation.set(other, Math.max(activation.get(other) ?? 0, score * 0.5));
      }
    }

    // 3. Chunks: three signals, each scaled to 0..1 across the candidates so no one of them dominates
    //    by units (e5 similarities sit in a narrow 0.75-0.9 band).
    const candidates = this.chunks.filter((c) => !options.sourceIds || options.sourceIds.includes(c.chunk.sourceId));
    if (!candidates.length) return { query, chunks: [], facts: [], entities: [] };
    const dense = candidates.map((c) => dot(queryVector, c.vector));
    const graph = candidates.map((c) => {
      let sum = 0;
      for (const key of c.entityKeys) sum += activation.get(key) ?? 0;
      return sum;
    });
    const lexical = candidates.map((c) =>
      queryTerms.length ? queryTerms.filter((t) => c.terms.has(t)).length / queryTerms.length : 0,
    );
    const denseN = minMax(dense);
    const graphN = minMax(graph);

    const ranked = candidates
      .map((c, i) => ({ c, score: 0.6 * denseN[i] + 0.25 * graphN[i] + 0.15 * lexical[i] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const chunks: RetrievedChunk[] = ranked.map(({ c, score }) => ({
      chunkId: c.chunk.id,
      sourceId: c.chunk.sourceId,
      sourceTitle: c.chunk.sourceTitle,
      heading: c.chunk.heading,
      content: c.chunk.content,
      score: round(score),
      via: [...c.entityKeys]
        .filter((key) => activation.has(key))
        .sort((a, b) => activation.get(b)! - activation.get(a)!)
        .slice(0, 4)
        .map((key) => this.entities.get(key)!.name),
    }));

    // 4. Facts: relations touching a seed, best-activated first.
    const seedKeys = new Set(seeds.map((s) => s.entity.key));
    const seenFacts = new Set<string>();
    const facts: RetrievedFact[] = this.relations
      .filter((r) => seedKeys.has(r.sourceKey) || seedKeys.has(r.targetKey))
      .map((r) => ({ r, weight: (activation.get(r.sourceKey) ?? 0) + (activation.get(r.targetKey) ?? 0) }))
      .sort((a, b) => b.weight - a.weight)
      .map(({ r }) => ({
        source: this.entities.get(r.sourceKey)!.name,
        type: r.type,
        target: this.entities.get(r.targetKey)!.name,
        description: r.description,
      }))
      .filter((f) => {
        const key = `${f.source}|${f.type}|${f.target}`;
        if (seenFacts.has(key)) return false;
        seenFacts.add(key);
        return true;
      })
      .slice(0, 12);

    return {
      query,
      chunks,
      facts,
      entities: seeds.map(({ entity, score }) => ({ name: entity.name, type: entity.type, score: round(score) })),
    };
  }
}

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) sum += a[i] * b[i];
  return sum;
}

function minMax(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return values.map((v) => (max > min ? (v - min) / (max - min) : 0));
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
