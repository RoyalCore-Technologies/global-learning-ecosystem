import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class DeclareAgeDto {
  @ApiProperty({
    example: '2012-05',
    description: 'Year and month of birth formatted as YYYY-MM for age classification',
  })
  @IsNotEmpty()
  @IsString()
  @Matches(/^[0-9]{4}-(0[1-9]|1[0-2])$/, {
    message: 'birth_year_month must be formatted as YYYY-MM (e.g., 2012-05)',
  })
  birth_year_month: string;
}
