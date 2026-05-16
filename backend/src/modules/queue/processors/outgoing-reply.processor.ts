import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { AiService } from '../../ai/ai.service';
import { KnowledgeService } from '../../knowledge/knowledge.service';
import { MetaApiService } from '../../meta/meta-api.service';
import { TokenEncryptionService } from '../../meta/token-encryption.service';
import { ConversationsService } from '../../conversations/conversations.service';
import { SettingsService } from '../../settings/settings.service';
import {
  buildIntentPrompt,
  IntentClassification,
  ConversationTurn,
} from '../../ai/prompts/intent-classification';
import { buildReplyPrompt, GeneratedReply } from '../../ai/prompts/reply-generation';
import { QUEUE_NAMES } from '../queue.constants';

export interface OutgoingReplyJobData {
  conversationId: string;
  messageId: string;
}

@Processor(QUEUE_NAMES.OUTGOING_REPLY)
export class OutgoingReplyProcessor extends WorkerHost {
  private readonly logger = new Logger(OutgoingReplyProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    private readonly ai: AiService,
    private readonly knowledge: KnowledgeService,
    private readonly metaApi: MetaApiService,
    private readonly encryption: TokenEncryptionService,
    private readonly settings: SettingsService,
  ) {
    super();
  }

  async process(job: Job<OutgoingReplyJobData>): Promise<void> {
    const { conversationId, messageId } = job.data;
    this.logger.log(`Processing reply for conversation ${conversationId}, message ${messageId} (attempt ${job.attemptsMade + 1})`);

    const appSettings = await this.settings.getSettings();
    if (!appSettings.autoReply) {
      this.logger.log(`Auto-reply disabled — marking conversation ${conversationId} for human review`);
      await this.conversations.markEscalated(conversationId, 'Auto-reply is disabled — awaiting human reply');
      return;
    }

    const intentThreshold = appSettings.intentConfidenceThreshold ?? 0.6;
    const replyThreshold = appSettings.replyConfidenceThreshold ?? 0.65;

    const conv = await this.conversations.getConversation(conversationId);

    // Use the exact message that triggered this job, not the latest one.
    // Taking the latest message causes the wrong message to be processed when
    // multiple messages arrive quickly, or when a human reply lands before the
    // job runs.
    const triggerIndex = conv.messages.findIndex((m) => m.id === messageId);

    if (triggerIndex === -1) {
      this.logger.warn(`Trigger message ${messageId} not found in conversation ${conversationId} — skipping`);
      return;
    }

    const triggerMessage = conv.messages[triggerIndex];

    if (triggerMessage.direction !== 'IN') {
      this.logger.warn(`Trigger message ${messageId} is not inbound — skipping`);
      return;
    }

    // Build conversation history from messages that arrived before the trigger.
    const history: ConversationTurn[] = conv.messages
      .slice(0, triggerIndex)
      .slice(-9)
      .map((m) => ({
        role: m.direction === 'IN' ? 'user' : 'assistant',
        content: m.content,
      }));

    // ── Intent classification ────────────────────────────────────────────────
    const intentPrompt = buildIntentPrompt({
      messageText: triggerMessage.content,
      conversationHistory: history,
    });

    let intent: IntentClassification;
    try {
      intent = await this.ai.generateJSON<IntentClassification>({
        system: intentPrompt.system,
        user: intentPrompt.user,
        schema: intentPrompt.jsonSchema,
      });
    } catch (err) {
      this.logger.error(`Intent classification failed for conversation ${conversationId}`, err);
      await this.conversations.markEscalated(conversationId, 'Intent classification error — check AI API key');
      return;
    }

    if (intent.requiresEscalation || intent.confidence < intentThreshold) {
      const reason = intent.escalationReason ?? `Low intent confidence (${intent.confidence.toFixed(2)})`;
      await this.conversations.markEscalated(conversationId, reason);
      this.logger.log(`Conversation ${conversationId} escalated at intent stage: ${reason}`);
      return;
    }

    // ── RAG: knowledge search (best-effort — empty if embeddings unavailable) ──
    let retrievedKnowledge: string[] = [];
    try {
      const knowledgeResults = await this.knowledge.search(triggerMessage.content, 5);
      retrievedKnowledge = knowledgeResults.map((k) => k.content);
    } catch (err) {
      this.logger.warn(`Knowledge search failed, proceeding without context: ${err}`);
    }

    const brand = await this.prisma.brand.findFirst({
      where: { posts: { some: { socialAccountId: conv.socialAccountId } } },
    });

    const replyPrompt = buildReplyPrompt({
      messageText: triggerMessage.content,
      intent: intent.intent,
      brand: brand ? { name: brand.name, tone: brand.tone } : null,
      retrievedKnowledge,
      businessInfo: brand?.rawText ?? '',
      conversationHistory: history,
    });

    let generated: GeneratedReply;
    try {
      generated = await this.ai.generateJSON<GeneratedReply>({
        system: replyPrompt.system,
        user: replyPrompt.user,
        schema: replyPrompt.jsonSchema,
      });
    } catch (err) {
      this.logger.error(`Reply generation failed for conversation ${conversationId}`, err);
      await this.conversations.markEscalated(conversationId, 'Reply generation error — check AI API key');
      return;
    }

    if (generated.confidence < replyThreshold || generated.suggestedAction === 'escalate') {
      await this.conversations.markEscalated(conversationId, generated.reasoning);
      this.logger.log(`Conversation ${conversationId} escalated after reply gen: ${generated.reasoning}`);
      return;
    }

    // ── Send via Meta API ────────────────────────────────────────────────────
    const account = conv.socialAccount;
    const token = this.encryption.decrypt(account.accessTokenEncrypted);

    const isComment = triggerMessage.source === 'COMMENT';

    try {
      if (isComment) {
        if (!triggerMessage.platformMessageId) {
          this.logger.warn(`Comment reply skipped — no platformMessageId on message ${messageId}`);
          await this.conversations.markEscalated(conversationId, 'Cannot reply to comment — comment ID missing');
          return;
        }
        await this.metaApi.replyToComment(triggerMessage.platformMessageId, token, generated.reply);
      } else {
        await this.metaApi.sendMessage(
          account.platformAccountId,
          token,
          conv.externalContactId,
          generated.reply,
        );
      }
    } catch (err) {
      this.logger.error(`Meta API send failed for conversation ${conversationId}`, err);
      await this.conversations.markEscalated(conversationId, 'API error when sending reply');
      return;
    }

    await this.conversations.addMessage(conversationId, {
      direction: 'OUT',
      content: generated.reply,
      aiGenerated: true,
      confidenceScore: generated.confidence,
    });

    // Mark conversation as handled (not escalated, not unread)
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { unread: false, escalated: false, escalatedReason: null },
    });

    this.logger.log(`AI reply sent for conversation ${conversationId} (confidence=${generated.confidence})`);
  }
}
