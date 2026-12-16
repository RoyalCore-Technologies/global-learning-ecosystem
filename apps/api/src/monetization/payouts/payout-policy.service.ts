import { BadRequestException, Injectable } from '@nestjs/common';
import { validateCurrencyCode, type PayoutCurrencyLimitPolicy } from '@platform/types';

/**
 * Baseline fallback policy limits (in integer minor units).
 * Explicit defaults only — overridable via PAYOUT_POLICY_LIMITS_JSON before production underwriting.
 */
const DEFAULT_CURRENCY_LIMITS: Record<string, { min: number; max: number }> = {
  USD: { min: 1000, max: 5_000_000 },
  EUR: { min: 1000, max: 5_000_000 },
  GBP: { min: 1000, max: 5_000_000 },
  CAD: { min: 1500, max: 6_500_000 },
  AUD: { min: 1500, max: 6_500_000 },
  INR: { min: 50_000, max: 200_000_000 },
  JPY: { min: 1500, max: 5_000_000 },
};

const GENERIC_FALLBACK_LIMIT = { min: 1000, max: 5_000_000 };

@Injectable()
export class PayoutPolicyService {
  getLimitsForCurrency(rawCurrency: string): PayoutCurrencyLimitPolicy {
    const currency = validateCurrencyCode(rawCurrency);
    const configured = this.readConfiguredOverrides();

    if (configured[currency]) {
      return {
        currency,
        min_minor_units: configured[currency].min,
        max_minor_units: configured[currency].max,
        policy_source: 'CONFIGURED_POLICY',
      };
    }

    const fallback = DEFAULT_CURRENCY_LIMITS[currency] || GENERIC_FALLBACK_LIMIT;
    return {
      currency,
      min_minor_units: fallback.min,
      max_minor_units: fallback.max,
      policy_source: 'DEFAULT_POLICY',
    };
  }

  validateAmountWithinPolicy(rawCurrency: string, amountMinorUnits: number): PayoutCurrencyLimitPolicy {
    const limits = this.getLimitsForCurrency(rawCurrency);

    if (!Number.isInteger(amountMinorUnits) || amountMinorUnits <= 0) {
      throw new BadRequestException(
        'Payout amount must be a positive integer in minor currency units.'
      );
    }

    if (amountMinorUnits < limits.min_minor_units) {
      throw new BadRequestException(
        `Requested payout ${amountMinorUnits} ${limits.currency} is below configured minimum (${limits.min_minor_units} ${limits.currency}).`
      );
    }

    if (amountMinorUnits > limits.max_minor_units) {
      throw new BadRequestException(
        `Requested payout ${amountMinorUnits} ${limits.currency} exceeds configured maximum (${limits.max_minor_units} ${limits.currency}).`
      );
    }

    return limits;
  }

  private readConfiguredOverrides(): Record<string, { min: number; max: number }> {
    const raw = process.env.PAYOUT_POLICY_LIMITS_JSON;
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, { min?: number; max?: number }>;
      const result: Record<string, { min: number; max: number }> = {};
      for (const [key, val] of Object.entries(parsed)) {
        if (
          /^[A-Z]{3}$/.test(key) &&
          Number.isInteger(val?.min) &&
          Number.isInteger(val?.max) &&
          (val.min as number) > 0 &&
          (val.max as number) >= (val.min as number)
        ) {
          result[key] = { min: val.min as number, max: val.max as number };
        }
      }
      return result;
    } catch {
      return {};
    }
  }
}
