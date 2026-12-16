import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import type { ReportCategory, ReportTarget, SafetyReportSeverity } from '@platform/types';

export const REPORT_CATEGORIES: readonly ReportCategory[] = [
  'HARASSMENT',
  'INAPPROPRIATE_CONTACT',
  'IMPERSONATION',
  'UNSAFE_CONTENT',
  'PRIVACY_VIOLATION',
  'SPAM',
  'SUSPICIOUS_ACTIVITY',
  'OTHER',
] as const;

export class CreateReportDto {
  @ApiProperty({
    enum: ['POST', 'COMMENT', 'USER', 'COMMUNITY', 'MESSAGE'],
    example: 'POST',
    description: 'Type of entity being reported for policy violation',
  })
  @IsNotEmpty()
  @IsEnum(['POST', 'COMMENT', 'USER', 'COMMUNITY', 'MESSAGE'])
  target_type: ReportTarget;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID of the target post, comment, user, community, or message',
  })
  @IsNotEmpty()
  @IsUUID()
  target_id: string;

  @ApiPropertyOptional({
    enum: REPORT_CATEGORIES,
    default: 'OTHER',
    description: 'Normalized safety or policy violation category',
  })
  @IsOptional()
  @IsEnum(REPORT_CATEGORIES)
  category?: ReportCategory = 'OTHER';

  @ApiProperty({
    example: 'Contains unsolicited contact or unsafe behavior violating platform rules.',
    description: 'Detailed explanation of the safety or integrity violation',
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason: string;

  @ApiPropertyOptional({
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    default: 'LOW',
    description: 'Assessed or reported severity level',
  })
  @IsOptional()
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  severity?: SafetyReportSeverity = 'LOW';

  @ApiPropertyOptional({
    example: false,
    description: 'Flag indicating this report involves child safety or minor protection',
  })
  @IsOptional()
  @IsBoolean()
  is_child_safety_alert?: boolean = false;
}
