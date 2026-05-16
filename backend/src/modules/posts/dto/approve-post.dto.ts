import { IsOptional, IsDateString } from 'class-validator';

export class ApprovePostDto {
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
