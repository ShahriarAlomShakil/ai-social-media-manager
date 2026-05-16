import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  GenerateTextOptions,
  GenerateJSONOptions,
  IAiProvider,
} from './ai.interfaces';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class OpenRouterProvider implements IAiProvider {
  private readonly logger = new Logger(OpenRouterProvider.name);

  constructor(
    private readonly config: ConfigService,
    private readonly settingsService: SettingsService,
  ) {}

  private async buildHeaders(): Promise<Record<string, string>> {
    const apiKey = await this.settingsService.getOpenRouterApiKey();
    if (!apiKey) {
      throw new Error(
        'OpenRouter API key is not configured. Add it in Settings → AI Settings.',
      );
    }
    return {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  async generateText(opts: GenerateTextOptions): Promise<string> {
    const [headers, model] = await Promise.all([this.buildHeaders(), this.settingsService.getAiModel()]);
    const messages: { role: string; content: string }[] = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });
    messages.push({ role: 'user', content: opts.user });

    const { data } = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      { model, messages, temperature: opts.temperature, max_tokens: opts.maxTokens },
      { headers, timeout: 60_000 },
    );

    return data.choices[0].message.content as string;
  }

  async generateJSON<T>(opts: GenerateJSONOptions): Promise<T> {
    const [headers, model] = await Promise.all([this.buildHeaders(), this.settingsService.getAiModel()]);
    const messages: { role: string; content: string }[] = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });
    messages.push({ role: 'user', content: opts.user });

    const { data } = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      { model, messages, response_format: { type: 'json_object' } },
      { headers, timeout: 60_000 },
    );

    const text: string = data.choices[0].message.content;
    return JSON.parse(text) as T;
  }

  async embed(_text: string): Promise<number[]> {
    throw new Error('OpenRouterProvider does not support embeddings');
  }
}
