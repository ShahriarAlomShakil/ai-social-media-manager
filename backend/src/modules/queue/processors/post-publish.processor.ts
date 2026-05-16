import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { NotificationSeverity, NotificationType, Platform, PostStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { MetaApiService } from '../../meta/meta-api.service';
import { TokenEncryptionService } from '../../meta/token-encryption.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { QUEUE_NAMES } from '../queue.constants';

export interface PostPublishJobData {
  postId: string;
  platform: string;
}

@Processor(QUEUE_NAMES.POST_PUBLISH)
export class PostPublishProcessor extends WorkerHost {
  private readonly logger = new Logger(PostPublishProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly metaApi: MetaApiService,
    private readonly encryption: TokenEncryptionService,
    private readonly notifications: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<PostPublishJobData>): Promise<void> {
    const { postId } = job.data;
    this.logger.log(`Publishing post ${postId} (attempt ${job.attemptsMade + 1})`);

    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      include: { socialAccount: true },
    });

    if (!post) {
      this.logger.warn(`Post ${postId} not found — skipping`);
      return;
    }

    await this.prisma.post.update({
      where: { id: postId },
      data: { status: PostStatus.PUBLISHING },
    });

    const accessToken = this.encryption.decrypt(post.socialAccount.accessTokenEncrypted);
    const accountId = post.socialAccount.platformAccountId;

    try {
      let platformPostId: string;

      if (post.platform === Platform.FACEBOOK) {
        const result = await this.metaApi.publishFacebookPost(
          accountId,
          accessToken,
          { message: post.content, imageUrl: post.imageUrl ?? undefined },
          post.socialAccountId,
        );
        platformPostId = result.id;
      } else if (post.platform === Platform.INSTAGRAM) {
        if (!post.imageUrl) {
          throw new Error('Instagram posts require an image URL');
        }
        const result = await this.metaApi.publishInstagramPost(
          accountId,
          accessToken,
          { caption: post.content, imageUrl: post.imageUrl },
          post.socialAccountId,
        );
        platformPostId = result.id;
      } else {
        throw new Error(`Unsupported platform for publishing: ${post.platform}`);
      }

      await this.prisma.post.update({
        where: { id: postId },
        data: {
          status: PostStatus.PUBLISHED,
          platformPostId,
          publishedAt: new Date(),
          error: null,
        },
      });

      this.logger.log(`Post ${postId} published successfully → platformPostId=${platformPostId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Post ${postId} failed: ${message}`);

      const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      if (isLastAttempt) {
        await this.prisma.post.update({
          where: { id: postId },
          data: { status: PostStatus.FAILED, error: message },
        });

        this.notifications
          .emit({
            type: NotificationType.POST_FAILURE,
            title: 'Post failed to publish',
            body: message,
            link: `/drafts`,
            severity: NotificationSeverity.ERROR,
          })
          .catch((err) => this.logger.error(`Failed to emit post-failure notification: ${err}`));
      }

      throw err;
    }
  }
}
