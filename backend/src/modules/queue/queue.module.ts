import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { PostPublishProcessor } from './processors/post-publish.processor';
import { IncomingMessageProcessor } from './processors/incoming-message.processor';
import { OutgoingReplyProcessor } from './processors/outgoing-reply.processor';
import { AnalyticsSyncProcessor } from './processors/analytics-sync.processor';
import { ConversationsModule } from '../conversations/conversations.module';
import { AiModule } from '../ai/ai.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { MetaModule } from '../meta/meta.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { QUEUE_NAMES } from './queue.constants';

export { QUEUE_NAMES };

const RETRY_CONFIG = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 1000 },
};

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: config.get<number>('REDIS_PORT', 6379),
        },
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 200,
        },
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUE_NAMES.POST_PUBLISH, defaultJobOptions: RETRY_CONFIG },
      { name: QUEUE_NAMES.INCOMING_MESSAGE, defaultJobOptions: RETRY_CONFIG },
      { name: QUEUE_NAMES.OUTGOING_REPLY, defaultJobOptions: RETRY_CONFIG },
      { name: QUEUE_NAMES.ANALYTICS_SYNC, defaultJobOptions: RETRY_CONFIG },
    ),
    BullBoardModule.forRoot({
      route: '/admin/queues',
      adapter: ExpressAdapter,
    }),
    BullBoardModule.forFeature(
      { name: QUEUE_NAMES.POST_PUBLISH, adapter: BullMQAdapter },
      { name: QUEUE_NAMES.INCOMING_MESSAGE, adapter: BullMQAdapter },
      { name: QUEUE_NAMES.OUTGOING_REPLY, adapter: BullMQAdapter },
      { name: QUEUE_NAMES.ANALYTICS_SYNC, adapter: BullMQAdapter },
    ),
    ConversationsModule,
    AiModule,
    KnowledgeModule,
    MetaModule,
    NotificationsModule,
    SettingsModule,
  ],
  providers: [
    PostPublishProcessor,
    IncomingMessageProcessor,
    OutgoingReplyProcessor,
    AnalyticsSyncProcessor,
  ],
  exports: [BullModule],
})
export class QueueModule {}
