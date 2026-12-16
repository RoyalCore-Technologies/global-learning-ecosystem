import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import type { ReportStatus } from '@platform/types';

export class ResolveReportDto {
  @ApiProperty({
    enum: ['RESOLVED', 'DISMISSED', 'INVESTIGATING', 'TRIAGED', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'ESCALATED'],
    example: 'RESOLVED',
  })
  @IsNotEmpty()
  @IsEnum(['RESOLVED', 'DISMISSED', 'INVESTIGATING', 'TRIAGED', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'ESCALATED'])
  status: ReportStatus;

  @ApiPropertyOptional({
    example: 'Confirmed policy violation. Content removed and evidence snapshot preserved.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  resolution_notes?: string;

  @ApiPropertyOptional({
    enum: ['NONE', 'REMOVE_CONTENT', 'BAN_USER'],
    default: 'NONE',
    description: 'Auditable enforcement action executed upon human review',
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

export class AppealReportDto {
  @ApiProperty({ example: 'The flagged course discussion quoted a textbook citation out of context.' })
  @IsNotEmpty()
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  appeal_reason: string;
}

export class ReviewAppealDto {
  @ApiProperty({ enum: ['APPROVED', 'DENIED'] })
  @IsNotEmpty()
  @IsEnum(['APPROVED', 'DENIED'])
  decision: 'APPROVED' | 'DENIED';

  @ApiProperty({ example: 'Secondary reviewer confirmed educational context; restoring post.' })
  @IsNotEmpty()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  decision_notes: string;
}
