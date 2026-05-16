import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConversationsService } from './conversations.service';
import { ListConversationsDto } from './dto/list-conversations.dto';
import { SendMessageDto } from './dto/send-message.dto';

@Controller('conversations')
export class ConversationsController {
  private readonly logger = new Logger(ConversationsController.name);

  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  findAll(@Query() query: ListConversationsDto) {
    return this.conversationsService.listConversations(query);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  async sync() {
    return this.conversationsService.syncFromMeta();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.conversationsService.getConversation(id);
  }

  @Post(':id/messages')
  sendMessage(@Param('id') id: string, @Body() dto: SendMessageDto) {
    return this.conversationsService.sendManualReply(id, dto.content);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Param('id') id: string) {
    return this.conversationsService.resolve(id);
  }

  @Post(':id/suggest-reply')
  @HttpCode(HttpStatus.OK)
  suggestReply(@Param('id') id: string) {
    return this.conversationsService.suggestReply(id);
  }
}
