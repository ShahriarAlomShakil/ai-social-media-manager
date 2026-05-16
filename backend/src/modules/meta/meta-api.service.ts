import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance, isAxiosError } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenEncryptionService } from './token-encryption.service';
import { SettingsService } from '../settings/settings.service';

const GRAPH_BASE = 'https://graph.facebook.com/v22.0';
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);
const TOKEN_EXPIRED_CODE = 190;
const MAX_RETRIES = 3;

interface GraphError {
  code: number;
  type: string;
  message: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface ManagedPage {
  id: string;
  name: string;
  access_token: string;
  category: string;
}

export interface IgBusinessAccount {
  id: string;
  name: string;
  username: string;
}

export interface PublishResult {
  id: string;
}

export interface PageConversations {
  data: {
    id: string;
    messages?: {
      data: { id: string; message: string; from: { id: string; name: string }; created_time: string }[];
    };
  }[];
}

@Injectable()
export class MetaApiService {
  private readonly logger = new Logger(MetaApiService.name);
  private readonly http: AxiosInstance;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly encryption: TokenEncryptionService,
    private readonly settings: SettingsService,
  ) {
    this.http = axios.create({ baseURL: GRAPH_BASE });
  }

  private async getAppCredentials() {
    return this.settings.getMetaCredentials();
  }

  // ─── Token exchange ────────────────────────────────────────────────────────

  async getLongLivedToken(shortLivedToken: string): Promise<string> {
    const { appId, appSecret } = await this.getAppCredentials();
    const { data } = await this.http.get<{ access_token: string }>('/oauth/access_token', {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: shortLivedToken,
      },
    });
    return data.access_token;
  }

  async exchangeCodeForToken(code: string, redirectUri: string): Promise<string> {
    const { appId, appSecret } = await this.getAppCredentials();
    const { data } = await this.http.get<{ access_token: string }>('/oauth/access_token', {
      params: {
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: redirectUri,
        code,
      },
    });
    return data.access_token;
  }

  // ─── Pages & accounts ─────────────────────────────────────────────────────

  async listManagedPages(userToken: string): Promise<ManagedPage[]> {
    const { data } = await this.callApi(
      (tok) =>
        this.http.get<{ data: ManagedPage[] }>('/me/accounts', {
          params: { access_token: tok },
        }),
      userToken,
    );
    return data.data;
  }

  async getInstagramBusinessAccount(
    pageId: string,
    pageToken: string,
  ): Promise<IgBusinessAccount | null> {
    const { data } = await this.callApi(
      (tok) =>
        this.http.get<{ instagram_business_account?: IgBusinessAccount }>(`/${pageId}`, {
          params: { fields: 'instagram_business_account{id,name,username}', access_token: tok },
        }),
      pageToken,
    );
    return data.instagram_business_account ?? null;
  }

  // ─── Publishing ───────────────────────────────────────────────────────────

  async publishFacebookPost(
    pageId: string,
    pageToken: string,
    payload: { message: string; imageUrl?: string },
    socialAccountId?: string,
  ): Promise<PublishResult> {
    const { data } = await this.callApi(
      (tok) => {
        if (payload.imageUrl) {
          return this.http.post<PublishResult>(
            `/${pageId}/photos`,
            { message: payload.message, url: payload.imageUrl, published: true },
            { params: { access_token: tok } },
          );
        }
        return this.http.post<PublishResult>(
          `/${pageId}/feed`,
          { message: payload.message },
          { params: { access_token: tok } },
        );
      },
      pageToken,
      socialAccountId,
    );
    return data;
  }

  async publishInstagramPost(
    igUserId: string,
    pageToken: string,
    payload: { caption: string; imageUrl: string },
    socialAccountId?: string,
  ): Promise<PublishResult> {
    const { data: container } = await this.callApi(
      (tok) =>
        this.http.post<{ id: string }>(
          `/${igUserId}/media`,
          { image_url: payload.imageUrl, caption: payload.caption },
          { params: { access_token: tok } },
        ),
      pageToken,
      socialAccountId,
    );

    const { data } = await this.callApi(
      (tok) =>
        this.http.post<PublishResult>(
          `/${igUserId}/media_publish`,
          { creation_id: container.id },
          { params: { access_token: tok } },
        ),
      pageToken,
      socialAccountId,
    );
    return data;
  }

  // ─── Webhook subscription ─────────────────────────────────────────────────

  async subscribePageToWebhook(pageId: string, pageToken: string): Promise<void> {
    await this.callApi(
      (tok) =>
        this.http.post<{ success: boolean }>(
          `/${pageId}/subscribed_apps`,
          { subscribed_fields: 'messages,messaging_postbacks,message_deliveries,messaging_reads,message_reads,feed,mention,inbox_labels' },
          { params: { access_token: tok } },
        ),
      pageToken,
    );
    this.logger.log(`Subscribed page ${pageId} to webhook events`);
  }

  // ─── Messaging ────────────────────────────────────────────────────────────

  async getPageMessages(pageId: string, pageToken: string): Promise<PageConversations> {
    const { data } = await this.callApi(
      (tok) =>
        this.http.get<PageConversations>(`/${pageId}/conversations`, {
          params: {
            fields: 'messages{id,message,from,created_time}',
            access_token: tok,
          },
        }),
      pageToken,
    );
    return data;
  }

  async getInstagramMessages(igUserId: string, pageToken: string): Promise<PageConversations> {
    const { data } = await this.callApi(
      (tok) =>
        this.http.get<PageConversations>(`/${igUserId}/conversations`, {
          params: {
            platform: 'instagram',
            fields: 'messages{id,message,from,created_time}',
            access_token: tok,
          },
        }),
      pageToken,
    );
    return data;
  }

  async sendMessage(
    pageId: string,
    pageToken: string,
    recipientId: string,
    text: string,
  ): Promise<{ message_id: string }> {
    const { data } = await this.callApi(
      (tok) =>
        this.http.post<{ message_id: string }>(
          `/${pageId}/messages`,
          { recipient: { id: recipientId }, message: { text } },
          { params: { access_token: tok } },
        ),
      pageToken,
    );
    return data;
  }

  async replyToComment(
    commentId: string,
    pageToken: string,
    message: string,
  ): Promise<{ id: string }> {
    const { data } = await this.callApi(
      (tok) =>
        this.http.post<{ id: string }>(
          `/${commentId}/replies`,
          { message },
          { params: { access_token: tok } },
        ),
      pageToken,
    );
    return data;
  }

  // ─── Internal: centralized error handler ──────────────────────────────────

  private async callApi<T>(
    fn: (token: string) => Promise<{ data: T }>,
    token: string,
    socialAccountId?: string,
  ): Promise<{ data: T }> {
    let currentToken = token;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        return await fn(currentToken);
      } catch (err) {
        const graphErr = this.extractGraphError(err);

        if (graphErr && RATE_LIMIT_CODES.has(graphErr.code)) {
          const delay = Math.pow(2, attempt) * 1000;
          this.logger.warn(`Rate limit (code ${graphErr.code}), retrying in ${delay}ms`);
          await sleep(delay);
          continue;
        }

        if (graphErr?.code === TOKEN_EXPIRED_CODE && socialAccountId) {
          try {
            currentToken = await this.refreshAccountToken(socialAccountId, currentToken);
            continue;
          } catch (refreshErr) {
            this.logger.error(`Token refresh failed for account ${socialAccountId}`, refreshErr);
            throw err;
          }
        }

        throw err;
      }
    }

    throw new Error('Max retries exceeded');
  }

  private async refreshAccountToken(socialAccountId: string, currentToken: string): Promise<string> {
    const { appId, appSecret } = await this.getAppCredentials();
    const { data } = await this.http.get<{ access_token: string }>('/oauth/access_token', {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: currentToken,
      },
    });

    const newToken = data.access_token;
    await this.prisma.socialAccount.update({
      where: { id: socialAccountId },
      data: { accessTokenEncrypted: this.encryption.encrypt(newToken) },
    });

    this.logger.log(`Refreshed token for social account ${socialAccountId}`);
    return newToken;
  }

  private extractGraphError(err: unknown): GraphError | null {
    if (isAxiosError(err) && err.response?.data?.error) {
      return err.response.data.error as GraphError;
    }
    return null;
  }
}
