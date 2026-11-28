import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';
import type { GuardianConsentScope } from '@platform/types';

export class CreateGuardianConsentDto {
  @ApiProperty({
    example: 'guardian@parental-protection.org',
    description: 'Email of the parent or legal guardian who will receive the consent invitation',
  })
  @IsNotEmpty()
  @IsEmail()
  guardian_email: string;

  @ApiPropertyOptional({
    description: 'Custom granular feature permissions requested for the ward',
    example: {
      ai_assistant: true,
      community_read: true,
      community_post: false,
      direct_messaging_educators: true,
      direct_messaging_peers: false,
    },
  })
  @IsOptional()
  @IsObject()
  scope?: Partial<GuardianConsentScope>;
}

export class RedeemConsentDto {
  @ApiProperty({
    example: 'd9b736735c026b4887349bc982362b21762e105e4c2789f41b2a9e223594191c',
    description: 'High-entropy plaintext consent token received in the verification email',
  })
  @IsNotEmpty()
  @IsString()
  token: string;
}

export class RevokeConsentDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID of the active guardian consent record to revoke',
  })
  @IsNotEmpty()
  @IsUUID()
  consent_id: string;

  @ApiProperty({
    example: 'Parental decision to restrict online communications until new school semester.',
    description: 'Reason for revoking guardian consent and locking communication permissions',
  })
  @IsNotEmpty()
  @IsString()
  reason: string;
}
