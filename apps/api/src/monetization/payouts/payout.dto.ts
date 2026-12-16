import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { PayoutProviderCode } from '@platform/types';

const SELECTABLE_PRODUCTION_PROVIDERS: readonly PayoutProviderCode[] = [
  'UNCONFIGURED',
  'STRIPE_CONNECT_STUB',
  'RAZORPAY_ROUTE_STUB',
];

export class CreatePayoutDraftDto {
  @ApiProperty({ example: 'USD' })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/, { message: 'currency must be a 3-letter ISO-4217 code' })
  currency: string;

  @ApiProperty({ example: 5000, description: 'Positive integer payout amount in minor currency units' })
  @IsInt()
  @IsPositive()
  amount_minor_units: number;

  @ApiProperty({ example: 'payout-2026-12-03-001' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(120)
  idempotency_key: string;

  @ApiPropertyOptional({ enum: SELECTABLE_PRODUCTION_PROVIDERS, default: 'UNCONFIGURED' })
  @IsOptional()
  @IsIn(SELECTABLE_PRODUCTION_PROVIDERS)
  provider_code?: 'UNCONFIGURED' | 'STRIPE_CONNECT_STUB' | 'RAZORPAY_ROUTE_STUB';
}

export class PayoutTransitionNoteDto {
  @ApiPropertyOptional({ example: 'Verified creator ledger reconciliation' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RunPayoutSimulationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  creator_id: string;

  @ApiProperty({ example: 'USD' })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  currency: string;

  @ApiProperty({ example: 2500 })
  @IsInt()
  @IsPositive()
  amount_minor_units: number;

  @ApiProperty({ example: 'sim-run-2026-12-03-001' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  idempotency_key: string;

  @ApiPropertyOptional({ enum: ['SUCCEED', 'FAIL', 'PENDING'], default: 'SUCCEED' })
  @IsOptional()
  @IsIn(['SUCCEED', 'FAIL', 'PENDING'])
  simulated_outcome?: 'SUCCEED' | 'FAIL' | 'PENDING';
}
