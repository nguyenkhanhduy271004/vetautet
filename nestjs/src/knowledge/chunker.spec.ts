import { describe, expect, it } from 'vitest';
import { chunkMarkdown } from './chunker.js';

describe('chunkMarkdown', () => {
  const md = `# Đổi trả vé

Giới thiệu chung
về chính sách.

## Phí trả vé

Trả trước 24 giờ
phí 10%.

Vé khuyến mãi cộng 10%.

## Đổi vé

Phí 20.000 đồng.
`;

  it('makes one chunk per ## section, with the intro as an overview chunk', () => {
    const { title, chunks } = chunkMarkdown('policy:doi-tra-ve', md);
    expect(title).toBe('Đổi trả vé');
    expect(chunks.map((c) => c.id)).toEqual([
      'policy:doi-tra-ve#tong-quan',
      'policy:doi-tra-ve#phi-tra-ve',
      'policy:doi-tra-ve#doi-ve',
    ]);
    expect(chunks[1]).toMatchObject({ sourceTitle: 'Đổi trả vé', heading: 'Phí trả vé' });
  });

  it('unwraps hard-wrapped lines but keeps paragraphs', () => {
    const { chunks } = chunkMarkdown('policy:x', md);
    expect(chunks[1].content).toBe('Trả trước 24 giờ phí 10%.\n\nVé khuyến mãi cộng 10%.');
  });

  it('changes a chunk hash only when that chunk changes', () => {
    const before = chunkMarkdown('policy:x', md).chunks;
    const after = chunkMarkdown('policy:x', md.replace('20.000', '30.000')).chunks;
    expect(after[1].hash).toBe(before[1].hash);
    expect(after[2].hash).not.toBe(before[2].hash);
  });

  it('returns no chunks for an empty document', () => {
    expect(chunkMarkdown('policy:x', '# Chỉ có tiêu đề\n').chunks).toEqual([]);
  });
});
