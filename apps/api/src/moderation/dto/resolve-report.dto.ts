import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { ReportStatus } from '@platform/types';

export class ResolveReportDto {
  @ApiProperty({
    enum: ['RESOLVED', 'DISMISSED', 'INVESTIGATING'],
    example: 'RESOLVED',
  })
  @IsNotEmpty()
  @IsEnum(['RESOLVED', 'DISMISSED', 'INVESTIGATING'])
  status: ReportStatus;

  @ApiPropertyOptional({
    example: 'Verified plagiarism against published arXiv paper. Post taken down and author warned.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  resolution_notes?: string;

  @ApiPropertyOptional({
    enum: ['NONE', 'REMOVE_CONTENT', 'BAN_USER'],
    default: 'NONE',
    description: 'Automated administrative enforcement action to execute upon resolution',
  })
  @IsOptional()
  @IsEnum(['NONE', 'REMOVE_CONTENT', 'BAN_USER'])
  action?: 'NONE' | 'REMOVE_CONTENT' | 'BAN_USER' = 'NONE';

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Specialist ID assigned to investigate or resolve the safety report',
  })
  @IsOptional()
  @IsUUID()
  assigned_specialist_id?: string;
}
