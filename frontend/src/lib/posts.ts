import { api } from './api';

export type PostStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'REJECTED';
export type Platform = 'FACEBOOK' | 'INSTAGRAM' | 'WHATSAPP';

export interface Post {
  id: string;
  platform: Platform;
  content: string;
  imageUrl: string | null;
  hashtags: string[];
  status: PostStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  platformPostId: string | null;
  error: string | null;
  createdAt: string;
  brand: { id: string; name: string } | null;
  socialAccount: { id: string; name: string; platform: Platform } | null;
}

export interface PostsPage {
  data: Post[];
  total: number;
  page: number;
  limit: number;
}

export async function listPosts(params?: {
  status?: PostStatus;
  platform?: Platform;
  page?: number;
  limit?: number;
}): Promise<PostsPage> {
  const res = await api.get<PostsPage>('/posts', { params });
  return res.data;
}

export async function approvePost(id: string, scheduledAt?: string): Promise<Post> {
  const res = await api.post<Post>(`/posts/${id}/approve`, scheduledAt ? { scheduledAt } : {});
  return res.data;
}

export async function rejectPost(id: string): Promise<Post> {
  const res = await api.post<Post>(`/posts/${id}/reject`);
  return res.data;
}

export async function updatePost(
  id: string,
  data: { scheduledAt?: string; content?: string; hashtags?: string[] },
): Promise<Post> {
  const res = await api.patch<Post>(`/posts/${id}`, data);
  return res.data;
}

export async function regeneratePost(id: string): Promise<Post> {
  const res = await api.post<Post>(`/posts/${id}/regenerate`);
  return res.data;
}

export async function generatePosts(params: {
  brandName: string;
  count: number;
  startDate: string;
  endDate: string;
}): Promise<Post[]> {
  const res = await api.post<Post[]>('/posts/generate', params);
  return res.data;
}
