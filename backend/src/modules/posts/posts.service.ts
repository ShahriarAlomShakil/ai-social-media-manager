import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Platform, PostStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QueryPostsDto } from './dto/query-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { ApprovePostDto } from './dto/approve-post.dto';

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryPostsDto) {
    const { status, platform, brandId, dateFrom, dateTo, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (platform) where.platform = platform;
    if (brandId) where.brandId = brandId;
    if (dateFrom || dateTo) {
      where.scheduledAt = {
        ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
        ...(dateTo ? { lte: new Date(dateTo) } : {}),
      };
    }

    const [data, total] = await Promise.all([
      this.prisma.post.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { brand: { select: { id: true, name: true } } },
      }),
      this.prisma.post.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  async findOne(id: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        brand: { select: { id: true, name: true } },
        socialAccount: { select: { id: true, name: true, platform: true } },
      },
    });
    if (!post) throw new NotFoundException(`Post ${id} not found`);
    return post;
  }

  async update(id: string, dto: UpdatePostDto) {
    await this.findOne(id);
    return this.prisma.post.update({
      where: { id },
      data: {
        ...(dto.content !== undefined && { content: dto.content }),
        ...(dto.hashtags !== undefined && { hashtags: dto.hashtags }),
        ...(dto.scheduledAt !== undefined && { scheduledAt: new Date(dto.scheduledAt) }),
      },
    });
  }

  async approve(id: string, dto: ApprovePostDto) {
    const post = await this.findOne(id);

    if (post.status !== PostStatus.DRAFT) {
      throw new BadRequestException(`Post must be in DRAFT status to approve (current: ${post.status})`);
    }

    if (dto.scheduledAt) {
      return this.prisma.post.update({
        where: { id },
        data: { status: PostStatus.SCHEDULED, scheduledAt: new Date(dto.scheduledAt) },
      });
    }

    // No scheduledAt → publish immediately
    return this.prisma.post.update({
      where: { id },
      data: { status: PostStatus.PUBLISHED, publishedAt: new Date() },
    });
  }

  async reject(id: string) {
    const post = await this.findOne(id);

    if (post.status !== PostStatus.DRAFT) {
      throw new BadRequestException(`Post must be in DRAFT status to reject (current: ${post.status})`);
    }

    return this.prisma.post.update({
      where: { id },
      data: { status: PostStatus.REJECTED },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.post.delete({ where: { id } });
  }
}
