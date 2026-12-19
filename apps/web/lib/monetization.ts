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

export interface CreatorPayoutEligibilitySummary {
  canReceivePayouts: boolean;
  reason?: string;
}

export interface CreatorPayoutRequestRecord {
  id: string;
  amount_minor: number;
  currency: string;
  status: string;
  created_at?: string;
}

export async function getCreatorPayoutEligibility(): Promise<
  ApiResponse<CreatorPayoutEligibilitySummary>
> {
  return apiClient<CreatorPayoutEligibilitySummary>('monetization/creator/payouts/eligibility');
}

export async function getCreatorPayoutRequests(): Promise<
  ApiResponse<CreatorPayoutRequestRecord[]>
> {
  return apiClient<CreatorPayoutRequestRecord[]>('monetization/creator/payouts');
}

export async function createCreatorPayoutDraft(params: {
  amountMinor: number;
  currency: string;
}): Promise<ApiResponse<CreatorPayoutRequestRecord>> {
  return apiClient<CreatorPayoutRequestRecord>('monetization/creator/payouts/draft', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitCreatorPayoutDraft(
  payoutId: string
): Promise<ApiResponse<CreatorPayoutRequestRecord>> {
  return apiClient<CreatorPayoutRequestRecord>(
    `monetization/creator/payouts/${encodeURIComponent(payoutId)}/submit`,
    { method: 'POST' }
  );
}

export async function cancelCreatorPayoutRequest(
  payoutId: string
): Promise<ApiResponse<CreatorPayoutRequestRecord>> {
  return apiClient<CreatorPayoutRequestRecord>(
    `monetization/creator/payouts/${encodeURIComponent(payoutId)}/cancel`,
    { method: 'POST' }
  );
}

export async function getAdminPayoutRequests(): Promise<
  ApiResponse<CreatorPayoutRequestRecord[]>
> {
  return apiClient<CreatorPayoutRequestRecord[]>('monetization/admin/payouts');
}

export async function approveAdminPayoutRequest(
  payoutId: string
): Promise<ApiResponse<CreatorPayoutRequestRecord>> {
  return apiClient<CreatorPayoutRequestRecord>(
    `monetization/admin/payouts/${encodeURIComponent(payoutId)}/approve`,
    { method: 'POST' }
  );
}

export async function cancelAdminPayoutRequest(
  payoutId: string,
  reason: string
): Promise<ApiResponse<CreatorPayoutRequestRecord>> {
  return apiClient<CreatorPayoutRequestRecord>(
    `monetization/admin/payouts/${encodeURIComponent(payoutId)}/cancel`,
    { method: 'POST', body: JSON.stringify({ reason }) }
  );
}
