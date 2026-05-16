import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Logger,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHmac, timingSafeEqual } from 'crypto';
import { Public } from '../auth/decorators/public.decorator';
import { SettingsService } from '../settings/settings.service';

export const WEBHOOK_EVENTS_QUEUE = 'webhook-events';

// Local shapes avoid TS1272 (emitDecoratorMetadata + isolatedModules rejects express imports in param position)
interface ExpressRes {
  status(code: number): this;
  send(body: string): void;
}
interface RawBodyReq {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: Buffer;
  body: unknown;
}

@Public()
@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly config: ConfigService,
    @InjectQueue(WEBHOOK_EVENTS_QUEUE) private readonly webhookQueue: Queue,
    private readonly settingsService: SettingsService,
  ) {}

  /** Meta webhook verification handshake */
  @Get('meta')
  async verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: ExpressRes,
  ): Promise<void> {
    const { verifyToken } = await this.settingsService.getMetaCredentials();
    if (mode !== 'subscribe' || token !== verifyToken) {
      throw new ForbiddenException('Webhook verification failed');
    }
    res.status(200).send(challenge);
  }

  /** Receive Meta webhook events — must return 200 within 20 s */
  @Post('meta')
  async receive(@Req() req: RawBodyReq): Promise<{ status: string }> {
    const sig = req.headers['x-hub-signature-256'] as string | undefined;
    if (!sig || !req.rawBody) {
      throw new BadRequestException('Missing signature or body');
    }

    const { appSecret } = await this.settingsService.getMetaCredentials();
    const expected =
      'sha256=' + createHmac('sha256', appSecret).update(req.rawBody).digest('hex');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new ForbiddenException('Invalid webhook signature');
    }

    const event = req.body as Record<string, unknown>;
    await this.webhookQueue.add('process-event', event, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 200,
      removeOnFail: 500,
    });

    this.logger.debug(`Queued webhook event: object=${event['object']}`);
    return { status: 'ok' };
  }
}
