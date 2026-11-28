import { IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({ description: 'Message content (1-10000 characters)' })
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  content!: string;
}
