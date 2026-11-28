import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import type { PrivacyRequestType } from '@platform/types';

export class InitiatePrivacyRequestDto {
  @ApiProperty({
    enum: ['EXPORT', 'DELETE'],
    example: 'EXPORT',
    description: 'GDPR / COPPA statutory privacy request type (data export or account deletion/tombstone)',
  })
  @IsNotEmpty()
  @IsEnum(['EXPORT', 'DELETE'])
  request_type: PrivacyRequestType;
}
