import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MessageDirection, NotificationSeverity, NotificationType, Platform, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MetaApiService } from '../meta/meta-api.service';
import { TokenEncryptionService } from '../meta/token-encryption.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AiService } from '../ai/ai.service';

export interface AddMessageOptions {
  direction: MessageDirection;
  content: string;
  source?: 'DM' | 'COMMENT';
  attachments?: unknown[];
  platformMessageId?: string;
  aiGenerated?: boolean;
  confidenceScore?: number;
}

@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly metaApi: MetaApiService,
    private readonly encryption: TokenEncryptionService,
    private readonly notifications: NotificationsService,
    private readonly ai: AiService,
  ) {}

  async upsertConversation(
    socialAccountId: string,
    externalContactId: string,
    platform: Platform,
    contactName?: string,
  ) {
    return this.prisma.conversation.upsert({
      where: { socialAccountId_externalContactId: { socialAccountId, externalContactId } },
      create: {
        socialAccountId,
        externalContactId,
        platform,
        contactName: contactName ?? null,
        lastMessageAt: new Date(),
        unread: true,
      },
      update: {
        lastMessageAt: new Date(),
        unread: true,
        ...(contactName ? { contactName } : {}),
      },
    });
  }

  async addMessage(conversationId: string, opts: AddMessageOptions) {
    return this.prisma.message.create({
      data: {
        conversationId,
        direction: opts.direction,
        source: opts.source ?? 'DM',
        content: opts.content,
        attachments: opts.attachments ? (opts.attachments as Prisma.InputJsonValue) : undefined,
        platformMessageId: opts.platformMessageId ?? null,
        aiGenerated: opts.aiGenerated ?? false,
        confidenceScore: opts.confidenceScore ?? null,
        sentAt: new Date(),
      },
    });
  }

  async markEscalated(conversationId: string, reason: string) {
    const conv = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { escalated: true, escalatedReason: reason },
    });

    this.notifications
      .emit({
        type: NotificationType.ESCALATION,
        title: 'Message needs your reply',
        body: reason,
        link: `/inbox/${conversationId}`,
        severity: NotificationSeverity.WARNING,
      })
      .catch((err) => this.logger.error(`Failed to emit escalation notification: ${err}`));

    return conv;
  }

  async listConversations(filters: {
    escalated?: boolean;
    unread?: boolean;
    platform?: Platform;
  }) {
    const where: Prisma.ConversationWhereInput = {};
    if (filters.escalated !== undefined) where.escalated = filters.escalated;
    if (filters.unread !== undefined) where.unread = filters.unread;
    if (filters.platform) where.platform = filters.platform;

    return this.prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: 'desc' },
      include: {
        messages: { orderBy: { sentAt: 'desc' }, take: 1 },
      },
    });
  }

  async getConversation(id: string) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { sentAt: 'asc' } },
        socialAccount: true,
      },
    });
    if (!conv) throw new NotFoundException(`Conversation ${id} not found`);
    return conv;
  }

  async sendManualReply(conversationId: string, content: string) {
    const conv = await this.getConversation(conversationId);
    const account = conv.socialAccount;
    const token = this.encryption.decrypt(account.accessTokenEncrypted);

    await this.metaApi.sendMessage(
      account.platformAccountId,
      token,
      conv.externalContactId,
      content,
    );

    const message = await this.addMessage(conversationId, {
      direction: 'OUT',
      content,
      aiGenerated: false,
    });

    this.logger.log(`Manual reply sent for conversation ${conversationId}`);
    return message;
  }

  async resolve(conversationId: string) {
    return this.prisma.conversation.update({
      where: { id: conversationId },
      data: { escalated: false, escalatedReason: null },
    });
  }

  async syncFromMeta(): Promise<{ synced: number; errors: string[] }> {
    const accounts = await this.prisma.socialAccount.findMany();
    let synced = 0;
    const errors: string[] = [];

    for (const account of accounts) {
      try {
        const token = this.encryption.decrypt(account.accessTokenEncrypted);
        let convData: Awaited<ReturnType<typeof this.metaApi.getPageMessages>>;

        if (account.platform === 'INSTAGRAM') {
          convData = await this.metaApi.getInstagramMessages(account.platformAccountId, token);
        } else {
          convData = await this.metaApi.getPageMessages(account.platformAccountId, token);
        }

        for (const thread of convData.data) {
          if (!thread.messages?.data?.length) continue;

          // Find the first message sent by someone other than the page (the external contact).
          const contactMsg = thread.messages.data.find(
            (m) => m.from.id !== account.platformAccountId,
          );
          if (!contactMsg) continue;

          const conversation = await this.upsertConversation(
            account.id,
            contactMsg.from.id,
            account.platform,
            contactMsg.from.name,
          );

          for (const msg of [...thread.messages.data].reverse()) {
            const direction = msg.from.id === account.platformAccountId ? 'OUT' : 'IN';
            // Deduplicate by platformMessageId when available, otherwise by content alone.
            const existing = await this.prisma.message.findFirst({
              where: {
                conversationId: conversation.id,
                ...(msg.id
                  ? { platformMessageId: msg.id }
                  : { content: msg.message }),
              },
            });
            if (existing) continue;

            await this.prisma.message.create({
              data: {
                conversationId: conversation.id,
                direction,
                content: msg.message,
                sentAt: new Date(msg.created_time),
                platformMessageId: msg.id ?? null,
                aiGenerated: false,
              },
            });
            synced++;
          }
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`Sync failed for account ${account.id}: ${msg}`);
        errors.push(`${account.platform}:${account.name} — ${msg}`);
      }
    }

    this.logger.log(`Meta sync complete: ${synced} messages imported, ${errors.length} errors`);
    return { synced, errors };
  }

  async suggestReply(conversationId: string): Promise<{ suggestion: string }> {
    const conv = await this.getConversation(conversationId);
    const recentMessages = conv.messages.slice(-10);

    const history = recentMessages
      .map((m) => `${m.direction === 'IN' ? 'Customer' : 'Agent'}: ${m.content}`)
      .join('\n');

    const system =
      'You are a helpful customer-support agent. Read the conversation and write a concise, friendly reply to the customer\'s latest message. Reply with only the message text, no labels or explanations.';

    const user = `Conversation:\n${history}\n\nWrite a reply to the customer's last message.`;

    const suggestion = await this.ai.generateText({ system, user, maxTokens: 300 });
    return { suggestion: suggestion.trim() };
  }
}
