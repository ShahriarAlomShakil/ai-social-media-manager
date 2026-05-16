import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { KnowledgeCategory, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import { AiService } from '../ai/ai.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateChunkDto } from './dto/create-chunk.dto';
import { UpdateChunkDto } from './dto/update-chunk.dto';

const CHUNK_MAX_CHARS = 2000; // ≈ 500 tokens at ~4 chars/token

export interface SearchResult {
  id: string;
  category: string;
  sourceRef: string | null;
  content: string;
  distance: number;
}

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async embedText(text: string): Promise<number[]> {
    return this.ai.embed(text);
  }

  private splitIntoChunks(text: string, maxChars = CHUNK_MAX_CHARS): string[] {
    const paragraphs = text.split(/\n{2,}/);
    const chunks: string[] = [];
    let current = '';

    for (const para of paragraphs) {
      const joined = current ? `${current}\n\n${para}` : para;
      if (joined.length > maxChars && current) {
        chunks.push(current.trim());
        current = para;
      } else {
        current = joined;
      }
    }

    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  private async insertChunk(
    category: KnowledgeCategory,
    content: string,
    sourceRef: string | null,
    embedding: number[],
  ): Promise<void> {
    const id = randomUUID();
    const vectorLiteral = `[${embedding.join(',')}]`;
    const sourceRefVal = sourceRef ?? null;

    await this.prisma.$executeRaw(
      Prisma.sql`
        INSERT INTO "KnowledgeChunk" (id, category, "sourceRef", content, embedding, "createdAt")
        VALUES (
          ${id},
          ${category}::"KnowledgeCategory",
          ${sourceRefVal},
          ${content},
          ${vectorLiteral}::vector,
          NOW()
        )
      `,
    );
  }

  // ─── Admin CRUD ──────────────────────────────────────────────────────────

  async create(dto: CreateChunkDto): Promise<object> {
    const embedding = await this.embedText(dto.content);
    const id = randomUUID();
    const vectorLiteral = `[${embedding.join(',')}]`;

    await this.prisma.$executeRaw(
      Prisma.sql`
        INSERT INTO "KnowledgeChunk" (id, category, "sourceRef", content, embedding, "createdAt")
        VALUES (
          ${id},
          ${dto.category}::"KnowledgeCategory",
          ${dto.sourceRef ?? null},
          ${dto.content},
          ${vectorLiteral}::vector,
          NOW()
        )
      `,
    );

    return this.findOne(id);
  }

  async findAll(category?: KnowledgeCategory, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const where = category ? { category } : {};

    const [items, total] = await Promise.all([
      this.prisma.knowledgeChunk.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: { id: true, category: true, sourceRef: true, content: true, createdAt: true },
      }),
      this.prisma.knowledgeChunk.count({ where }),
    ]);

    return { items, total };
  }

  async findOne(id: string) {
    const chunk = await this.prisma.knowledgeChunk.findUnique({
      where: { id },
      select: { id: true, category: true, sourceRef: true, content: true, createdAt: true },
    });
    if (!chunk) throw new NotFoundException(`Knowledge chunk ${id} not found`);
    return chunk;
  }

  async update(id: string, dto: UpdateChunkDto) {
    const existing = await this.findOne(id);

    const content = dto.content ?? existing.content;
    const category = dto.category ?? existing.category;
    const sourceRef = dto.sourceRef !== undefined ? dto.sourceRef : existing.sourceRef;

    if (dto.content !== undefined) {
      const embedding = await this.embedText(content);
      const vectorLiteral = `[${embedding.join(',')}]`;

      await this.prisma.$executeRaw(
        Prisma.sql`
          UPDATE "KnowledgeChunk"
          SET content     = ${content},
              category    = ${category}::"KnowledgeCategory",
              "sourceRef" = ${sourceRef},
              embedding   = ${vectorLiteral}::vector
          WHERE id = ${id}
        `,
      );
    } else {
      await this.prisma.knowledgeChunk.update({
        where: { id },
        data: { category, sourceRef },
      });
    }

    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.knowledgeChunk.delete({ where: { id } });
  }

  // ─── Ingest ──────────────────────────────────────────────────────────────

  async ingestPlaybook(): Promise<{ chunks: number }> {
    const playbookPath = path.join(__dirname, '../../data/marketing-playbook.md');
    const text = fs.readFileSync(playbookPath, 'utf-8');
    const chunks = this.splitIntoChunks(text);

    await this.prisma.knowledgeChunk.deleteMany({
      where: { category: KnowledgeCategory.MARKETING },
    });

    for (const chunk of chunks) {
      const embedding = await this.embedText(chunk);
      await this.insertChunk(KnowledgeCategory.MARKETING, chunk, null, embedding);
    }

    this.logger.log(`Playbook ingested: ${chunks.length} chunks`);
    return { chunks: chunks.length };
  }

  async ingestBrand(brandId: string): Promise<{ chunks: number }> {
    const brand = await this.prisma.brand.findUniqueOrThrow({ where: { id: brandId } });

    await this.prisma.knowledgeChunk.deleteMany({
      where: { category: KnowledgeCategory.BRAND, sourceRef: brandId },
    });

    const text = [
      `Brand: ${brand.name}`,
      brand.tone ? `Tone: ${brand.tone}` : null,
      brand.targetAudience ? `Target Audience: ${brand.targetAudience}` : null,
      '',
      brand.rawText,
    ]
      .filter(Boolean)
      .join('\n');

    const chunks = this.splitIntoChunks(text);

    for (const chunk of chunks) {
      const embedding = await this.embedText(chunk);
      await this.insertChunk(KnowledgeCategory.BRAND, chunk, brandId, embedding);
    }

    this.logger.log(`Brand "${brand.name}" ingested: ${chunks.length} chunks`);
    return { chunks: chunks.length };
  }

  async ingestProducts(brandId: string): Promise<{ count: number }> {
    const products = await this.prisma.product.findMany({ where: { brandId } });

    await this.prisma.knowledgeChunk.deleteMany({
      where: { category: KnowledgeCategory.PRODUCT, sourceRef: brandId },
    });

    for (const product of products) {
      const text = [
        `Product: ${product.name}`,
        product.description ? product.description : null,
        product.price != null ? `Price: $${product.price}` : null,
        product.tags.length > 0 ? `Tags: ${product.tags.join(', ')}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const embedding = await this.embedText(text);
      await this.insertChunk(KnowledgeCategory.PRODUCT, text, brandId, embedding);
    }

    this.logger.log(`Products for brand ${brandId} ingested: ${products.length}`);
    return { count: products.length };
  }

  async ingestAllBrands(): Promise<{ brands: number; totalChunks: number; totalProducts: number }> {
    const brands = await this.prisma.brand.findMany({ select: { id: true, name: true } });
    let totalChunks = 0;
    let totalProducts = 0;

    for (const brand of brands) {
      const { chunks } = await this.ingestBrand(brand.id);
      const { count } = await this.ingestProducts(brand.id);
      totalChunks += chunks;
      totalProducts += count;
    }

    return { brands: brands.length, totalChunks, totalProducts };
  }

  async search(
    query: string,
    k = 5,
    filterCategories?: KnowledgeCategory[],
  ): Promise<SearchResult[]> {
    const embedding = await this.embedText(query);
    const vectorLiteral = `[${embedding.join(',')}]`;

    if (filterCategories && filterCategories.length > 0) {
      const categoryList = filterCategories
        .map((c) => `'${c}'::"KnowledgeCategory"`)
        .join(', ');

      return this.prisma.$queryRaw<SearchResult[]>(
        Prisma.sql`
          SELECT
            id,
            category::text,
            "sourceRef",
            content,
            (embedding <-> ${vectorLiteral}::vector) AS distance
          FROM "KnowledgeChunk"
          WHERE category = ANY(ARRAY[${Prisma.raw(categoryList)}]::"KnowledgeCategory"[])
          ORDER BY distance
          LIMIT ${k}
        `,
      );
    }

    return this.prisma.$queryRaw<SearchResult[]>(
      Prisma.sql`
        SELECT
          id,
          category::text,
          "sourceRef",
          content,
          (embedding <-> ${vectorLiteral}::vector) AS distance
        FROM "KnowledgeChunk"
        ORDER BY distance
        LIMIT ${k}
      `,
    );
  }
}
