import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { StorageBucketCategory } from '../../adapters/storage.adapter.js';

export class RequestUploadUrlDto {
  @IsEnum(['avatars', 'courses', 'submissions'])
  bucket!: StorageBucketCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  filename!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(50 * 1024 * 1024)
  sizeBytes!: number;
}

export class CompleteUploadDto {
  @IsEnum(['avatars', 'courses', 'submissions'])
  bucket!: StorageBucketCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(320)
  objectKey!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(50 * 1024 * 1024)
  sizeBytes!: number;
}

export class RequestDownloadUrlDto {
  @IsEnum(['avatars', 'courses', 'submissions'])
  bucket!: StorageBucketCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(320)
  objectKey!: string;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(900)
  expiresInSeconds?: number;
}
