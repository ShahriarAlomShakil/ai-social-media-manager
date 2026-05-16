import { IsString, IsOptional } from 'class-validator';

export class UpdateBrandDto {
  @IsOptional()
  @IsString()
  tone?: string;

  @IsOptional()
  @IsString()
  targetAudience?: string;

  @IsOptional()
  @IsString()
  rawText?: string;
}
