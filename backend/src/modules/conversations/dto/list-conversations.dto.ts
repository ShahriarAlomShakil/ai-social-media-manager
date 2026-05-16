import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';
import { Platform } from '@prisma/client';

export class ListConversationsDto {
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  escalated?: boolean;

  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  unread?: boolean;

  @IsOptional()
  @IsEnum(Platform)
  platform?: Platform;
}
