import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsUUID } from 'class-validator';

export class CreateApprovedContactDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID of the user (e.g. educator or peer) being approved for direct communication',
  })
  @IsNotEmpty()
  @IsUUID()
  approved_user_id: string;

  @ApiProperty({
    enum: ['PARENT_GUARDIAN', 'VERIFIED_EDUCATOR', 'PEER_FAMILY_FRIEND'],
    example: 'VERIFIED_EDUCATOR',
    description: 'Vetted social relationship category for the approved contact',
  })
  @IsNotEmpty()
  @IsEnum(['PARENT_GUARDIAN', 'VERIFIED_EDUCATOR', 'PEER_FAMILY_FRIEND'])
  relationship: 'PARENT_GUARDIAN' | 'VERIFIED_EDUCATOR' | 'PEER_FAMILY_FRIEND';
}
