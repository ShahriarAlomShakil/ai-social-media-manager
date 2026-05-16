import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { AiModule } from '../ai/ai.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { PostGenerationService } from './post-generation.service';

@Module({
  imports: [ConfigModule, PrismaModule, AiModule, KnowledgeModule],
  controllers: [PostsController],
  providers: [PostsService, PostGenerationService],
  exports: [PostsService, PostGenerationService],
})
export class PostsModule {}
