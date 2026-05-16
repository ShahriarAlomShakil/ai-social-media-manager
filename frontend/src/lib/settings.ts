import { api } from './api';

export interface AppSettings {
  id: string;
  businessName: string | null;
  businessHours: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  shippingInfo: string | null;
  refundPolicy: string | null;
  autoApprovePosts: boolean;
  autoReply: boolean;
  intentConfidenceThreshold: number;
  replyConfidenceThreshold: number;
  aiModel: string;
  metaAppId: string | null;
  metaAppSecretSet: boolean;
  metaVerifyToken: string | null;
  openrouterApiKeySet: boolean;
  updatedAt: string;
}

export interface UpdateSettingsPayload {
  metaAppId?: string;
  metaAppSecret?: string;
  metaVerifyToken?: string;
  businessName?: string;
  autoApprovePosts?: boolean;
  autoReply?: boolean;
  openrouterApiKey?: string;
  aiModel?: string;
}


export async function getSettings(): Promise<AppSettings> {
  const { data } = await api.get<AppSettings>('/settings');
  return data;
}

export async function updateSettings(payload: UpdateSettingsPayload): Promise<AppSettings> {
  const { data } = await api.patch<AppSettings>('/settings', payload);
  return data;
}
