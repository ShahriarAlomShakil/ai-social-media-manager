import {
  Controller,
  Get,
  Delete,
  Post,
  Param,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MetaApiService } from './meta-api.service';
import { TokenEncryptionService } from './token-encryption.service';

@Controller('social-accounts')
export class SocialAccountsController {
  private readonly logger = new Logger(SocialAccountsController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly metaApi: MetaApiService,
    private readonly encryption: TokenEncryptionService,
  ) {}

  @Get()
  async list() {
    const accounts = await this.prisma.socialAccount.findMany({
      orderBy: { connectedAt: 'desc' },
      select: {
        id: true,
        platform: true,
        platformAccountId: true,
        name: true,
        scopes: true,
        connectedAt: true,
        lastSyncedAt: true,
        expiresAt: true,
      },
    });
    return accounts;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async disconnect(@Param('id') id: string) {
    const account = await this.prisma.socialAccount.findUnique({ where: { id } });
    if (!account) throw new NotFoundException('Social account not found');
    await this.prisma.socialAccount.delete({ where: { id } });
  }

  @Post(':id/refresh')
  async refresh(@Param('id') id: string) {
    const account = await this.prisma.socialAccount.findUnique({ where: { id } });
    if (!account) throw new NotFoundException('Social account not found');

    const currentToken = this.encryption.decrypt(account.accessTokenEncrypted);
    const newToken = await this.metaApi.getLongLivedToken(currentToken);

    await this.prisma.socialAccount.update({
      where: { id },
      data: {
        accessTokenEncrypted: this.encryption.encrypt(newToken),
        lastSyncedAt: new Date(),
      },
    });

    this.logger.log(`Refreshed token for social account ${id}`);
    return { success: true };
  }
}
