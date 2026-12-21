import { describe, expect, it } from 'vitest';
import { GraphIndex } from './graph-index.js';
import type { GraphSnapshot } from './knowledge.types.js';

// 3-dim toy vectors: axis 0 = refunds, axis 1 = Tết, axis 2 = luggage.
const v = (a: number, b: number, c: number) => {
  const n = Math.hypot(a, b, c);
  return [a / n, b / n, c / n];
};

const chunk = (id: string, heading: string, content: string, embedding: number[]) => ({
  id,
  sourceId: id.split('#')[0],
  sourceTitle: 'Chính sách',
  heading,
  content,
  hash: id,
  embedding,
});

const snapshot: GraphSnapshot = {
  chunks: [
    chunk('policy:a#phi-tra-ve', 'Phí trả vé', 'Trả vé trước 24 giờ phí 10%.', v(1, 0, 0.1)),
    chunk('policy:b#quy-dinh-tet', 'Quy định Tết', 'Đợt cao điểm có quy định riêng.', v(0.1, 1, 0)),
    chunk('policy:c#hanh-ly', 'Hành lý', 'Mang tối đa 20 kg.', v(0, 0.1, 1)),
  ],
  entities: [
    { sourceId: 'policy:a', key: 'phi tra ve', name: 'Phí trả vé', type: 'FEE', description: 'Phí 10%.', embedding: v(1, 0, 0) },
    { sourceId: 'policy:b', key: 'dip tet', name: 'Dịp Tết', type: 'EVENT', description: 'Cao điểm Tết.', embedding: v(0, 1, 0) },
    { sourceId: 'policy:c', key: 'hanh ly', name: 'Hành lý', type: 'POLICY', description: '20 kg.', embedding: v(0, 0, 1) },
  ],
  relations: [
    {
      sourceId: 'policy:b',
      sourceKey: 'dip tet',
      targetKey: 'phi tra ve',
      type: 'SETS',
      description: 'Dịp Tết phí trả vé 30%.',
      chunkId: 'policy:b#quy-dinh-tet',
    },
  ],
  mentions: [
    { entityKey: 'phi tra ve', chunkId: 'policy:a#phi-tra-ve' },
    { entityKey: 'dip tet', chunkId: 'policy:b#quy-dinh-tet' },
    { entityKey: 'phi tra ve', chunkId: 'policy:b#quy-dinh-tet' },
    { entityKey: 'hanh ly', chunkId: 'policy:c#hanh-ly' },
  ],
};

describe('GraphIndex', () => {
  const index = new GraphIndex(snapshot);
  const query = Float32Array.from(v(1, 0, 0));

  it('ranks the closest chunk first and returns the relations around the seeds as facts', () => {
    const result = index.search('phí trả vé', query, { limit: 2, seeds: 1 });
    expect(result.chunks[0].chunkId).toBe('policy:a#phi-tra-ve');
    expect(result.entities[0].name).toBe('Phí trả vé');
    expect(result.facts).toEqual([
      { source: 'Dịp Tết', type: 'SETS', target: 'Phí trả vé', description: 'Dịp Tết phí trả vé 30%.' },
    ]);
  });

  it('pulls in a chunk the vector misses through the graph', () => {
    // The Tết chunk is far from a pure refund question but mentions the refund-fee entity.
    const result = index.search('phí trả vé', query, { limit: 3, seeds: 1 });
    expect(result.chunks.map((c) => c.chunkId)).toEqual([
      'policy:a#phi-tra-ve',
      'policy:b#quy-dinh-tet',
      'policy:c#hanh-ly',
    ]);
    expect(result.chunks[1].via).toContain('Phí trả vé');
  });

  it('filters by source', () => {
    const result = index.search('phí trả vé', query, { sourceIds: ['policy:c'] });
    expect(result.chunks.map((c) => c.chunkId)).toEqual(['policy:c#hanh-ly']);
  });

  it('reports its size', () => {
    expect(index.stats).toEqual({ chunks: 3, entities: 3, relations: 1 });
  });
});
