import { apiClient } from './api-client';
import { formatCurrency } from './i18n/formatters';
import {
  fromMinorUnits,
  getCurrencyDecimals,
  isValidCurrencyCode,
} from '@platform/types';
import type {
  CheckoutSessionRequest,
  CheckoutSessionResponse,
  CreatorEarningsSummary,
  UserEntitlement,
  ApiResponse,
  SupportedLanguage,
} from '@platform/types';

/**
 * Formats integer minor units (e.g. USD cents, JPY yen, BHD fils) into a
 * localized currency string using ISO 4217 decimal precision.
 * Preserves the explicit currency code and sign without deriving currency from language
 * and without performing speculative FX conversions.
 */
export function formatMonetaryAmount(
  amountMinorUnits: number,
  currency: string = 'USD',
  language: SupportedLanguage = 'en'
): string {
  const safeCurrency = (currency || 'USD').trim().toUpperCase();
  if (typeof amountMinorUnits !== 'number' || !Number.isFinite(amountMinorUnits)) {
    return formatCurrency(0, safeCurrency, language);
  }

  const sign = amountMinorUnits < 0 ? -1 : 1;
  const absMinor = Math.round(Math.abs(amountMinorUnits));

  let decimalAmount: number;
  let maxDigits = 2;

  if (isValidCurrencyCode(safeCurrency)) {
    decimalAmount = sign * fromMinorUnits(absMinor, safeCurrency);
    maxDigits = getCurrencyDecimals(safeCurrency);
  } else {
    decimalAmount = (sign * absMinor) / 100;
  }

  return formatCurrency(decimalAmount, safeCurrency, language, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  });
}

/**
 * Creates an authoritative checkout session with the specified payment provider.
 * The backend validates pricing, attaches user metadata, and returns a verified hosted checkout URL.
 */
export async function createCheckoutSession(
  params: CheckoutSessionRequest
): Promise<ApiResponse<CheckoutSessionResponse>> {
  return apiClient<CheckoutSessionResponse>('monetization/checkout/session', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

/**
 * Retrieves authoritative financial analytics and payout records for the authenticated creator.
 * Requires verified educator, creator, researcher, or admin role credentials.
 */
export async function getCreatorEarnings(): Promise<ApiResponse<CreatorEarningsSummary>> {
  return apiClient<CreatorEarningsSummary>('monetization/creator/earnings');
}

/**
 * Retrieves authoritative subscription tier and active features for the authenticated user.
 */
export async function getMyEntitlements(): Promise<ApiResponse<UserEntitlement>> {
  return apiClient<UserEntitlement>('monetization/entitlements/me');
}
