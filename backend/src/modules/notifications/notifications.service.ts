import { Injectable } from '@nestjs/common';
import { Subject, Observable } from 'rxjs';
import { NotificationSeverity, NotificationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface EmitOptions {
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  severity?: NotificationSeverity;
}

@Injectable()
export class NotificationsService {
  private readonly stream$ = new Subject<{ data: unknown }>();

  constructor(private readonly prisma: PrismaService) {}

  async emit(opts: EmitOptions) {
    const notification = await this.prisma.notification.create({
      data: {
        type: opts.type,
        title: opts.title,
        body: opts.body,
        link: opts.link ?? null,
        severity: opts.severity ?? NotificationSeverity.INFO,
      },
    });

    this.stream$.next({ data: notification });
    return notification;
  }

  getStream(): Observable<{ data: unknown }> {
    return this.stream$.asObservable();
  }

  async findAll(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.notification.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count(),
    ]);
    return { data, total, page, limit };
  }

  async markRead(id: string) {
    return this.prisma.notification.update({
      where: { id },
      data: { read: true },
    });
  }

  async markAllRead() {
    return this.prisma.notification.updateMany({
      where: { read: false },
      data: { read: true },
    });
  }

  async countUnread() {
    return this.prisma.notification.count({ where: { read: false } });
  }
}
