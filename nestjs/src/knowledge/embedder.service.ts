import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export type EmbedKind = 'query' | 'passage';

const BATCH = 16;

// pipeline()'s overloads are too large for tsc to resolve ("union type too complex"): pin the one we use.
const createExtractor = pipeline as unknown as (
  task: 'feature-extraction',
  model: string,
  options: { dtype: string },
) => Promise<FeatureExtractionPipeline>;

/**
 * Sentence embeddings computed locally (transformers.js + ONNX), so no text leaves the server and there
 * is no per-token bill. Default model: multilingual-e5-small (384 dims, handles Vietnamese), quantized.
 * e5 models expect a "query: " / "passage: " prefix; vectors come back L2-normalized, so dot = cosine.
 * The model (~120 MB) downloads on first use into KG_MODEL_CACHE.
 */
@Injectable()
export class EmbedderService {
  private readonly logger = new Logger(EmbedderService.name);
  private extractor: Promise<FeatureExtractionPipeline> | null = null;

  constructor(private readonly config: ConfigService) {}

  get model(): string {
    return this.config.get<string>('KG_EMBEDDING_MODEL', 'Xenova/multilingual-e5-small');
  }

  async embed(texts: string[], kind: EmbedKind): Promise<Float32Array[]> {
    if (!texts.length) return [];
    const extractor = await this.load();
    const vectors: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += BATCH) {
      const batch = texts.slice(i, i + BATCH).map((text) => `${kind}: ${text}`);
      const output = await extractor(batch, { pooling: 'mean', normalize: true });
      const [rows, dims] = output.dims as [number, number];
      const data = output.data as Float32Array;
      for (let r = 0; r < rows; r++) vectors.push(data.slice(r * dims, (r + 1) * dims));
    }
    return vectors;
  }

  async embedOne(text: string, kind: EmbedKind): Promise<Float32Array> {
    return (await this.embed([text], kind))[0];
  }

  private load(): Promise<FeatureExtractionPipeline> {
    if (!this.extractor) {
      env.cacheDir = this.config.get<string>('KG_MODEL_CACHE', '.cache/models');
      const started = Date.now();
      this.extractor = createExtractor('feature-extraction', this.model, { dtype: 'q8' })
        .then((extractor) => {
          this.logger.log(`Embedding model ${this.model} ready in ${Date.now() - started}ms`);
          return extractor;
        })
        .catch((err: Error) => {
          // Let the next call try again instead of caching the failure forever.
          this.extractor = null;
          throw err;
        });
    }
    return this.extractor;
  }
}
