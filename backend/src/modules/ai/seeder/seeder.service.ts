import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { POST_GENERATION_SYSTEM_BASE } from '../prompts/post-generation';
import { INTENT_CLASSIFICATION_SYSTEM_BASE } from '../prompts/intent-classification';
import { REPLY_GENERATION_SYSTEM_BASE } from '../prompts/reply-generation';

interface TemplateSpec {
  key: string;
  version: number;
  description: string;
  template: string;
}

const TEMPLATES: TemplateSpec[] = [
  {
    key: 'post_generation',
    version: 1,
    description: 'System prompt base for generating Instagram/Facebook posts for cosmetics & skincare brands.',
    template: POST_GENERATION_SYSTEM_BASE,
  },
  {
    key: 'intent_classification',
    version: 1,
    description: 'System prompt for classifying customer-message intent in the cosmetics/skincare support inbox.',
    template: INTENT_CLASSIFICATION_SYSTEM_BASE,
  },
  {
    key: 'reply_generation',
    version: 1,
    description: 'System prompt for generating warm, policy-safe customer-support replies for a skincare brand.',
    template: REPLY_GENERATION_SYSTEM_BASE,
  },
];

@Injectable()
export class SeederService implements OnModuleInit {
  private readonly logger = new Logger(SeederService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.seedPromptTemplates();
  }

  private async seedPromptTemplates(): Promise<void> {
    for (const spec of TEMPLATES) {
      await this.prisma.promptTemplate.upsert({
        where: { key: spec.key },
        update: {
          version: spec.version,
          template: spec.template,
          description: spec.description,
          active: true,
        },
        create: {
          key: spec.key,
          version: spec.version,
          template: spec.template,
          description: spec.description,
          active: true,
        },
      });
      this.logger.log(`Seeded prompt template: ${spec.key} v${spec.version}`);
    }
  }
}
