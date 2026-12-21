/** `policy`: markdown written by admins, entities extracted by Claude. `catalog`: generated from the ticket DB. */
export type SourceKind = 'policy' | 'catalog';

export type SourceStatus = 'pending' | 'ingesting' | 'ready' | 'failed';

export interface KnowledgeSource {
  id: string;
  kind: SourceKind;
  title: string;
  content: string;
  status: SourceStatus;
  error: string | null;
  chunkCount: number;
  entityCount: number;
  updatedAt: string;
  ingestedAt: string | null;
}

/** One `## section` of a source: the unit that is embedded, cited, and linked to entities. */
export interface Chunk {
  id: string;
  sourceId: string;
  sourceTitle: string;
  heading: string;
  content: string;
  hash: string;
}

export interface ExtractedEntity {
  name: string;
  type: string;
  description: string;
}

export interface ExtractedRelation {
  source: string;
  target: string;
  type: string;
  description: string;
}

/** What one chunk contributes to the graph; the same shape whether Claude or the catalog sync made it. */
export interface ChunkExtraction {
  entities: ExtractedEntity[];
  relations: ExtractedRelation[];
}

/** Rows as stored, ready to load into the in-memory index. */
export interface StoredChunk extends Chunk {
  embedding: number[];
}

export interface StoredEntity {
  sourceId: string;
  key: string;
  name: string;
  type: string;
  description: string;
  embedding: number[];
}

export interface StoredRelation {
  sourceId: string;
  sourceKey: string;
  targetKey: string;
  type: string;
  description: string;
  chunkId: string;
}

export interface StoredMention {
  entityKey: string;
  chunkId: string;
}

export interface GraphSnapshot {
  chunks: StoredChunk[];
  entities: StoredEntity[];
  relations: StoredRelation[];
  mentions: StoredMention[];
}

export interface RetrievedChunk {
  chunkId: string;
  sourceId: string;
  sourceTitle: string;
  heading: string;
  content: string;
  score: number;
  /** Graph entities that pulled this chunk in, for explaining the hit. */
  via: string[];
}

export interface RetrievedFact {
  source: string;
  type: string;
  target: string;
  description: string;
}

export interface RetrievalResult {
  query: string;
  chunks: RetrievedChunk[];
  facts: RetrievedFact[];
  entities: { name: string; type: string; score: number }[];
}
