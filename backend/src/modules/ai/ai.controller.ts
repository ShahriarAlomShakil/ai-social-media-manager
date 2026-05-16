import { Body, Controller, Post } from '@nestjs/common';
import { AiService } from './ai.service';

// TODO: Remove or guard this controller before production.
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('test')
  async test(@Body() body: { prompt: string }): Promise<{ result: string }> {
    const result = await this.ai.generateText({ user: body.prompt });
    return { result };
  }
}
