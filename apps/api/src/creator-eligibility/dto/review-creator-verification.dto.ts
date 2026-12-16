import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { UserRole } from '@platform/types';
import type { VerificationStatus } from '@platform/types';

export class ReviewCreatorVerificationDto {
  @ApiProperty({
    enum: ['PENDING', 'VERIFIED', 'REJECTED'],
    example: 'VERIFIED',
  })
  @IsNotEmpty()
  @IsEnum(['PENDING', 'VERIFIED', 'REJECTED'])
  verification_status: Exclude<VerificationStatus, 'NONE'>;

  @ApiPropertyOptional({
    enum: [UserRole.CREATOR, UserRole.EDUCATOR, UserRole.RESEARCHER],
    description: 'Optional audited role promotion when approving verified adult creators.',
  })
  @IsOptional()
  @IsEnum([UserRole.CREATOR, UserRole.EDUCATOR, UserRole.RESEARCHER])
  promote_role?: UserRole.CREATOR | UserRole.EDUCATOR | UserRole.RESEARCHER;

  @ApiPropertyOptional({
    example: 'Academic credentials and syllabus portfolio confirmed.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  decision_notes?: string;
}
