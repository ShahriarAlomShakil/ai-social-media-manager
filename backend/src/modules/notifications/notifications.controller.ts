import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { Observable } from 'rxjs';
import { Public } from '../auth/decorators/public.decorator';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.findAll(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
    );
  }

  // EventSource can't send Authorization headers, so we accept token as query param.
  @Public()
  @Sse('stream')
  stream(@Req() req: Request): Observable<{ data: unknown }> {
    const token =
      (req.query.token as string | undefined) ??
      (req.cookies as Record<string, string> | undefined)?.access_token;

    if (!token) throw new UnauthorizedException();

    try {
      jwt.verify(token, process.env.JWT_SECRET as string);
    } catch {
      throw new UnauthorizedException();
    }

    return new Observable<{ data: unknown }>((subscriber) => {
      const sub = this.notificationsService.getStream().subscribe({
        next: (msg) => subscriber.next(msg),
        error: (err) => subscriber.error(err),
      });

      req.on('close', () => {
        sub.unsubscribe();
        subscriber.complete();
      });

      return () => sub.unsubscribe();
    });
  }

  @Post('read-all')
  markAllRead() {
    return this.notificationsService.markAllRead();
  }

  @Post(':id/read')
  markRead(@Param('id') id: string) {
    return this.notificationsService.markRead(id);
  }
}
