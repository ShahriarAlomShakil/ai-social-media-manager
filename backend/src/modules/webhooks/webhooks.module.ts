import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { QUEUE_NAMES } from '../queue/queue.module';
import { WebhooksController, WEBHOOK_EVENTS_QUEUE } from './webhooks.controller';
import { WebhookProcessorService } from './webhook-processor.service';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    BullModule.registerQueue(
      { name: WEBHOOK_EVENTS_QUEUE },
      // Re-register to obtain the injection token — Redis connection is shared globally
      { name: QUEUE_NAMES.INCOMING_MESSAGE },
    ),
    SettingsModule,
  ],
  controllers: [WebhooksController],
  providers: [WebhookProcessorService],
})
export class WebhooksModule {}
