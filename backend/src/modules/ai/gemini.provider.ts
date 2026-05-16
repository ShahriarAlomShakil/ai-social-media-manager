import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  Schema,
} from '@google/generative-ai';
import {
  GenerateTextOptions,
  GenerateJSONOptions,
  IAiProvider,
} from './ai.interfaces';

@Injectable()
export class GeminiProvider implements IAiProvider {
  private readonly logger = new Logger(GeminiProvider.name);
  private readonly client: GoogleGenerativeAI | null;
  private readonly textModel: string;
  private readonly embedModel: string;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    this.client = apiKey ? new GoogleGenerativeAI(apiKey) : null;
    if (!apiKey) {
      this.logger.warn('GEMINI_API_KEY is not set — Gemini provider disabled, will use OpenRouter fallback');
    }
    this.textModel = this.config.get('GEMINI_TEXT_MODEL', 'gemini-2.0-flash');
    this.embedModel = this.config.get('GEMINI_EMBED_MODEL', 'text-embedding-004');
  }

  private getClient(): GoogleGenerativeAI {
    if (!this.client) throw new Error('GEMINI_API_KEY is not configured');
    return this.client;
  }

  async generateText(opts: GenerateTextOptions): Promise<string> {
    const model = this.getClient().getGenerativeModel({
      model: this.textModel,
      systemInstruction: opts.system,
      generationConfig: {
        temperature: opts.temperature,
        maxOutputTokens: opts.maxTokens,
      },
    });

    const result = await model.generateContent(opts.user);
    return result.response.text();
  }

  async generateJSON<T>(opts: GenerateJSONOptions): Promise<T> {
    const model = this.getClient().getGenerativeModel({
      model: this.textModel,
      systemInstruction: opts.system,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: opts.schema as unknown as Schema,
      },
    });

    const result = await model.generateContent(opts.user);
    const text = result.response.text();
    return JSON.parse(text) as T;
  }

  async embed(text: string): Promise<number[]> {
    const model = this.getClient().getGenerativeModel({ model: this.embedModel });
    const result = await model.embedContent(text);
    return result.embedding.values;
  }
}
