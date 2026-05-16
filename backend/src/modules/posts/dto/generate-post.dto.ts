import { IsString, IsEnum, IsOptional, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { Platform } from '@prisma/client';

export enum PostType {
  PRODUCT_HIGHLIGHT = 'product_highlight',
  SEASONAL = 'seasonal',
  EDUCATIONAL = 'educational',
  PROMOTIONAL = 'promotional',
}

export class GeneratePostDto {
  @IsString()
  brandId: string;

  @IsEnum(Platform)
  platform: Platform;

  @IsEnum(PostType)
  postType: PostType;

  @IsString()
  socialAccountId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  count?: number;

  @IsOptional()
  @IsString()
  seasonalContext?: string;
}
