import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Platform, PostStatus, KnowledgeCategory } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { buildPostPrompt } from '../ai/prompts/post-generation';
import { GeneratePostDto, PostType } from './dto/generate-post.dto';

interface GeneratedPostContent {
  caption: string;
  hashtags: string[];
  imagePrompt?: string;
}

const POST_JSON_SCHEMA = {
  type: 'object',
  properties: {
    caption: {
      type: 'string',
      description: 'The post caption text, ready to publish.',
    },
    hashtags: {
      type: 'array',
      items: { type: 'string' },
      description: 'Hashtags without the # prefix.',
    },
    imagePrompt: {
      type: 'string',
      description: 'Optional image generation prompt describing the ideal visual.',
    },
  },
  required: ['caption', 'hashtags'],
};

// 10am IST = 04:30 UTC
const TEN_AM_IST_UTC_MINUTES = 4 * 60 + 30;

@Injectable()
export class PostGenerationService {
  private readonly logger = new Logger(PostGenerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly knowledge: KnowledgeService,
    private readonly config: ConfigService,
  ) {}

  async generatePost(dto: GeneratePostDto) {
    const brand = await this.prisma.brand.findUnique({
      where: { id: dto.brandId },
    });
    if (!brand) throw new NotFoundException(`Brand ${dto.brandId} not found`);

    const socialAccount = await this.prisma.socialAccount.findUnique({
      where: { id: dto.socialAccountId },
    });
    if (!socialAccount) {
      throw new NotFoundException(`Social account ${dto.socialAccountId} not found`);
    }

    const count = dto.count ?? 1;
    const posts: Awaited<ReturnType<typeof this.generateSinglePost>>[] = [];

    for (let i = 0; i < count; i++) {
      const post = await this.generateSinglePost(brand, socialAccount, dto);
      posts.push(post);
    }

    return count === 1 ? posts[0] : posts;
  }

  private async generateSinglePost(
    brand: { id: string; name: string; tone: string | null; targetAudience: string | null },
    socialAccount: { id: string; platform: Platform },
    dto: GeneratePostDto,
  ) {
    const products = await this.getRandomProducts(brand.id);

    const platformKey = this.toPlatformKey(dto.platform);
    const ragQuery = `${brand.name} ${dto.postType.replace('_', ' ')} ${platformKey} post${dto.seasonalContext ? ` ${dto.seasonalContext}` : ''}`;
    const chunks = await this.knowledge.search(ragQuery, 6, [
      KnowledgeCategory.MARKETING,
      KnowledgeCategory.BRAND,
    ]);
    const retrievedKnowledge = chunks.map((c) => c.content);

    const { system, user } = buildPostPrompt({
      brand: { name: brand.name, tone: brand.tone, targetAudience: brand.targetAudience },
      products,
      platform: platformKey,
      postType: dto.postType as PostType,
      retrievedKnowledge,
      seasonalContext: dto.seasonalContext,
    });

    const generated = await this.ai.generateJSON<GeneratedPostContent>({
      system,
      user: `${user}\n\nRespond with JSON matching the schema: { caption, hashtags[], imagePrompt? }`,
      schema: POST_JSON_SCHEMA,
    });

    const imageUrl = await this.maybeGenerateImage(generated.imagePrompt);

    const post = await this.prisma.post.create({
      data: {
        brandId: brand.id,
        platform: dto.platform,
        socialAccountId: socialAccount.id,
        content: generated.caption,
        hashtags: generated.hashtags,
        imageUrl,
        status: PostStatus.DRAFT,
        aiGenerated: true,
        aiPromptVersion: 'v1',
      },
    });

    this.logger.log(`Generated post ${post.id} for brand ${brand.name} (${dto.platform})`);

    const autoApprove = this.config.get<string>('AUTO_APPROVE_POSTS') === 'true';
    if (autoApprove) {
      const scheduledAt = await this.getNextScheduledSlot(dto.platform);
      const scheduled = await this.prisma.post.update({
        where: { id: post.id },
        data: { status: PostStatus.SCHEDULED, scheduledAt },
      });
      this.logger.log(`Auto-approved post ${post.id}, scheduled at ${scheduledAt.toISOString()}`);
      return scheduled;
    }

    return post;
  }

  private async getRandomProducts(brandId: string) {
    const all = await this.prisma.product.findMany({
      where: { brandId },
      select: { name: true, description: true, tags: true },
    });

    if (all.length <= 10) return all;

    const shuffled = all.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.floor(Math.random() * 6) + 5); // 5–10
  }

  private toPlatformKey(platform: Platform): 'instagram' | 'facebook' {
    if (platform === Platform.INSTAGRAM) return 'instagram';
    return 'facebook'; // FACEBOOK and WHATSAPP both use facebook-style copy
  }

  private async maybeGenerateImage(imagePrompt?: string): Promise<string | null> {
    if (!imagePrompt) return null;
    const enabled = this.config.get<string>('ENABLE_IMAGE_GENERATION') === 'true';
    if (!enabled) return null;

    // Image generation via Gemini Imagen — placeholder for future implementation
    this.logger.log(`Image generation requested: "${imagePrompt}" (feature flag enabled but not yet wired)`);
    return null;
  }

  private async getNextScheduledSlot(platform: Platform): Promise<Date> {
    const lastScheduled = await this.prisma.post.findFirst({
      where: { platform, status: PostStatus.SCHEDULED },
      orderBy: { scheduledAt: 'desc' },
      select: { scheduledAt: true },
    });

    const slotAtUtc = (year: number, month: number, day: number): Date =>
      new Date(Date.UTC(year, month, day, 0, TEN_AM_IST_UTC_MINUTES));

    if (lastScheduled?.scheduledAt) {
      const base = lastScheduled.scheduledAt;
      // One day after the latest scheduled post
      return slotAtUtc(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + 1);
    }

    // No existing scheduled posts — use today's 10am IST if not yet passed, else tomorrow
    const now = new Date();
    const todaySlot = slotAtUtc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (todaySlot > now) return todaySlot;

    return slotAtUtc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  }
}
