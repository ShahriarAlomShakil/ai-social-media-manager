import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Platform, PostStatus } from '@prisma/client';
import axios, { isAxiosError } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenEncryptionService } from '../meta/token-encryption.service';

const GRAPH_BASE = 'https://graph.facebook.com/v22.0';

interface InsightItem {
  name: string;
  values: { value: number | Record<string, number> }[];
}

interface InsightsResponse {
  data: InsightItem[];
}

function scalarValue(v: number | Record<string, number>): number {
  if (typeof v === 'number') return v;
  return Object.values(v).reduce((a, b) => a + b, 0);
}

@Injectable()
export class InsightsSyncService {
  private readonly logger = new Logger(InsightsSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: TokenEncryptionService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async syncInsights(): Promise<void> {
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const posts = await this.prisma.post.findMany({
      where: {
        status: PostStatus.PUBLISHED,
        publishedAt: { gte: since },
        platformPostId: { not: null },
      },
      select: {
        id: true,
        platform: true,
        platformPostId: true,
        socialAccount: { select: { accessTokenEncrypted: true } },
      },
    });

    if (posts.length === 0) return;
    this.logger.log(`Syncing insights for ${posts.length} post(s)`);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    for (const post of posts) {
      try {
        const token = this.encryption.decrypt(post.socialAccount.accessTokenEncrypted);
        const metrics = await this.fetchInsights(post.platformPostId!, token, post.platform);

        await this.prisma.$transaction([
          this.prisma.analyticsSnapshot.deleteMany({
            where: { postId: post.id, recordedAt: { gte: today, lt: tomorrow } },
          }),
          this.prisma.analyticsSnapshot.createMany({
            data: Object.entries(metrics).map(([metricType, value]) => ({
              postId: post.id,
              metricType,
              value,
            })),
          }),
        ]);
      } catch (err) {
        const msg = isAxiosError(err)
          ? JSON.stringify(err.response?.data)
          : String(err);
        this.logger.warn(`Skipping post ${post.id}: ${msg}`);
      }
    }
  }

  private async fetchInsights(
    platformPostId: string,
    token: string,
    platform: Platform,
  ): Promise<Record<string, number>> {
    const metric =
      platform === Platform.INSTAGRAM
        ? 'impressions,reach,saved,total_interactions'
        : 'post_impressions,post_reach,post_engaged_users';

    const { data } = await axios.get<InsightsResponse>(
      `${GRAPH_BASE}/${platformPostId}/insights`,
      { params: { metric, access_token: token } },
    );

    const result: Record<string, number> = {};
    for (const item of data.data) {
      const raw = item.values?.[0]?.value ?? 0;
      result[item.name] = scalarValue(raw);
    }
    return result;
  }
}
