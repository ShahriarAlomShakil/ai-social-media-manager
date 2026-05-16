'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const CATEGORIES = ['PRODUCT', 'BRAND', 'MARKETING', 'FAQ', 'POLICY'] as const;
type Category = (typeof CATEGORIES)[number];

interface Chunk {
  id: string;
  category: Category;
  sourceRef: string | null;
  content: string;
  createdAt: string;
}

const CATEGORY_STYLE: Record<Category, string> = {
  PRODUCT: 'bg-blue-100 text-blue-800',
  BRAND: 'bg-purple-100 text-purple-800',
  MARKETING: 'bg-green-100 text-green-800',
  FAQ: 'bg-yellow-100 text-yellow-800',
  POLICY: 'bg-red-100 text-red-800',
};

export default function KnowledgePage() {
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<Category | 'ALL'>('ALL');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editChunk, setEditChunk] = useState<Chunk | null>(null);
  const [deleteChunk, setDeleteChunk] = useState<Chunk | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formCategory, setFormCategory] = useState<Category>('MARKETING');
  const [formSourceRef, setFormSourceRef] = useState('');
  const [formContent, setFormContent] = useState('');

  const loadChunks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (activeCategory !== 'ALL') params.set('category', activeCategory);
      const res = await api.get<{ items: Chunk[]; total: number }>(
        `/knowledge/chunks?${params}`,
      );
      setChunks(res.data.items);
      setTotal(res.data.total);
    } finally {
      setLoading(false);
    }
  }, [activeCategory]);

  useEffect(() => {
    loadChunks();
  }, [loadChunks]);

  const openCreate = () => {
    setEditChunk(null);
    setFormCategory('MARKETING');
    setFormSourceRef('');
    setFormContent('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (chunk: Chunk) => {
    setEditChunk(chunk);
    setFormCategory(chunk.category);
    setFormSourceRef(chunk.sourceRef ?? '');
    setFormContent(chunk.content);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formContent.trim()) {
      setFormError('Content is required');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        category: formCategory,
        content: formContent.trim(),
        sourceRef: formSourceRef.trim() || null,
      };
      if (editChunk) {
        await api.patch(`/knowledge/chunks/${editChunk.id}`, payload);
      } else {
        await api.post('/knowledge/chunks', payload);
      }
      setDialogOpen(false);
      await loadChunks();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? 'Failed to save. Please try again.';
      setFormError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (chunk: Chunk) => {
    setDeleteChunk(chunk);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteChunk) return;
    setDeleting(true);
    try {
      await api.delete(`/knowledge/chunks/${deleteChunk.id}`);
      setDeleteDialogOpen(false);
      await loadChunks();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Knowledge Base</h1>
          <p className="mt-1 text-sm text-gray-500">
            Content the AI uses when generating posts and replies
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add Entry
        </Button>
      </div>

      {/* Category filter */}
      <Tabs
        value={activeCategory}
        onValueChange={(v) => setActiveCategory(v as Category | 'ALL')}
      >
        <TabsList>
          <TabsTrigger value="ALL">
            All {!loading && `(${total})`}
          </TabsTrigger>
          {CATEGORIES.map((cat) => (
            <TabsTrigger key={cat} value={cat}>
              {cat.charAt(0) + cat.slice(1).toLowerCase()}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      ) : chunks.length === 0 ? (
        <div className="py-20 text-center text-gray-500">
          <p className="mb-2">No entries yet.</p>
          <Button variant="link" onClick={openCreate}>
            Add your first entry
          </Button>
        </div>
      ) : (
        <div className="divide-y rounded-lg border bg-white">
          {chunks.map((chunk) => (
            <div
              key={chunk.id}
              className="flex items-start gap-4 p-4 hover:bg-gray-50 transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${CATEGORY_STYLE[chunk.category]}`}
                  >
                    {chunk.category}
                  </span>
                  {chunk.sourceRef && (
                    <span className="text-xs text-gray-400">{chunk.sourceRef}</span>
                  )}
                  <span className="ml-auto text-xs text-gray-400">
                    {new Date(chunk.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="line-clamp-3 whitespace-pre-line text-sm text-gray-700">
                  {chunk.content}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => openEdit(chunk)}
                  aria-label="Edit"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => openDelete(chunk)}
                  className="text-red-500 hover:text-red-600"
                  aria-label="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editChunk ? 'Edit Knowledge Entry' : 'Add Knowledge Entry'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select
                value={formCategory}
                onValueChange={(v) => setFormCategory(v as Category)}
              >
                <SelectTrigger id="category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat.charAt(0) + cat.slice(1).toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sourceRef">
                Source Reference{' '}
                <span className="text-gray-400">(optional)</span>
              </Label>
              <Input
                id="sourceRef"
                placeholder="e.g. brand-playbook, product-catalog"
                value={formSourceRef}
                onChange={(e) => setFormSourceRef(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="content">Content</Label>
              <Textarea
                id="content"
                placeholder="Enter the knowledge content..."
                className="min-h-40 resize-y"
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
              />
            </div>

            {formError && (
              <p className="text-sm text-red-600">{formError}</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editChunk ? 'Save Changes' : 'Add Entry'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Entry?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-500">
            This will permanently remove this knowledge entry and its embedding.
            This cannot be undone.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
