// Default imports: both are CommonJS, and Node's ESM loader cannot see these as named exports.
import kafkajs from 'kafkajs';
import lz4 from 'lz4-napi';

/**
 * The Java producers compress with LZ4 (KafkaConfig: compression.type=lz4), which kafkajs cannot
 * read on its own: without this a consumer crashes on the first batch. Kafka's LZ4 is the
 * standard LZ4 frame format, so the frame functions of lz4-napi handle it.
 */
export function registerLz4Codec(): void {
  kafkajs.CompressionCodecs[kafkajs.CompressionTypes.LZ4] = () => ({
    compress: (encoder: { buffer: Buffer }) => lz4.compressFrame(encoder.buffer),
    decompress: (buffer: Buffer) => lz4.decompressFrame(buffer),
  });
}
