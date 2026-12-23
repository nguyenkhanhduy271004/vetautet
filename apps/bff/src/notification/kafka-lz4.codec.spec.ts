import kafkajs from 'kafkajs';
import { describe, expect, it } from 'vitest';
import { registerLz4Codec } from './kafka-lz4.codec.js';

describe('registerLz4Codec', () => {
  it('lets kafkajs round-trip an LZ4 batch', async () => {
    registerLz4Codec();
    const codec = kafkajs.CompressionCodecs[kafkajs.CompressionTypes.LZ4]();
    const payload = Buffer.from(JSON.stringify({ type: 'ORDER_PAID', orderNumber: 'ORD1' }).repeat(20));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const compressed = await codec.compress({ buffer: payload } as any);
    expect(compressed.length).toBeLessThan(payload.length);
    expect(Buffer.compare(await codec.decompress(compressed), payload)).toBe(0);
  });
});
