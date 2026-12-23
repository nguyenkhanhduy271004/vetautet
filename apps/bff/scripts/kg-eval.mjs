// Retrieval eval on the sample policies, no database or API key needed:
// builds the graph from knowledge/policies + knowledge/graph/extraction.json, then for every question in
// knowledge/eval/questions.json checks that an expected chunk is in the top results.
// Compares the Graph RAG walk with plain vector search over the same embeddings.
// Usage: npm run kg:eval [-- --verbose]
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chunkMarkdown } from '../dist/knowledge/chunker.js';
import { EmbedderService } from '../dist/knowledge/embedder.service.js';
import { GraphIndex } from '../dist/knowledge/graph-index.js';
import { KnowledgeIngestService } from '../dist/knowledge/knowledge-ingest.service.js';

const verbose = process.argv.includes('--verbose');
const K = 4;
const root = join(import.meta.dirname, '..', 'knowledge');
const embedder = new EmbedderService({ get: (key, fallback) => process.env[key] ?? fallback });
const ingest = new KnowledgeIngestService(null, null, embedder);
const seed = JSON.parse(await readFile(join(root, 'graph', 'extraction.json'), 'utf8'));

const snapshot = { chunks: [], entities: [], relations: [], mentions: [] };
for (const file of (await readdir(join(root, 'policies'))).filter((f) => f.endsWith('.md')).sort()) {
  const sourceId = `policy:${file.replace(/\.md$/, '')}`;
  const { chunks } = chunkMarkdown(sourceId, await readFile(join(root, 'policies', file), 'utf8'));
  const extractions = new Map();
  for (const chunk of chunks) {
    const s = seed[chunk.id];
    if (!s) throw new Error(`No extraction for ${chunk.id}`);
    if (s.hash !== chunk.hash) console.warn(`! ${chunk.id} changed since its extraction (the server would re-extract it)`);
    extractions.set(chunk.id, s);
  }
  const graph = await ingest.assemble(chunks, extractions);
  snapshot.chunks.push(...graph.chunks.map((c) => ({ ...c, embedding: Array.from(c.embedding) })));
  snapshot.entities.push(...graph.entities.map((e) => ({ ...e, sourceId, embedding: Array.from(e.embedding) })));
  snapshot.relations.push(...graph.relations.map((r) => ({ ...r, sourceId })));
  snapshot.mentions.push(...graph.mentions);
}
const index = new GraphIndex(snapshot);
console.log('graph', index.stats);

const questions = JSON.parse(await readFile(join(root, 'eval', 'questions.json'), 'utf8'));
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const score = { graph: { at1: 0, atK: 0 }, dense: { at1: 0, atK: 0 } };
let ms = 0;
for (const { q, expect } of questions) {
  const vector = await embedder.embedOne(q, 'query');
  const t = performance.now();
  const graphIds = index.search(q, vector, { limit: K }).chunks.map((c) => c.chunkId);
  ms += performance.now() - t;
  const denseIds = snapshot.chunks
    .map((c) => [c.id, dot(vector, c.embedding)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, K)
    .map(([id]) => id);
  for (const [name, ids] of [['graph', graphIds], ['dense', denseIds]]) {
    if (expect.includes(ids[0])) score[name].at1++;
    if (ids.some((id) => expect.includes(id))) score[name].atK++;
  }
  const ok = graphIds.some((id) => expect.includes(id));
  if (!ok || verbose) {
    console.log(`${ok ? '  ' : 'x '}${q}\n    graph: ${graphIds.join(', ')}\n    dense: ${denseIds.join(', ')}\n    want:  ${expect.join(', ')}`);
  }
}
const n = questions.length;
const pct = (x) => `${((100 * x) / n).toFixed(0)}%`;
console.log(`\n${n} questions        hit@1   hit@${K}`);
console.log(`Graph RAG walk      ${pct(score.graph.at1).padStart(5)}   ${pct(score.graph.atK).padStart(5)}`);
console.log(`Vector search only  ${pct(score.dense.at1).padStart(5)}   ${pct(score.dense.atK).padStart(5)}`);
console.log(`graph walk: ${(ms / n).toFixed(2)} ms/question (embedding excluded)`);
