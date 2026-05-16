import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GeminiProvider } from './gemini.provider';
import { OpenRouterProvider } from './openrouter.provider';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';
import { SeederService } from './seeder/seeder.service';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [ConfigModule, SettingsModule],
  providers: [GeminiProvider, OpenRouterProvider, AiService, SeederService],
  controllers: [AiController],
  exports: [AiService],
})
export class AiModule {}
