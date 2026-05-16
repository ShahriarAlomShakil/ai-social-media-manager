import { Controller, Get, Query, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { AnalyticsService, Range } from './analytics.service';

const VALID_RANGES = new Set<string>(['7d', '30d', '90d']);

function parseRange(raw: string | undefined): Range {
  return (raw && VALID_RANGES.has(raw) ? raw : '30d') as Range;
}

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  getOverview(@Query('range') range?: string) {
    return this.analytics.getOverview(parseRange(range));
  }

  @Get('top-posts')
  getTopPosts(
    @Query('range') range?: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit?: number,
  ) {
    return this.analytics.getTopPosts(parseRange(range), limit ?? 10);
  }

  @Get('by-brand')
  getByBrand(@Query('range') range?: string) {
    return this.analytics.getByBrand(parseRange(range));
  }

  @Get('reply-stats')
  getReplyStats() {
    return this.analytics.getReplyStats();
  }
}
