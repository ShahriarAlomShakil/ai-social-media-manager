import { api } from './api';

export type Range = '7d' | '30d' | '90d';
export type Platform = 'FACEBOOK' | 'INSTAGRAM' | 'WHATSAPP';

export interface OverviewKpis {
  totalPosts: number;
  totalReach: number;
  totalImpressions: number;
  totalEngagement: number;
}

export interface SeriesPoint {
  date: string;
  postsPublished: number;
  engagement: number;
}

export interface OverviewData {
  kpis: OverviewKpis;
  series: SeriesPoint[];
}

export interface TopPost {
  id: string;
  content: string;
  platform: Platform;
  publishedAt: string | null;
  imageUrl: string | null;
  brand: { id: string; name: string } | null;
  reach: number;
  impressions: number;
  engagement: number;
}

export interface BrandStat {
  id: string;
  name: string;
  posts: number;
  reach: number;
  impressions: number;
  engagement: number;
}

export interface ReplyStats {
  totalReplies: number;
  autoSentRate: number;
  avgConfidence: number;
  escalationRate: number;
}

export async function getOverview(range: Range): Promise<OverviewData> {
  const { data } = await api.get<OverviewData>('/analytics/overview', { params: { range } });
  return data;
}

export async function getTopPosts(range: Range, limit = 10): Promise<TopPost[]> {
  const { data } = await api.get<TopPost[]>('/analytics/top-posts', {
    params: { range, limit },
  });
  return data;
}

export async function getByBrand(range: Range): Promise<BrandStat[]> {
  const { data } = await api.get<BrandStat[]>('/analytics/by-brand', { params: { range } });
  return data;
}

export async function getReplyStats(): Promise<ReplyStats> {
  const { data } = await api.get<ReplyStats>('/analytics/reply-stats');
  return data;
}
