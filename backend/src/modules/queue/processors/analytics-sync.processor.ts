import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUE_NAMES } from '../queue.constants';

export interface AnalyticsSyncJobData {
  postId: string;
  platform: string;
  platformPostId: string;
}

@Processor(QUEUE_NAMES.ANALYTICS_SYNC)
export class AnalyticsSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(AnalyticsSyncProcessor.name);

  async process(job: Job<AnalyticsSyncJobData>): Promise<void> {
    const { postId, platform, platformPostId } = job.data;
    this.logger.log(`Syncing analytics for post ${postId} (${platform}:${platformPostId})`);

    // TODO: call Insights API for the platform, upsert metrics into PostAnalytics table
  }
}
