'use client';

import { CalendarDays, MessageSquare, AlertTriangle, Building2 } from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardAction,
} from '@/components/ui/card';
import { usePosts, useConversations, useBrands } from '@/lib/queries';

function KPICard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  description?: string;
  icon: React.ElementType;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardAction>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {description && (
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function HomePage() {
  const { data: posts } = usePosts({ limit: 100 });
  const { data: escalated } = useConversations({ status: 'ESCALATED' });
  const { data: brands } = useBrands();

  const postsThisWeek = posts?.data?.length ?? '—';
  const escalationsOpen = escalated?.length ?? '—';
  const topBrand = brands?.[0]?.name ?? '—';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Home</h1>
        <p className="text-sm text-muted-foreground">Your activity at a glance</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Posts This Week"
          value={postsThisWeek}
          description="Scheduled & published"
          icon={CalendarDays}
        />
        <KPICard
          title="Reply Rate"
          value="—"
          description="Last 7 days"
          icon={MessageSquare}
        />
        <KPICard
          title="Escalations Open"
          value={escalationsOpen}
          description="Needs attention"
          icon={AlertTriangle}
        />
        <KPICard
          title="Top Brand"
          value={topBrand}
          description="By engagement"
          icon={Building2}
        />
      </div>
    </div>
  );
}
