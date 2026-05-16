import { api } from './api';

export type Platform = 'FACEBOOK' | 'INSTAGRAM' | 'WHATSAPP';

export interface SocialAccount {
  id: string;
  platform: Platform;
  platformAccountId: string;
  name: string;
  scopes: string[];
  connectedAt: string;
  lastSyncedAt: string | null;
  expiresAt: string | null;
}

export async function listSocialAccounts(): Promise<SocialAccount[]> {
  const { data } = await api.get<SocialAccount[]>('/social-accounts');
  return data;
}

export async function disconnectSocialAccount(id: string): Promise<void> {
  await api.delete(`/social-accounts/${id}`);
}

export async function refreshSocialAccountToken(id: string): Promise<void> {
  await api.post(`/social-accounts/${id}/refresh`);
}

export function connectMetaUrl(): string {
  return `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/auth/meta/start`;
}
