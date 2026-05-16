import { KnowledgeCategory } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateChunkDto {
  @IsEnum(KnowledgeCategory)
  @IsOptional()
  category?: KnowledgeCategory;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  content?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  sourceRef?: string | null;
}
