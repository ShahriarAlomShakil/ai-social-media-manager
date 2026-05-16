import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { InsightsSyncService } from './insights-sync.service';
import { MetaModule } from '../meta/meta.module';

@Module({
  imports: [MetaModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, InsightsSyncService],
})
export class AnalyticsModule {}
