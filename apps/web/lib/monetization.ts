import { apiClient } from './api-client';
import { formatCurrency } from './i18n/formatters';
import type {
  CheckoutSessionRequest,
  CheckoutSessionResponse,
  CreatorEarningsSummary,
  UserEntitlement,
  ApiResponse,
  SupportedLanguage,
} from '@platform/types';

/**
 * Formats monetary cents into a localized currency string using canonical locale.
 * Preserves the explicit currency code without deriving currency from language.
 */
export function formatMonetaryAmount(
  amountCents: number,
  currency: string = 'USD',
  language: SupportedLanguage = 'en'
): string {
  return formatCurrency(amountCents / 100, currency, language, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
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
