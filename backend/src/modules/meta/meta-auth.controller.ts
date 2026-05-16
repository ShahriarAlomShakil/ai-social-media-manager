import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  UnauthorizedException,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import * as crypto from 'crypto';
import { Public } from '../auth/decorators/public.decorator';
import { MetaApiService } from './meta-api.service';
import { TokenEncryptionService } from './token-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { Platform } from '@prisma/client';

const CSRF_COOKIE = 'meta_oauth_state';
const SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'instagram_basic',
  'instagram_content_publish',
  'pages_messaging',
  'instagram_manage_messages',
  'pages_read_user_content',
  'pages_manage_engagement',
].join(',');

@Controller('auth/meta')
export class MetaAuthController {
  private readonly logger = new Logger(MetaAuthController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly metaApi: MetaApiService,
    private readonly encryption: TokenEncryptionService,
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  @Public()
  @Get('start')
  async start(@Res() res: Response) {
    const state = crypto.randomBytes(32).toString('hex');

    res.cookie(CSRF_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000, // 10 minutes
    });

    const { appId } = await this.settingsService.getMetaCredentials();
    const redirectUri = this.redirectUri();

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      scope: SCOPES,
      response_type: 'code',
      state,
    });

    res.redirect(`https://www.facebook.com/v22.0/dialog/oauth?${params.toString()}`);
  }

  @Public()
  @Get('callback')
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const frontendBase = this.config.get<string>('FRONTEND_URL', 'http://localhost:3000');

    if (error) {
      this.logger.warn(`Meta OAuth denied: ${error}`);
      return res.redirect(`${frontendBase}/dashboard/connections?error=access_denied`);
    }

    const storedState = (req.cookies as Record<string, string>)[CSRF_COOKIE];
    res.clearCookie(CSRF_COOKIE);

    if (!storedState || storedState !== state) {
      throw new UnauthorizedException('Invalid OAuth state — possible CSRF attempt');
    }

    if (!code) {
      throw new UnauthorizedException('No authorization code received');
    }

    try {
      const shortLived = await this.metaApi.exchangeCodeForToken(code, this.redirectUri());
      const longLived = await this.metaApi.getLongLivedToken(shortLived);
      const pages = await this.metaApi.listManagedPages(longLived);

      for (const page of pages) {
        const encryptedToken = this.encryption.encrypt(page.access_token);

        const fbAccount = await this.prisma.socialAccount.upsert({
          where: {
            platform_platformAccountId: {
              platform: Platform.FACEBOOK,
              platformAccountId: page.id,
            },
          },
          update: {
            name: page.name,
            accessTokenEncrypted: encryptedToken,
            scopes: SCOPES.split(','),
            lastSyncedAt: new Date(),
          },
          create: {
            platform: Platform.FACEBOOK,
            platformAccountId: page.id,
            name: page.name,
            accessTokenEncrypted: encryptedToken,
            scopes: SCOPES.split(','),
          },
        });

        this.logger.log(`Upserted Facebook page account: ${fbAccount.id} (${page.name})`);

        await this.metaApi.subscribePageToWebhook(page.id, page.access_token).catch((err) => {
          this.logger.warn(`Could not subscribe page ${page.id} to webhook: ${err?.message}`);
        });

        const igAccount = await this.metaApi.getInstagramBusinessAccount(
          page.id,
          page.access_token,
        );

        if (igAccount) {
          const igStored = await this.prisma.socialAccount.upsert({
            where: {
              platform_platformAccountId: {
                platform: Platform.INSTAGRAM,
                platformAccountId: igAccount.id,
              },
            },
            update: {
              name: igAccount.name || igAccount.username,
              accessTokenEncrypted: encryptedToken,
              scopes: SCOPES.split(','),
              lastSyncedAt: new Date(),
            },
            create: {
              platform: Platform.INSTAGRAM,
              platformAccountId: igAccount.id,
              name: igAccount.name || igAccount.username,
              accessTokenEncrypted: encryptedToken,
              scopes: SCOPES.split(','),
            },
          });

          this.logger.log(`Upserted Instagram account: ${igStored.id} (${igAccount.username})`);
        }
      }

      res.redirect(`${frontendBase}/dashboard/connections?success=1`);
    } catch (err) {
      this.logger.error('Meta OAuth callback failed', err);
      throw new InternalServerErrorException('Failed to complete Meta OAuth flow');
    }
  }

  private redirectUri(): string {
    const backendBase = this.config.get<string>('BACKEND_URL', 'http://localhost:3001');
    return `${backendBase}/auth/meta/callback`;
  }
}
