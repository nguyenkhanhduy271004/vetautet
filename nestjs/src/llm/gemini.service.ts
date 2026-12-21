import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

type Request = Omit<GenerateContentParameters, 'model'>;

/**
 * The one place that talks to Gemini. Picks the model from config and, when the primary model is
 * overloaded or rate limited (Gemini returns 503/429 under demand spikes), retries the request on
 * the fallback model so the chatbot keeps answering.
 */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private client: GoogleGenAI | null = null;

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return !!this.config.get<string>('GEMINI_API_KEY');
  }

  /** Primary model first, then the fallback if it is different. */
  get models(): string[] {
    const primary = this.config.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    const fallback = this.config.get<string>('GEMINI_FALLBACK_MODEL', 'gemini-3.5-flash');
    return fallback && fallback !== primary ? [primary, fallback] : [primary];
  }

  async generate(request: Request): Promise<GenerateContentResponse> {
    return this.withFallback((model) => this.ai().models.generateContent({ ...request, model }));
  }

  /** Streams a response. Falls back only if the primary model fails before sending anything. */
  async stream(request: Request): Promise<AsyncGenerator<GenerateContentResponse>> {
    return this.withFallback((model) => this.ai().models.generateContentStream({ ...request, model }));
  }

  private async withFallback<T>(call: (model: string) => Promise<T>): Promise<T> {
    const models = this.models;
    for (let i = 0; ; i++) {
      try {
        return await call(models[i]);
      } catch (err) {
        const status = (err as { status?: number }).status;
        const retryable = status === 503 || status === 429 || status === 500;
        if (!retryable || i + 1 >= models.length) throw err;
        this.logger.warn(`Gemini ${models[i]} returned ${status}; retrying on ${models[i + 1]}`);
      }
    }
  }

  private ai(): GoogleGenAI {
    if (!this.client) {
      const apiKey = this.config.get<string>('GEMINI_API_KEY');
      if (!apiKey) throw new ServiceUnavailableException('chat.not_configured');
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }
}
