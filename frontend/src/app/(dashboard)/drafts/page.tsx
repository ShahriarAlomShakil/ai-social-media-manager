'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  listPosts,
  approvePost,
  rejectPost,
  updatePost,
  regeneratePost,
  type Post,
} from '@/lib/posts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CalendarClock, CheckCircle, RefreshCw, Pencil, X, Check, XCircle } from 'lucide-react';

const PLATFORM_COLOR: Record<string, string> = {
  FACEBOOK: 'bg-blue-100 text-blue-700 border-blue-200',
  INSTAGRAM: 'bg-pink-100 text-pink-700 border-pink-200',
  WHATSAPP: 'bg-green-100 text-green-700 border-green-200',
};

const PLATFORM_LABEL: Record<string, string> = {
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
  WHATSAPP: 'WhatsApp',
};

const AUTO_APPROVE_KEY = 'drafts_auto_approve_enabled';

function PlatformBadge({ platform }: { platform: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
        PLATFORM_COLOR[platform] ?? 'bg-muted text-muted-foreground'
      }`}
    >
      {PLATFORM_LABEL[platform] ?? platform}
    </span>
  );
}

function ToggleSwitch({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={enabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        enabled ? 'bg-primary' : 'bg-input'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
          enabled ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

interface EditState {
  content: string;
  hashtags: string;
}

export default function DraftsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [editMap, setEditMap] = useState<Record<string, EditState>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [autoApprove, setAutoApprove] = useState(false);
  const [schedulePost, setSchedulePost] = useState<Post | null>(null);
  const [scheduledAt, setScheduledAt] = useState('');

  useEffect(() => {
    setAutoApprove(localStorage.getItem(AUTO_APPROVE_KEY) === 'true');
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const result = await listPosts({ status: 'DRAFT', limit: 50 });
      setPosts(result.data);
    } catch {
      toast.error('Failed to load drafts');
    } finally {
      setLoading(false);
    }
  }

  function toggleAutoApprove() {
    const next = !autoApprove;
    setAutoApprove(next);
    localStorage.setItem(AUTO_APPROVE_KEY, String(next));
    toast.success(next ? 'Auto-approve enabled for the next 7 days' : 'Auto-approve disabled');
  }

  function startEdit(post: Post) {
    setEditMap((prev) => ({
      ...prev,
      [post.id]: { content: post.content, hashtags: post.hashtags.join(' ') },
    }));
  }

  function cancelEdit(postId: string) {
    setEditMap((prev) => {
      const next = { ...prev };
      delete next[postId];
      return next;
    });
  }

  async function saveEdit(post: Post) {
    const edit = editMap[post.id];
    if (!edit) return;
    setSavingId(post.id);
    try {
      const hashtags = edit.hashtags
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`));
      const updated = await updatePost(post.id, { content: edit.content, hashtags });
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      cancelEdit(post.id);
      toast.success('Post updated');
    } catch {
      toast.error('Failed to save changes');
    } finally {
      setSavingId(null);
    }
  }

  async function handleApproveNow(post: Post) {
    setActionId(post.id);
    try {
      await approvePost(post.id);
      toast.success('Post approved for immediate publish');
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch {
      toast.error('Failed to approve post');
    } finally {
      setActionId(null);
    }
  }

  async function handleReject(post: Post) {
    setActionId(post.id);
    try {
      await rejectPost(post.id);
      toast.success('Post rejected');
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch {
      toast.error('Failed to reject post');
    } finally {
      setActionId(null);
    }
  }

  async function handleRegenerate(post: Post) {
    setActionId(post.id);
    try {
      const updated = await regeneratePost(post.id);
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      toast.success('Post regenerated');
    } catch {
      toast.error('Failed to regenerate post');
    } finally {
      setActionId(null);
    }
  }

  function openScheduleDialog(post: Post) {
    setSchedulePost(post);
    const defaultTime = new Date();
    defaultTime.setMinutes(defaultTime.getMinutes() + 5);
    setScheduledAt(defaultTime.toISOString().slice(0, 16));
  }

  async function handleScheduleConfirm() {
    if (!schedulePost || !scheduledAt) return;
    setActionId(schedulePost.id);
    try {
      await approvePost(schedulePost.id, new Date(scheduledAt).toISOString());
      toast.success(`Scheduled for ${new Date(scheduledAt).toLocaleString()}`);
      setPosts((prev) => prev.filter((p) => p.id !== schedulePost.id));
      setSchedulePost(null);
    } catch {
      toast.error('Failed to schedule post');
    } finally {
      setActionId(null);
    }
  }

  const isBusy = (id: string) => actionId === id || savingId === id;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Drafts</h1>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <ToggleSwitch enabled={autoApprove} onToggle={toggleAutoApprove} />
            <div>
              <p className="text-sm font-medium leading-none">Auto-approve next 7 days</p>
              <p className="text-xs text-muted-foreground mt-0.5">Bypasses this review queue</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : posts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No drafts waiting for review.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {posts.map((post) => {
            const isEditing = !!editMap[post.id];
            const edit = editMap[post.id];
            const busy = isBusy(post.id);

            return (
              <Card key={post.id} className="flex flex-col">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PlatformBadge platform={post.platform} />
                      {post.brand && (
                        <Badge variant="outline" className="text-xs">
                          {post.brand.name}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-xs text-muted-foreground">
                        {new Date(post.createdAt).toLocaleDateString()}
                      </span>
                      {!isEditing && (
                        <button
                          onClick={() => startEdit(post)}
                          className="ml-1 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                          aria-label="Edit post"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-3 flex-1">
                  {isEditing ? (
                    <Textarea
                      value={edit.content}
                      onChange={(e) =>
                        setEditMap((prev) => ({
                          ...prev,
                          [post.id]: { ...prev[post.id], content: e.target.value },
                        }))
                      }
                      rows={4}
                      className="text-sm resize-none"
                      placeholder="Caption…"
                    />
                  ) : (
                    <p className="text-sm line-clamp-4 whitespace-pre-wrap">{post.content}</p>
                  )}

                  {isEditing ? (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        Hashtags (space-separated)
                      </Label>
                      <Input
                        value={edit.hashtags}
                        onChange={(e) =>
                          setEditMap((prev) => ({
                            ...prev,
                            [post.id]: { ...prev[post.id], hashtags: e.target.value },
                          }))
                        }
                        className="text-xs"
                        placeholder="#example #hashtag"
                      />
                    </div>
                  ) : (
                    post.hashtags.length > 0 && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {post.hashtags.join(' ')}
                      </p>
                    )
                  )}

                  {post.imageUrl && !isEditing && (
                    <img
                      src={post.imageUrl}
                      alt="Post image"
                      className="rounded-md max-h-36 w-full object-cover"
                    />
                  )}

                  {isEditing ? (
                    <div className="flex gap-2 mt-auto pt-1">
                      <Button
                        size="sm"
                        onClick={() => saveEdit(post)}
                        disabled={savingId === post.id}
                        className="flex-1"
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => cancelEdit(post.id)}
                        disabled={savingId === post.id}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-auto pt-1 grid grid-cols-2 gap-1.5">
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => openScheduleDialog(post)}
                        className="text-xs"
                      >
                        <CalendarClock className="mr-1 h-3.5 w-3.5" />
                        Schedule
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => handleApproveNow(post)}
                        className="text-xs"
                      >
                        <CheckCircle className="mr-1 h-3.5 w-3.5" />
                        Post Now
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => handleRegenerate(post)}
                        className="text-xs"
                      >
                        <RefreshCw className="mr-1 h-3.5 w-3.5" />
                        Regenerate
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy}
                        onClick={() => handleReject(post)}
                        className="text-xs"
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!schedulePost} onOpenChange={(open) => !open && setSchedulePost(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Post</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label htmlFor="schedule-time">Publish date &amp; time</Label>
              <Input
                id="schedule-time"
                type="datetime-local"
                value={scheduledAt}
                min={new Date().toISOString().slice(0, 16)}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchedulePost(null)}>
              Cancel
            </Button>
            <Button
              disabled={!scheduledAt || actionId === schedulePost?.id}
              onClick={handleScheduleConfirm}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
