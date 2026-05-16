import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { Platform } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConversationsService } from '../../conversations/conversations.service';
import { QUEUE_NAMES } from '../queue.constants';
import { OutgoingReplyJobData } from './outgoing-reply.processor';

export interface IncomingMessageJobData {
  platform: string;
  senderId: string;
  recipientId: string;
  messageText: string;
  messageId: string;
  timestamp: number;
  messageSource: 'DM' | 'COMMENT';
  raw: unknown;
}

@Processor(QUEUE_NAMES.INCOMING_MESSAGE)
export class IncomingMessageProcessor extends WorkerHost {
  private readonly logger = new Logger(IncomingMessageProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    @InjectQueue(QUEUE_NAMES.OUTGOING_REPLY) private readonly outgoingQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<IncomingMessageJobData>): Promise<void> {
    const { platform, senderId, recipientId, messageText, messageId, messageSource } = job.data;
    this.logger.log(`Processing inbound ${platform} message ${messageId} from ${senderId}`);

    const account = await this.prisma.socialAccount.findUnique({
      where: {
        platform_platformAccountId: {
          platform: platform as Platform,
          platformAccountId: recipientId,
        },
      },
    });

    if (!account) {
      this.logger.warn(`No SocialAccount found for ${platform} accountId=${recipientId} — skipping`);
      return;
    }

    const conversation = await this.conversations.upsertConversation(
      account.id,
      senderId,
      platform as Platform,
    );

    const message = await this.conversations.addMessage(conversation.id, {
      direction: 'IN',
      source: messageSource ?? 'DM',
      content: messageText,
      platformMessageId: messageId,
    });

    const jobData: OutgoingReplyJobData = {
      conversationId: conversation.id,
      messageId: message.id,
    };

    await this.outgoingQueue.add('process-reply', jobData, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });

    this.logger.log(
      `Conversation ${conversation.id} updated, enqueued reply job for message ${message.id}`,
    );
  }
}
