import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  NotEquals,
} from 'class-validator';

export class CreateManualAdjustmentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  creator_id: string;

  @ApiProperty({ example: 'USD' })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/, { message: 'currency must be a 3-letter ISO currency code' })
  currency: string;

  @ApiProperty({ example: -2500, description: 'Signed integer in minor units (non-zero)' })
  @IsInt()
  @NotEquals(0)
  amount_minor_units: number;

  @ApiProperty({ example: 'Compensating credit for duplicate fee deduction on tx_123' })
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(500)
  reason: string;

  @ApiProperty({ example: 'RECON-2026-12-03-001' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(160)
  source_reference: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  source_transaction_id?: string;
}

export class ReviewManualAdjustmentDto {
  @ApiPropertyOptional({ example: 'Verified against settlement report #1042.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  decision_notes?: string;
}
