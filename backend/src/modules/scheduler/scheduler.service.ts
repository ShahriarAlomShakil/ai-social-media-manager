import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PostStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QUEUE_NAMES } from '../queue/queue.module';
import { PostPublishJobData } from '../queue/processors/post-publish.processor';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUE_NAMES.POST_PUBLISH) private readonly publishQueue: Queue,
  ) {}

  @Cron('* * * * *')
  async enqueueScheduledPosts(): Promise<void> {
    const now = new Date();

    // Atomically claim posts to prevent double-enqueue across concurrent instances
    const due = await this.prisma.$transaction(async (tx) => {
      const posts = await tx.post.findMany({
        where: {
          status: PostStatus.SCHEDULED,
          scheduledAt: { lte: now },
        },
        select: { id: true, platform: true },
      });

      if (posts.length === 0) return [];

      await tx.post.updateMany({
        where: { id: { in: posts.map((p) => p.id) } },
        data: { status: PostStatus.PUBLISHING },
      });

      return posts;
    });

    if (due.length === 0) return;

    this.logger.log(`Enqueuing ${due.length} scheduled post(s)`);

    await Promise.all(
      due.map((post) => {
        const data: PostPublishJobData = { postId: post.id, platform: post.platform };
        return this.publishQueue.add('publish', data);
      }),
    );
  }
}
