import { api } from './api';

export interface Notification {
  id: string;
  type: 'ESCALATION' | 'POST_FAILURE' | 'SYSTEM';
  title: string;
  body: string;
  link: string | null;
  severity: 'INFO' | 'WARNING' | 'ERROR';
  read: boolean;
  createdAt: string;
}

export interface NotificationsPage {
  data: Notification[];
  total: number;
  page: number;
  limit: number;
}

export async function getNotifications(page = 1, limit = 20): Promise<NotificationsPage> {
  const { data } = await api.get<NotificationsPage>('/notifications', {
    params: { page, limit },
  });
  return data;
}

export async function markRead(id: string): Promise<Notification> {
  const { data } = await api.post<Notification>(`/notifications/${id}/read`);
  return data;
}

export async function markAllRead(): Promise<{ count: number }> {
  const { data } = await api.post<{ count: number }>('/notifications/read-all');
  return data;
}
