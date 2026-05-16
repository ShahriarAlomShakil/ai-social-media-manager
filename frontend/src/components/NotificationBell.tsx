'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getToken } from '@/lib/auth';
import {
  getNotifications,
  markRead,
  markAllRead,
  type Notification,
} from '@/lib/notifications';

const SEVERITY_CLASSES: Record<string, string> = {
  ERROR: 'text-red-600',
  WARNING: 'text-amber-600',
  INFO: 'text-blue-600',
};

export default function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const esRef = useRef<EventSource | null>(null);

  const load = useCallback(async () => {
    try {
      const page = await getNotifications(1, 20);
      setItems(page.data);
      setUnread(page.data.filter((n) => !n.read).length);
    } catch {
      // silently ignore — user may not be authenticated yet
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Open SSE stream for real-time notifications
  useEffect(() => {
    const token = getToken();
    if (!token) return;

    const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
    const es = new EventSource(`${base}/notifications/stream?token=${encodeURIComponent(token)}`);
    esRef.current = es;

    es.onmessage = (event) => {
      try {
        const notification: Notification = JSON.parse(event.data as string);
        setItems((prev) => [notification, ...prev].slice(0, 20));
        setUnread((prev) => prev + 1);

        toast(notification.title, {
          description: notification.body,
          action: notification.link
            ? {
                label: 'View',
                onClick: () => router.push(notification.link as string),
              }
            : undefined,
        });
      } catch {
        // ignore malformed events
      }
    };

    es.onerror = () => {
      // EventSource auto-reconnects; nothing to do
    };

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [router]);

  const handleClickItem = async (item: Notification) => {
    if (!item.read) {
      await markRead(item.id).catch(() => null);
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
      );
      setUnread((prev) => Math.max(0, prev - 1));
    }
    if (item.link) router.push(item.link);
  };

  const handleMarkAll = async () => {
    await markAllRead().catch(() => null);
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 min-w-[1.25rem] px-1 text-xs flex items-center justify-center"
            >
              {unread > 99 ? '99+' : unread}
            </Badge>
          )}
          <span className="sr-only">Notifications</span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 max-h-[28rem] overflow-y-auto">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
          {unread > 0 && (
            <button
              onClick={handleMarkAll}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator />

        {items.length === 0 ? (
          <p className="px-3 py-4 text-sm text-center text-muted-foreground">
            No notifications
          </p>
        ) : (
          items.map((item) => (
            <DropdownMenuItem
              key={item.id}
              onClick={() => handleClickItem(item)}
              className={`flex flex-col items-start gap-0.5 cursor-pointer ${
                item.read ? 'opacity-60' : ''
              }`}
            >
              <span
                className={`font-medium text-sm ${SEVERITY_CLASSES[item.severity] ?? ''}`}
              >
                {!item.read && (
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-current align-middle" />
                )}
                {item.title}
              </span>
              <span className="text-xs text-muted-foreground line-clamp-2">
                {item.body}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {new Date(item.createdAt).toLocaleString()}
              </span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
