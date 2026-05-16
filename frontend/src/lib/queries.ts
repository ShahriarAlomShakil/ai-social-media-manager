import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Post, PostStatus, Platform, PostsPage } from './posts';

export type { Post, PostStatus, Platform, PostsPage };

export interface Brand {
  id: string;
  name: string;
  pageId?: string;
  platform?: Platform;
}

export interface Product {
  id: string;
  brandId: string;
  name: string;
  description?: string;
}

export interface Conversation {
  id: string;
  brandId: string;
  platform: Platform;
  participantName?: string;
  status: 'OPEN' | 'RESOLVED' | 'ESCALATED';
  lastMessageAt: string;
}

export interface Notification {
  id: string;
  type: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface PostFilters {
  status?: PostStatus;
  platform?: Platform;
  brandId?: string;
  page?: number;
  limit?: number;
}

export interface ConversationFilters {
  status?: 'OPEN' | 'RESOLVED' | 'ESCALATED';
  brandId?: string;
  platform?: Platform;
}

export function useBrands() {
  return useQuery({
    queryKey: ['brands'],
    queryFn: () => api.get<Brand[]>('/brands').then((r) => r.data),
  });
}

export function useProducts(brandId?: string) {
  return useQuery({
    queryKey: ['products', brandId],
    queryFn: () =>
      api.get<Product[]>('/products', { params: { brandId } }).then((r) => r.data),
    enabled: brandId !== undefined,
  });
}

export function useConversations(filters?: ConversationFilters) {
  return useQuery({
    queryKey: ['conversations', filters],
    queryFn: () =>
      api.get<Conversation[]>('/conversations', { params: filters }).then((r) => r.data),
  });
}

export function usePosts(filters?: PostFilters) {
  return useQuery({
    queryKey: ['posts', filters],
    queryFn: () =>
      api.get<PostsPage>('/posts', { params: filters }).then((r) => r.data),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      api.get<Notification[]>('/notifications').then((r) => r.data),
  });
}
