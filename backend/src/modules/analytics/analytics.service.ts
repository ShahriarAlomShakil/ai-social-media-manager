import { Injectable } from '@nestjs/common';
import { PostStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type Range = '7d' | '30d' | '90d';

function sinceDate(range: Range): Date {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** From an array of snapshots (desc by recordedAt), get the latest value per metricType. */
function latestMetrics(
  snapshots: { metricType: string; value: number }[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of snapshots) {
    if (!map.has(s.metricType)) map.set(s.metricType, s.value);
  }
  return map;
}

function extractEngagement(m: Map<string, number>): number {
  return m.get('post_engaged_users') ?? m.get('total_interactions') ?? 0;
}

function extractReach(m: Map<string, number>): number {
  return m.get('post_reach') ?? m.get('reach') ?? 0;
}

function extractImpressions(m: Map<string, number>): number {
  return m.get('post_impressions') ?? m.get('impressions') ?? 0;
}

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(range: Range) {
    const since = sinceDate(range);

    const posts = await this.prisma.post.findMany({
      where: { status: PostStatus.PUBLISHED, publishedAt: { gte: since } },
      select: {
        id: true,
        publishedAt: true,
        analyticsSnapshots: {
          orderBy: { recordedAt: 'desc' },
          select: { metricType: true, value: true },
        },
      },
    });

    let totalReach = 0;
    let totalImpressions = 0;
    let totalEngagement = 0;

    // date key → { postsPublished, engagement }
    const seriesMap = new Map<string, { postsPublished: number; engagement: number }>();

    for (const post of posts) {
      const m = latestMetrics(post.analyticsSnapshots);
      totalReach += extractReach(m);
      totalImpressions += extractImpressions(m);
      const eng = extractEngagement(m);
      totalEngagement += eng;

      if (post.publishedAt) {
        const key = toDateKey(post.publishedAt);
        const existing = seriesMap.get(key) ?? { postsPublished: 0, engagement: 0 };
        seriesMap.set(key, {
          postsPublished: existing.postsPublished + 1,
          engagement: existing.engagement + eng,
        });
      }
    }

    // Fill every day in range (even days with no posts)
    const series: { date: string; postsPublished: number; engagement: number }[] = [];
    const cursor = new Date(since);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    while (cursor <= today) {
      const key = toDateKey(cursor);
      const entry = seriesMap.get(key) ?? { postsPublished: 0, engagement: 0 };
      series.push({ date: key, ...entry });
      cursor.setDate(cursor.getDate() + 1);
    }

    return {
      kpis: {
        totalPosts: posts.length,
        totalReach,
        totalImpressions,
        totalEngagement,
      },
      series,
    };
  }

  async getTopPosts(range: Range, limit: number) {
    const since = sinceDate(range);

    const posts = await this.prisma.post.findMany({
      where: { status: PostStatus.PUBLISHED, publishedAt: { gte: since } },
      select: {
        id: true,
        content: true,
        platform: true,
        publishedAt: true,
        imageUrl: true,
        brand: { select: { id: true, name: true } },
        analyticsSnapshots: {
          orderBy: { recordedAt: 'desc' },
          select: { metricType: true, value: true },
        },
      },
    });

    const enriched = posts.map((post) => {
      const m = latestMetrics(post.analyticsSnapshots);
      return {
        id: post.id,
        content: post.content,
        platform: post.platform,
        publishedAt: post.publishedAt,
        imageUrl: post.imageUrl,
        brand: post.brand,
        reach: extractReach(m),
        impressions: extractImpressions(m),
        engagement: extractEngagement(m),
      };
    });

    enriched.sort((a, b) => b.engagement - a.engagement);
    return enriched.slice(0, limit);
  }

  async getByBrand(range: Range) {
    const since = sinceDate(range);

    const posts = await this.prisma.post.findMany({
      where: {
        status: PostStatus.PUBLISHED,
        publishedAt: { gte: since },
        brandId: { not: null },
      },
      select: {
        brandId: true,
        brand: { select: { id: true, name: true } },
        analyticsSnapshots: {
          orderBy: { recordedAt: 'desc' },
          select: { metricType: true, value: true },
        },
      },
    });

    const brandMap = new Map<
      string,
      { id: string; name: string; posts: number; reach: number; impressions: number; engagement: number }
    >();

    for (const post of posts) {
      if (!post.brand) continue;
      const m = latestMetrics(post.analyticsSnapshots);
      const existing = brandMap.get(post.brand.id) ?? {
        id: post.brand.id,
        name: post.brand.name,
        posts: 0,
        reach: 0,
        impressions: 0,
        engagement: 0,
      };
      brandMap.set(post.brand.id, {
        ...existing,
        posts: existing.posts + 1,
        reach: existing.reach + extractReach(m),
        impressions: existing.impressions + extractImpressions(m),
        engagement: existing.engagement + extractEngagement(m),
      });
    }

    return Array.from(brandMap.values()).sort((a, b) => b.engagement - a.engagement);
  }

  async getReplyStats() {
    const [totalOut, aiOut, avgConfRow, totalConvs, escalatedConvs] = await Promise.all([
      this.prisma.message.count({ where: { direction: 'OUT' } }),
      this.prisma.message.count({ where: { direction: 'OUT', aiGenerated: true } }),
      this.prisma.message.aggregate({
        where: { direction: 'OUT', aiGenerated: true, confidenceScore: { not: null } },
        _avg: { confidenceScore: true },
      }),
      this.prisma.conversation.count(),
      this.prisma.conversation.count({ where: { escalated: true } }),
    ]);

    return {
      totalReplies: totalOut,
      autoSentRate: totalOut > 0 ? aiOut / totalOut : 0,
      avgConfidence: avgConfRow._avg.confidenceScore ?? 0,
      escalationRate: totalConvs > 0 ? escalatedConvs / totalConvs : 0,
    };
  }
}
