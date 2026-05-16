import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { TokenEncryptionService } from './token-encryption.service';
import { MetaApiService } from './meta-api.service';
import { MetaAuthController } from './meta-auth.controller';
import { SocialAccountsController } from './social-accounts.controller';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [ConfigModule, PrismaModule, SettingsModule],
  controllers: [MetaAuthController, SocialAccountsController],
  providers: [TokenEncryptionService, MetaApiService],
  exports: [MetaApiService, TokenEncryptionService],
})
export class MetaModule {}
