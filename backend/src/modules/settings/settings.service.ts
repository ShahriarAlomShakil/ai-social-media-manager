import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

export interface MetaCredentials {
  appId: string;
  appSecret: string;
  verifyToken: string;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getSettings() {
    return this.prisma.settings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });
  }

  async upsertSettings(dto: UpdateSettingsDto) {
    return this.prisma.settings.upsert({
      where: { id: 'singleton' },
      update: dto,
      create: { id: 'singleton', ...dto },
    });
  }

  async getMetaCredentials(): Promise<MetaCredentials> {
    const settings = await this.getSettings();
    return {
      appId: settings.metaAppId ?? this.config.get('META_APP_ID', ''),
      appSecret: settings.metaAppSecret ?? this.config.get('META_APP_SECRET', ''),
      verifyToken: settings.metaVerifyToken ?? this.config.get('META_VERIFY_TOKEN', ''),
    };
  }

  async getOpenRouterApiKey(): Promise<string | null> {
    const settings = await this.getSettings();
    return settings.openrouterApiKey ?? this.config.get('OPENROUTER_API_KEY') ?? null;
  }

  async getAiModel(): Promise<string> {
    const settings = await this.getSettings();
    const storedModel = settings.aiModel;
    // 'gemini-pro' is the legacy schema default and not a valid OpenRouter model slug.
    // Fall through to the env/hardcoded default when the DB value hasn't been customised.
    if (!storedModel || storedModel === 'gemini-pro') {
      return this.config.get('OPENROUTER_MODEL', 'anthropic/claude-haiku-4-5-20251001');
    }
    return storedModel;
  }
}
