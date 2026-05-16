'use client';

import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { BarChart2, TrendingUp, Eye, Users, Bot, AlertTriangle, MessageSquare } from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  getOverview,
  getTopPosts,
  getByBrand,
  getReplyStats,
  type Range,
  type OverviewData,
  type TopPost,
  type BrandStat,
  type ReplyStats,
} from '@/lib/analytics';
import { cn } from '@/lib/utils';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

// ─── KPI card ────────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-4 flex items-start gap-3">
      <span className={cn('rounded-lg p-2', color)}>
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
      </div>
    </div>
  );
}

// ─── Reply stat row ───────────────────────────────────────────────────────────

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium">{value}</span>
    </div>
  );
}

// ─── Platform badge ───────────────────────────────────────────────────────────

const PLATFORM_COLOR: Record<string, string> = {
  FACEBOOK: 'bg-blue-100 text-blue-700',
  INSTAGRAM: 'bg-pink-100 text-pink-700',
  WHATSAPP: 'bg-green-100 text-green-700',
};

function PlatformBadge({ platform }: { platform: string }) {
  return (
    <span
      className={cn(
        'text-[10px] font-medium px-1.5 py-0.5 rounded-full',
        PLATFORM_COLOR[platform] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {platform.charAt(0) + platform.slice(1).toLowerCase()}
    </span>
  );
}

// ─── Range selector ───────────────────────────────────────────────────────────

const RANGES: { id: Range; label: string }[] = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>('30d');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [topPosts, setTopPosts] = useState<TopPost[]>([]);
  const [brandStats, setBrandStats] = useState<BrandStat[]>([]);
  const [replyStats, setReplyStats] = useState<ReplyStats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (r: Range) => {
    setLoading(true);
    try {
      const [ov, tp, bs, rs] = await Promise.all([
        getOverview(r),
        getTopPosts(r, 10),
        getByBrand(r),
        getReplyStats(),
      ]);
      setOverview(ov);
      setTopPosts(tp);
      setBrandStats(bs);
      setReplyStats(rs);
    } catch {
      toast.error('Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(range);
  }, [load, range]);

  const kpis = overview?.kpis;
  const series = (overview?.series ?? []).map((s) => ({
    ...s,
    dateLabel: format(new Date(s.date), 'MMM d'),
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Analytics</h1>
        </div>
        <div className="flex rounded-lg border overflow-hidden">
          {RANGES.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setRange(id)}
              className={cn(
                'px-3 py-1.5 text-sm font-medium transition-colors',
                range === id
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Posts published"
              value={fmt(kpis?.totalPosts ?? 0)}
              icon={TrendingUp}
              color="bg-indigo-100 text-indigo-600"
            />
            <KpiCard
              label="Total reach"
              value={fmt(kpis?.totalReach ?? 0)}
              icon={Users}
              color="bg-emerald-100 text-emerald-600"
            />
            <KpiCard
              label="Total impressions"
              value={fmt(kpis?.totalImpressions ?? 0)}
              icon={Eye}
              color="bg-sky-100 text-sky-600"
            />
            <KpiCard
              label="Total engagement"
              value={fmt(kpis?.totalEngagement ?? 0)}
              icon={MessageSquare}
              color="bg-amber-100 text-amber-600"
            />
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Line chart */}
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-medium mb-4">Posts &amp; engagement over time</p>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={series} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11 }}
                    interval="preserveStartEnd"
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ fontSize: 12 }}
                    formatter={(v) => [fmt(Number(v))]}
                  />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="postsPublished"
                    name="Posts"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="engagement"
                    name="Engagement"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Reply stats */}
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 mb-4">
                <Bot className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-medium">Reply quality</p>
              </div>
              {replyStats ? (
                <div>
                  <StatRow label="Total replies sent" value={fmt(replyStats.totalReplies)} />
                  <StatRow label="Auto-reply rate" value={pct(replyStats.autoSentRate)} />
                  <StatRow
                    label="Avg AI confidence"
                    value={pct(replyStats.avgConfidence)}
                  />
                  <StatRow label="Escalation rate" value={pct(replyStats.escalationRate)} />

                  {/* Visual bar for auto-reply rate */}
                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>Auto-reply rate</span>
                      <span>{pct(replyStats.autoSentRate)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: pct(replyStats.autoSentRate) }}
                      />
                    </div>
                  </div>

                  {replyStats.escalationRate > 0.3 && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      High escalation rate — review AI reply confidence threshold
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No reply data</p>
              )}
            </div>
          </div>

          {/* Brand performance bar chart */}
          {brandStats.length > 0 && (
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-medium mb-4">Brand performance</p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={brandStats}
                  margin={{ top: 4, right: 8, bottom: 0, left: -16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ fontSize: 12 }}
                    formatter={(v) => [fmt(Number(v))]}
                  />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="reach" name="Reach" fill="#10b981" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="engagement" name="Engagement" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="posts" name="Posts" fill="#6366f1" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Top posts table */}
          <div className="rounded-xl border bg-card">
            <div className="px-4 py-3 border-b">
              <p className="text-sm font-medium">Top posts by engagement</p>
            </div>
            {topPosts.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No published posts in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                        Post
                      </th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                        Brand
                      </th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                        Platform
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">
                        Reach
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">
                        Impressions
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">
                        Engagement
                      </th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                        Published
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {topPosts.map((post) => (
                      <tr key={post.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="px-4 py-2.5 max-w-[240px]">
                          <p className="truncate text-sm">{post.content}</p>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground text-xs">
                          {post.brand?.name ?? '—'}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <PlatformBadge platform={post.platform} />
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{fmt(post.reach)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {fmt(post.impressions)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                          {fmt(post.engagement)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground text-xs">
                          {post.publishedAt
                            ? format(new Date(post.publishedAt), 'MMM d, yyyy')
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
