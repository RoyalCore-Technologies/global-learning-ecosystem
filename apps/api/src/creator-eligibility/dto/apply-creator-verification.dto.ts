import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { UserRole } from '@platform/types';

export class ApplyCreatorVerificationDto {
  @ApiPropertyOptional({
    enum: [UserRole.CREATOR, UserRole.EDUCATOR, UserRole.RESEARCHER],
    example: UserRole.CREATOR,
    description: 'Requested academic creator role for verification review (optional).',
  })
  @IsOptional()
  @IsEnum([UserRole.CREATOR, UserRole.EDUCATOR, UserRole.RESEARCHER])
  requested_role?: UserRole.CREATOR | UserRole.EDUCATOR | UserRole.RESEARCHER;

  @ApiPropertyOptional({
    example: 'MIT Computer Science & Artificial Intelligence Lab',
    description: 'Academic or research affiliation (non-sensitive public summary).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  affiliation?: string;

  @ApiPropertyOptional({
    example: 'https://scholar.google.com/citations?user=example',
    description: 'Optional public portfolio or publication link for review.',
  })
  @IsOptional()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(300)
  portfolio_url?: string;
}
