import { api } from './api';

export type Platform = 'FACEBOOK' | 'INSTAGRAM' | 'WHATSAPP';
export type MessageDirection = 'IN' | 'OUT';

export interface Message {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  content: string;
  attachments: unknown | null;
  aiGenerated: boolean;
  confidenceScore: number | null;
  humanReviewed: boolean;
  sentAt: string;
  platformMessageId: string | null;
}

export interface Conversation {
  id: string;
  socialAccountId: string;
  platform: Platform;
  externalContactId: string;
  contactName: string | null;
  lastMessageAt: string;
  unread: boolean;
  escalated: boolean;
  escalatedReason: string | null;
  messages: Message[];
}

export async function listConversations(filters: {
  escalated?: boolean;
  unread?: boolean;
} = {}): Promise<Conversation[]> {
  const params: Record<string, string> = {};
  if (filters.escalated !== undefined) params.escalated = String(filters.escalated);
  if (filters.unread !== undefined) params.unread = String(filters.unread);
  const { data } = await api.get<Conversation[]>('/conversations', { params });
  return data;
}

export async function getConversation(id: string): Promise<Conversation> {
  const { data } = await api.get<Conversation>(`/conversations/${id}`);
  return data;
}

export async function sendMessage(conversationId: string, content: string): Promise<Message> {
  const { data } = await api.post<Message>(`/conversations/${conversationId}/messages`, {
    content,
  });
  return data;
}

export async function resolveConversation(id: string): Promise<Conversation> {
  const { data } = await api.post<Conversation>(`/conversations/${id}/resolve`);
  return data;
}

export async function syncConversations(): Promise<{ synced: number; errors: string[] }> {
  const { data } = await api.post<{ synced: number; errors: string[] }>('/conversations/sync');
  return data;
}

export async function suggestReply(conversationId: string): Promise<string> {
  const { data } = await api.post<{ suggestion: string }>(`/conversations/${conversationId}/suggest-reply`);
  return data.suggestion;
}
