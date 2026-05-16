'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import {
  approvePost,
  generatePosts,
  listPosts,
  rejectPost,
  updatePost,
  type Post,
  type PostStatus,
} from '@/lib/posts';

// ─── platform styles ──────────────────────────────────────────────────────────

const PLATFORM_CHIP: Record<string, string> = {
  FACEBOOK: 'bg-blue-100 text-blue-700 border border-blue-200 hover:bg-blue-200',
  INSTAGRAM: 'bg-pink-100 text-pink-700 border border-pink-200 hover:bg-pink-200',
  WHATSAPP: 'bg-green-100 text-green-700 border border-green-200 hover:bg-green-200',
};

const PLATFORM_BADGE: Record<string, string> = {
  FACEBOOK: 'bg-blue-100 text-blue-700 border-blue-200',
  INSTAGRAM: 'bg-pink-100 text-pink-700 border-pink-200',
  WHATSAPP: 'bg-green-100 text-green-700 border-green-200',
};

const PLATFORM_SHORT: Record<string, string> = {
  FACEBOOK: 'FB',
  INSTAGRAM: 'IG',
  WHATSAPP: 'WA',
};

const STATUS_VARIANT: Record<PostStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  DRAFT: 'secondary',
  SCHEDULED: 'default',
  PUBLISHING: 'outline',
  PUBLISHED: 'default',
  FAILED: 'destructive',
  REJECTED: 'destructive',
};

// ─── calendar helpers ─────────────────────────────────────────────────────────

function buildWeeks(month: Date): Date[][] {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start, end });
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

function postsOnDay(posts: Post[], day: Date): Post[] {
  return posts.filter((p) => {
    const dt = p.scheduledAt ?? p.publishedAt;
    return dt ? isSameDay(parseISO(dt), day) : false;
  });
}

// ─── component ────────────────────────────────────────────────────────────────

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  // drawer
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editHashtags, setEditHashtags] = useState('');
  const [editScheduledAt, setEditScheduledAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  // generate dialog
  const [genOpen, setGenOpen] = useState(false);
  const [genBrand, setGenBrand] = useState('');
  const [genCount, setGenCount] = useState('5');
  const [genStart, setGenStart] = useState('');
  const [genEnd, setGenEnd] = useState('');
  const [generating, setGenerating] = useState(false);

  // ── data ──────────────────────────────────────────────────────────────────

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listPosts({ limit: 200 });
      setPosts(result.data);
    } catch {
      toast.error('Failed to load posts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ── drawer ────────────────────────────────────────────────────────────────

  function openDrawer(post: Post) {
    setSelectedPost(post);
    setEditContent(post.content);
    setEditHashtags(post.hashtags.join(' '));
    setEditScheduledAt(post.scheduledAt ? post.scheduledAt.slice(0, 16) : '');
  }

  async function handleSave() {
    if (!selectedPost) return;
    setSaving(true);
    try {
      const updated = await updatePost(selectedPost.id, {
        content: editContent,
        hashtags: editHashtags.split(/\s+/).filter(Boolean),
        scheduledAt: editScheduledAt ? new Date(editScheduledAt).toISOString() : undefined,
      });
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSelectedPost(updated);
      toast.success('Post updated');
    } catch {
      toast.error('Failed to update post');
    } finally {
      setSaving(false);
    }
  }

  async function handleApprove() {
    if (!selectedPost) return;
    setActionId(selectedPost.id);
    try {
      const updated = await approvePost(
        selectedPost.id,
        editScheduledAt ? new Date(editScheduledAt).toISOString() : undefined,
      );
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSelectedPost(updated);
      toast.success('Post approved');
    } catch {
      toast.error('Failed to approve post');
    } finally {
      setActionId(null);
    }
  }

  async function handleReject() {
    if (!selectedPost) return;
    setActionId(selectedPost.id);
    try {
      const updated = await rejectPost(selectedPost.id);
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSelectedPost(updated);
      toast.success('Post rejected');
    } catch {
      toast.error('Failed to reject post');
    } finally {
      setActionId(null);
    }
  }

  // ── generate ──────────────────────────────────────────────────────────────

  async function handleGenerate() {
    if (!genBrand || !genCount || !genStart || !genEnd) {
      toast.error('Please fill in all fields');
      return;
    }
    setGenerating(true);
    try {
      const newPosts = await generatePosts({
        brandName: genBrand,
        count: parseInt(genCount, 10),
        startDate: genStart,
        endDate: genEnd,
      });
      setPosts((prev) => [...prev, ...newPosts]);
      toast.success(`Generated ${newPosts.length} posts`);
      setGenOpen(false);
      setGenBrand('');
      setGenCount('5');
      setGenStart('');
      setGenEnd('');
    } catch {
      toast.error('Failed to generate posts');
    } finally {
      setGenerating(false);
    }
  }

  // ── render ────────────────────────────────────────────────────────────────

  const weeks = buildWeeks(currentMonth);

  return (
    <div className="flex flex-col p-6 gap-4" style={{ height: 'calc(100vh - 3.5rem)' }}>
      {/* Header row */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xl font-semibold w-44 text-center">
            {format(currentMonth, 'MMMM yyyy')}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentMonth(new Date())}
          >
            Today
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {loading && (
            <span className="text-xs text-muted-foreground">Loading…</span>
          )}
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setGenOpen(true)}>
            <Sparkles className="h-4 w-4 mr-1.5" />
            Generate batch
          </Button>
        </div>
      </div>

      {/* Calendar grid */}
      <div className="flex-1 min-h-0 border rounded-lg overflow-hidden flex flex-col">
        {/* Day-of-week header */}
        <div className="grid grid-cols-7 border-b bg-muted/40 flex-shrink-0">
          {DAY_LABELS.map((d) => (
            <div
              key={d}
              className="py-2 text-center text-xs font-medium text-muted-foreground"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Weeks */}
        <div
          className="flex-1 min-h-0 grid overflow-y-auto"
          style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(100px, 1fr))` }}
        >
          {weeks.map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 border-b last:border-b-0">
              {week.map((day, di) => {
                const dayPosts = postsOnDay(posts, day);
                const inMonth = isSameMonth(day, currentMonth);
                const today = isToday(day);

                return (
                  <div
                    key={di}
                    className={`border-r last:border-r-0 p-1 flex flex-col gap-0.5 overflow-hidden ${
                      inMonth ? '' : 'bg-muted/20'
                    }`}
                  >
                    <span
                      className={`text-xs font-medium self-start px-1.5 py-0.5 rounded-full leading-none ${
                        today
                          ? 'bg-primary text-primary-foreground'
                          : inMonth
                          ? 'text-foreground'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {format(day, 'd')}
                    </span>

                    {dayPosts.slice(0, 3).map((post) => (
                      <button
                        key={post.id}
                        onClick={() => openDrawer(post)}
                        className={`w-full text-left text-[10px] leading-tight px-1.5 py-0.5 rounded truncate font-medium transition-colors ${
                          PLATFORM_CHIP[post.platform] ?? 'bg-gray-100 text-gray-700 border border-gray-200'
                        }`}
                      >
                        {PLATFORM_SHORT[post.platform] ?? post.platform}{' '}
                        {post.content.slice(0, 22)}
                      </button>
                    ))}

                    {dayPosts.length > 3 && (
                      <span className="text-[10px] text-muted-foreground px-1">
                        +{dayPosts.length - 3} more
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Post detail drawer */}
      <Sheet open={!!selectedPost} onOpenChange={(open) => !open && setSelectedPost(null)}>
        <SheetContent className="w-[420px] sm:w-[480px] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Post details</SheetTitle>
          </SheetHeader>

          {selectedPost && (
            <div className="mt-4 space-y-4 pb-6">
              {/* Badges */}
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
                    PLATFORM_BADGE[selectedPost.platform] ?? 'bg-gray-100 text-gray-700 border-gray-200'
                  }`}
                >
                  {selectedPost.platform}
                </span>
                <Badge variant={STATUS_VARIANT[selectedPost.status]}>
                  {selectedPost.status}
                </Badge>
                {selectedPost.brand && (
                  <Badge variant="outline">{selectedPost.brand.name}</Badge>
                )}
              </div>

              {/* Image preview */}
              {selectedPost.imageUrl && (
                <img
                  src={selectedPost.imageUrl}
                  alt="Post image"
                  className="rounded-md w-full max-h-52 object-cover"
                />
              )}

              {/* Edit fields */}
              <div className="space-y-1">
                <Label htmlFor="edit-content">Caption</Label>
                <Textarea
                  id="edit-content"
                  rows={5}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-hashtags">Hashtags</Label>
                <Input
                  id="edit-hashtags"
                  value={editHashtags}
                  onChange={(e) => setEditHashtags(e.target.value)}
                  placeholder="#tag1 #tag2"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-scheduled">Scheduled at</Label>
                <Input
                  id="edit-scheduled"
                  type="datetime-local"
                  value={editScheduledAt}
                  onChange={(e) => setEditScheduledAt(e.target.value)}
                />
              </div>

              <Button
                className="w-full"
                variant="outline"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save changes'}
              </Button>

              {/* Approve / Reject — only shown for DRAFT posts */}
              {selectedPost.status === 'DRAFT' && (
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    onClick={handleApprove}
                    disabled={actionId === selectedPost.id}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    onClick={handleReject}
                    disabled={actionId === selectedPost.id}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Generate batch dialog */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate batch of posts</DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label htmlFor="gen-brand">Brand name</Label>
              <Input
                id="gen-brand"
                placeholder="Acme Coffee Co."
                value={genBrand}
                onChange={(e) => setGenBrand(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="gen-count">Number of posts</Label>
              <Input
                id="gen-count"
                type="number"
                min={1}
                max={50}
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="gen-start">Start date</Label>
                <Input
                  id="gen-start"
                  type="date"
                  value={genStart}
                  onChange={(e) => setGenStart(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-end">End date</Label>
                <Input
                  id="gen-end"
                  type="date"
                  value={genEnd}
                  onChange={(e) => setGenEnd(e.target.value)}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleGenerate} disabled={generating}>
              {generating ? 'Generating…' : 'Generate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
