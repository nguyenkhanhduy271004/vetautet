import { describe, expect, it } from 'vitest';
import { validateExtraction } from './extractor.service.js';

describe('validateExtraction', () => {
  it('drops relations whose ends are not listed entities, and self-loops', () => {
    const result = validateExtraction({
      entities: [
        { name: ' Phí trả vé ', type: 'FEE', description: 'Phí 10%.' },
        { name: 'Dịp Tết', type: 'EVENT', description: 'Cao điểm.' },
        { name: '', type: 'EVENT', description: 'trống' },
      ],
      relations: [
        { source: 'Dịp Tết', target: 'phí trả vé', type: 'SETS', description: 'Phí 30%.' },
        { source: 'Dịp Tết', target: 'Hành lý', type: 'X', description: 'không có thực thể' },
        { source: 'Dịp Tết', target: 'Dịp Tết', type: 'X', description: 'vòng' },
      ],
    });
    expect(result.entities.map((e) => e.name)).toEqual(['Phí trả vé', 'Dịp Tết']);
    expect(result.relations).toEqual([{ source: 'Dịp Tết', target: 'phí trả vé', type: 'SETS', description: 'Phí 30%.' }]);
  });

  it('tolerates missing arrays', () => {
    expect(validateExtraction({})).toEqual({ entities: [], relations: [] });
  });
});
