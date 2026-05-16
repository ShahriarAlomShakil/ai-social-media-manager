import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { KnowledgeCategory } from '@prisma/client';
import { KnowledgeService } from './knowledge.service';
import { CreateChunkDto } from './dto/create-chunk.dto';
import { UpdateChunkDto } from './dto/update-chunk.dto';
import { ListChunksDto } from './dto/list-chunks.dto';

@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  // ─── Admin CRUD ────────────────────────────────────────────────────────

  @Post('chunks')
  create(@Body() dto: CreateChunkDto) {
    return this.knowledge.create(dto);
  }

  @Get('chunks')
  findAll(@Query() query: ListChunksDto) {
    return this.knowledge.findAll(query.category, query.page, query.limit);
  }

  @Get('chunks/:id')
  findOne(@Param('id') id: string) {
    return this.knowledge.findOne(id);
  }

  @Patch('chunks/:id')
  update(@Param('id') id: string, @Body() dto: UpdateChunkDto) {
    return this.knowledge.update(id, dto);
  }

  @Delete('chunks/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.knowledge.remove(id);
  }

  // ─── Ingest ────────────────────────────────────────────────────────────

  @Post('ingest/playbook')
  ingestPlaybook() {
    return this.knowledge.ingestPlaybook();
  }

  @Post('ingest/brands')
  ingestBrands() {
    return this.knowledge.ingestAllBrands();
  }

  // ─── RAG Search ────────────────────────────────────────────────────────

  @Get('search')
  search(
    @Query('q') q: string,
    @Query('k') k?: string,
    @Query('categories') categories?: string,
  ) {
    const limit = k ? parseInt(k, 10) : 5;
    const filterCategories = categories
      ? (categories.split(',').map((c) => c.trim().toUpperCase()) as KnowledgeCategory[])
      : undefined;

    return this.knowledge.search(q, limit, filterCategories);
  }
}
