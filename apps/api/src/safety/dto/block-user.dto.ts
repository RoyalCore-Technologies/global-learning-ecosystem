import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class BlockUserDto {
  @ApiProperty({ format: 'uuid', description: 'UUID of the user account to block' })
  @IsNotEmpty()
  @IsUUID()
  target_user_id: string;
}
