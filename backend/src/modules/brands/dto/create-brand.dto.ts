import { IsString, IsOptional, MinLength } from 'class-validator';

export class CreateBrandDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsOptional()
  @IsString()
  tone?: string;

  @IsOptional()
  @IsString()
  targetAudience?: string;

  @IsString()
  @MinLength(1)
  rawText: string;
}
