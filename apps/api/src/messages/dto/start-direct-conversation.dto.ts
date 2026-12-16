import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class StartDirectConversationDto {
  @ApiProperty({ format: 'uuid', description: 'Recipient user ID' })
  @IsNotEmpty()
  @IsUUID()
  recipient_id: string;
}
