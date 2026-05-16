import { Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { QUEUE_NAMES } from '../queue/queue.module';
import { IncomingMessageJobData } from '../queue/processors/incoming-message.processor';
import { WEBHOOK_EVENTS_QUEUE } from './webhooks.controller';

interface MetaMessagingEvent {
  sender: { id: string };
  recipient: { id: string };
  timestamp: number;
  message?: { mid: string; text?: string };
}

interface MetaChangeValue {
  from?: { id: string; name?: string };
  message?: string;
  comment_id?: string;
  post_id?: string;
  created_time?: number;
}

interface MetaEntry {
  id: string;
  time: number;
  messaging?: MetaMessagingEvent[];
  changes?: { field: string; value: MetaChangeValue }[];
}

interface MetaWebhookEvent {
  object: string;
  entry: MetaEntry[];
}

@Processor(WEBHOOK_EVENTS_QUEUE)
export class WebhookProcessorService extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessorService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.INCOMING_MESSAGE) private readonly incomingQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<MetaWebhookEvent>): Promise<void> {
    const event = job.data;
    this.logger.debug(`Processing webhook: object=${event.object}, entries=${event.entry?.length}`);

    for (const entry of event.entry ?? []) {
      for (const msg of entry.messaging ?? []) {
        await this.dispatchMessage(event.object, entry.id, msg);
      }
      for (const change of entry.changes ?? []) {
        if (change.field === 'comments') {
          await this.dispatchComment(event.object, entry.id, change.value);
        } else if (change.field === 'feed') {
          this.logger.log(`Feed signal for account ${entry.id} — no action taken`);
        }
      }
    }
  }

  private async dispatchMessage(
    object: string,
    accountId: string,
    msg: MetaMessagingEvent,
  ): Promise<void> {
    if (!msg.message?.text) return;

    const data: IncomingMessageJobData = {
      platform: object === 'instagram' ? 'INSTAGRAM' : 'FACEBOOK',
      senderId: msg.sender.id,
      recipientId: accountId,
      messageText: msg.message.text,
      messageId: msg.message.mid,
      timestamp: msg.timestamp,
      messageSource: 'DM',
      raw: msg,
    };

    await this.incomingQueue.add('inbound-dm', data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
  }

  private async dispatchComment(
    object: string,
    accountId: string,
    value: MetaChangeValue,
  ): Promise<void> {
    if (!value.from?.id || !value.message) return;

    const data: IncomingMessageJobData = {
      platform: object === 'instagram' ? 'INSTAGRAM' : 'FACEBOOK',
      senderId: value.from.id,
      recipientId: accountId,
      messageText: value.message,
      messageId: value.comment_id ?? '',
      timestamp: value.created_time ? value.created_time * 1000 : Date.now(),
      messageSource: 'COMMENT',
      raw: value,
    };

    await this.incomingQueue.add('inbound-comment', data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
  }
}
