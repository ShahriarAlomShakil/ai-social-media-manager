import { Injectable, Logger } from '@nestjs/common';
import { AxiosError } from 'axios';
import { GeminiProvider } from './gemini.provider';
import { OpenRouterProvider } from './openrouter.provider';
import { GenerateTextOptions, GenerateJSONOptions } from './ai.interfaces';

function isRetryableError(err: unknown): boolean {
  if (err instanceof AxiosError) {
    const status = err.response?.status;
    if (!status) return true; // network / timeout
    return status === 429 || (status >= 500 && status < 600);
  }
  // Gemini SDK throws plain Errors for rate-limit / server errors too
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('429') ||
      msg.includes('500') ||
      msg.includes('503') ||
      msg.includes('rate limit') ||
      msg.includes('timeout')
    );
  }
  return false;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly gemini: GeminiProvider,
    private readonly openRouter: OpenRouterProvider,
  ) {}

  async generateText(opts: GenerateTextOptions): Promise<string> {
    try {
      const result = await this.gemini.generateText(opts);
      this.logger.debug('generateText served by Gemini');
      return result;
    } catch (err) {
      this.logger.warn('Gemini failed, falling back to OpenRouter', err);
      const result = await this.openRouter.generateText(opts);
      this.logger.debug('generateText served by OpenRouter');
      return result;
    }
  }

  async generateJSON<T>(opts: GenerateJSONOptions): Promise<T> {
    try {
      const result = await this.gemini.generateJSON<T>(opts);
      this.logger.debug('generateJSON served by Gemini');
      return result;
    } catch (err) {
      this.logger.warn('Gemini failed, falling back to OpenRouter', err);
      const result = await this.openRouter.generateJSON<T>(opts);
      this.logger.debug('generateJSON served by OpenRouter');
      return result;
    }
  }

  async embed(text: string): Promise<number[]> {
    // Only Gemini supports embeddings; no fallback.
    const result = await this.gemini.embed(text);
    this.logger.debug('embed served by Gemini');
    return result;
  }
}
