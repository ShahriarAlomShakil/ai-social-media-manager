import { IsBoolean, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional() @IsString() businessName?: string;
  @IsOptional() @IsString() businessHours?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() shippingInfo?: string;
  @IsOptional() @IsString() refundPolicy?: string;
  @IsOptional() @IsBoolean() autoApprovePosts?: boolean;
  @IsOptional() @IsBoolean() autoReply?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(1) intentConfidenceThreshold?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1) replyConfidenceThreshold?: number;
  @IsOptional() @IsString() aiModel?: string;
  @IsOptional() @IsString() metaAppId?: string;
  @IsOptional() @IsString() metaAppSecret?: string;
  @IsOptional() @IsString() metaVerifyToken?: string;
  @IsOptional() @IsString() openrouterApiKey?: string;
}
