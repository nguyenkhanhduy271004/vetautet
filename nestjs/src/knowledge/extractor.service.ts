import { Injectable, Logger } from '@nestjs/common';
import { GeminiService } from '../llm/gemini.service.js';
import type { Chunk, ChunkExtraction } from './knowledge.types.js';

/** Entity types the graph uses; a closed list keeps the same thing from being typed three ways. */
export const ENTITY_TYPES = [
  'POLICY',
  'FEE',
  'TIME_LIMIT',
  'PASSENGER_GROUP',
  'PAYMENT_METHOD',
  'DELIVERY_METHOD',
  'SEAT_CLASS',
  'TRAIN',
  'STATION',
  'ROUTE',
  'DOCUMENT',
  'ORDER_STATUS',
  'SERVICE',
  'CHANNEL',
  'ITEM',
  'EVENT',
] as const;

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Tên ngắn, tiếng Việt, dạng danh từ (vd. "Phí trả vé", "Ví MoMo").' },
          type: { type: 'string', enum: [...ENTITY_TYPES] },
          description: { type: 'string', description: 'Một câu nêu đúng điều đoạn văn nói về thực thể này, giữ nguyên con số.' },
        },
        required: ['name', 'type', 'description'],
        additionalProperties: false,
      },
    },
    relations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          source: { type: 'string', description: 'Tên một thực thể trong danh sách entities.' },
          target: { type: 'string', description: 'Tên một thực thể khác trong danh sách entities.' },
          type: { type: 'string', description: 'Động từ viết HOA_GẠCH_DƯỚI bằng tiếng Anh, vd. APPLIES_TO, COSTS, REQUIRES.' },
          description: { type: 'string', description: 'Câu tiếng Việt diễn đạt quan hệ, giữ nguyên điều kiện và con số.' },
        },
        required: ['source', 'target', 'type', 'description'],
        additionalProperties: false,
      },
    },
  },
  required: ['entities', 'relations'],
  additionalProperties: false,
};

const SYSTEM = `Bạn xây đồ thị tri thức cho chatbot hỗ trợ khách hàng của hệ thống bán vé tàu hoả.
Với mỗi đoạn văn chính sách, hãy liệt kê các thực thể (chính sách, khoản phí, thời hạn, nhóm hành khách,
phương thức thanh toán, hình thức nhận vé, hạng ghế, tàu, ga, giấy tờ, trạng thái đơn, dịch vụ, kênh hỗ trợ,
vật phẩm, sự kiện) và các quan hệ giữa chúng mà đoạn văn nêu rõ.

- Chỉ dùng điều có trong đoạn văn, không suy diễn hay thêm kiến thức ngoài.
- Gọi tên thực thể giống nhau ở mọi đoạn: dùng tên phổ biến nhất (vd. "Vé điện tử", "Phí trả vé", "Dịp Tết").
- Mô tả và quan hệ phải giữ nguyên con số, mức phí, mốc thời gian và điều kiện.
- Thường 4 đến 10 thực thể và 3 đến 10 quan hệ cho một đoạn.`;

/**
 * Turns a policy chunk into entities and relations with Gemini (JSON output constrained to the
 * schema). Called only for chunks whose content hash is not in the cache yet.
 */
@Injectable()
export class ExtractorService {
  private readonly logger = new Logger(ExtractorService.name);

  constructor(private readonly gemini: GeminiService) {}

  async extract(chunk: Chunk): Promise<ChunkExtraction> {
    const response = await this.gemini.generate({
      contents: [
        {
          role: 'user',
          parts: [{ text: `Tài liệu: ${chunk.sourceTitle}\nMục: ${chunk.heading}\n\n${chunk.content}` }],
        },
      ],
      config: {
        systemInstruction: SYSTEM,
        responseMimeType: 'application/json',
        responseJsonSchema: EXTRACTION_SCHEMA,
        temperature: 0,
      },
    });

    const finish = response.candidates?.[0]?.finishReason;
    if (finish && finish !== 'STOP') throw new Error(`Extraction for ${chunk.id} stopped: ${finish}`);
    const text = response.text;
    if (!text) throw new Error(`No extraction text for ${chunk.id}`);
    const extraction = validateExtraction(JSON.parse(text));
    this.logger.log(
      `Extracted ${extraction.entities.length} entities / ${extraction.relations.length} relations from ${chunk.id}`,
    );
    return extraction;
  }
}

/** Drops relations whose ends are not listed entities, so the graph has no dangling edges. */
export function validateExtraction(value: unknown): ChunkExtraction {
  const raw = value as Partial<ChunkExtraction>;
  const entities = (raw.entities ?? []).filter(
    (e) => e && typeof e.name === 'string' && e.name.trim() && typeof e.type === 'string',
  );
  const names = new Set(entities.map((e) => e.name.trim().toLowerCase()));
  const relations = (raw.relations ?? []).filter(
    (r) =>
      r &&
      typeof r.source === 'string' &&
      typeof r.target === 'string' &&
      names.has(r.source.trim().toLowerCase()) &&
      names.has(r.target.trim().toLowerCase()) &&
      r.source.trim().toLowerCase() !== r.target.trim().toLowerCase(),
  );
  return {
    entities: entities.map((e) => ({ name: e.name.trim(), type: e.type, description: (e.description ?? '').trim() })),
    relations: relations.map((r) => ({
      source: r.source.trim(),
      target: r.target.trim(),
      type: r.type || 'RELATED_TO',
      description: (r.description ?? '').trim(),
    })),
  };
}
