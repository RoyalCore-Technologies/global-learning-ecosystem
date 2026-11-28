export type PaymentProvider = 'STRIPE' | 'LEMON_SQUEEZY' | 'RAZORPAY';

export type SubscriptionStatus = 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'INCOMPLETE';

export type SubscriptionTier = 'PRO_LEARNER' | 'CREATOR_PRO' | 'ENTERPRISE';

export interface Subscription {
  id: string;
  user_id: string;
  provider: PaymentProvider;
  provider_customer_id: string;
  provider_subscription_id: string;
  status: SubscriptionStatus;
  tier: SubscriptionTier | string;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export type PayoutStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED';

export interface CreatorPayoutRecord {
  id: string;
  creator_id: string;
  amount_cents: number;
  currency: string;
  provider_transfer_id: string | null;
  status: PayoutStatus | string;
  created_at: string;
}

export interface CreatorEarningsSummary {
  creator_id: string;
  currency: string;
  total_gross_cents: number;
  total_platform_fee_cents: number;
  total_net_cents: number;
  available_balance_cents: number;
  pending_payout_cents: number;
  lifetime_paid_cents: number;
  payout_records: CreatorPayoutRecord[];
}

export interface CheckoutSessionRequest {
  tier?: SubscriptionTier;
  course_id?: string;
  provider?: PaymentProvider;
  success_url: string;
  cancel_url: string;
}

export interface CheckoutSessionResponse {
  checkout_url: string;
  session_id: string;
  provider: PaymentProvider;
  amount_cents: number;
  currency: string;
  product_name: string;
}

export interface WebhookVerificationContext {
  rawBody: string | Uint8Array;
  headers: Record<string, string | string[] | undefined>;
}

export interface WebhookVerificationResult {
  isValid: boolean;
  providerEventId: string;
  eventType: string;
  timestamp?: number;
  payload?: unknown;
  error?: string;
}

export interface CreateCheckoutSessionParams {
  userId: string;
  userEmail?: string;
  amountCents: number;
  amountMinorUnits?: number;
  currency: string;
  productName: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  mode?: 'subscription' | 'payment';
}

export interface ProviderSessionDetails {
  sessionId: string;
  provider: PaymentProvider;
  status: 'open' | 'complete' | 'expired';
  paymentStatus: 'paid' | 'unpaid' | 'no_payment_required';
  customerEmail?: string;
  amountTotalMinorUnits: number;
  currency: string;
  metadata: Record<string, string>;
}

export interface RequestRefundParams {
  transactionId: string;
  amountMinorUnits?: number;
  reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
  metadata?: Record<string, string>;
}

export interface ProviderRefundResult {
  refundId: string;
  status: 'succeeded' | 'pending' | 'failed';
  amountMinorUnits: number;
  currency: string;
}

export interface ProviderHealthResult {
  isConfigured: boolean;
  mode: 'sandbox' | 'production' | 'unconfigured';
  supportedCurrencies: string[];
  issues: string[];
}

export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;

  createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSessionResponse>;
  getCheckoutSession(sessionId: string): Promise<ProviderSessionDetails>;
  verifyPaymentStatus(paymentIdentifier: string): Promise<ProviderSessionDetails>;
  requestRefund(params: RequestRefundParams): Promise<ProviderRefundResult>;
  verifyWebhook(context: WebhookVerificationContext): Promise<WebhookVerificationResult>;
  normalizeWebhookEvent(rawEvent: unknown): PaymentWebhookPayload;
  validateConfiguration(): ProviderHealthResult;
}

export type WebhookEventType =
  | 'subscription.created'
  | 'subscription.updated'
  | 'subscription.canceled'
  | 'payment.succeeded'
  | 'payment.failed'
  | 'payment.refunded'
  | 'payout.processed'
  | 'payout.failed';

export interface PaymentWebhookPayload {
  event: WebhookEventType;
  provider: PaymentProvider;
  provider_subscription_id?: string;
  provider_customer_id?: string;
  user_id?: string;
  creator_id?: string;
  status?: SubscriptionStatus | PayoutStatus;
  tier?: string;
  current_period_start?: string;
  current_period_end?: string;
  cancel_at_period_end?: boolean;
  amount_cents?: number;
  currency?: string;
  provider_transfer_id?: string;
  is_partial_refund?: boolean;
  refund_reason?: string;
  timestamp: string;
}

export type EntitlementTier = 'FREE' | 'PRO_LEARNER' | 'CREATOR_PRO' | 'ENTERPRISE';

export type EntitlementStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export interface UserEntitlement {
  id: string;
  user_id: string;
  tier: EntitlementTier;
  features: string[];
  status: EntitlementStatus;
  active_subscription_id?: string | null;
  expires_at?: string | null;
  updated_at: string;
}

export type WebhookProcessingStatus =
  | 'RECEIVED'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'DUPLICATE'
  | 'FAILED'
  | 'RETRY_PENDING'
  | 'DEAD_LETTER'
  | 'IGNORED';

export interface WebhookProcessingResult {
  eventId: string;
  provider: PaymentProvider;
  status: WebhookProcessingStatus;
  event: WebhookEventType;
  userId?: string;
  timestamp: string;
  message?: string;
}

export interface WebhookIngestionResult {
  eventId: string;
  provider: PaymentProvider;
  status: 'RECEIVED' | 'DUPLICATE';
  inboxId?: string;
  eventType?: string;
  timestamp: string;
  message?: string;
}

export type PaymentTransactionStatus = 'SUCCEEDED' | 'PENDING' | 'FAILED' | 'REFUNDED';

export interface PaymentTransactionRecord {
  id: string;
  user_id: string;
  provider: PaymentProvider;
  provider_transaction_id: string;
  amount_cents: number;
  currency: string;
  status: PaymentTransactionStatus;
  subscription_id?: string | null;
  created_at: string;
}

/**
 * Explicit allowlisted structure for persisted webhook payloads.
 * Strictly strips raw card numbers, CVVs, passwords, IP addresses, and customer residential addresses.
 */
export interface AllowlistedWebhookPayload {
  provider_event_id: string;
  event_type: string;
  timestamp: string;
  object_ids: {
    customer_id?: string;
    subscription_id?: string;
    transaction_id?: string;
    invoice_id?: string;
    order_id?: string;
  };
  financial: {
    amount_minor_units?: number;
    currency?: string;
    status?: string;
    is_partial_refund?: boolean;
  };
  metadata: {
    user_id?: string;
    tier?: string;
    course_id?: string;
    creator_id?: string;
  };
}

/**
 * Parameters for the atomic process_monetization_webhook PostgreSQL RPC function.
 */
export interface ProcessWebhookRpcParams {
  p_event_id: string;
  p_user_id: string;
  p_provider: PaymentProvider;
  p_provider_transaction_id?: string | null;
  p_amount_cents: number;
  p_currency: string;
  p_tier?: EntitlementTier | null;
  p_provider_subscription_id?: string | null;
  p_provider_customer_id?: string | null;
  p_current_period_start?: string | null;
  p_current_period_end?: string | null;
  p_cancel_at_period_end?: boolean;
  p_subscription_status?: SubscriptionStatus | null;
  p_entitlement_status?: EntitlementStatus | null;
  p_is_refund?: boolean;
  p_is_partial_refund?: boolean;
  p_metadata?: Record<string, unknown>;
}

export interface ProcessWebhookRpcResult {
  success: boolean;
  transaction_id?: string;
  subscription_id?: string;
  entitlement_id?: string;
  error?: string;
}

/**
 * Standard platform subscription tier pricing matrix (in integer cents USD).
 */
export const TIER_PRICING_CENTS: Record<SubscriptionTier, number> = {
  PRO_LEARNER: 2900,   // $29.00 / month
  CREATOR_PRO: 7900,   // $79.00 / month
  ENTERPRISE: 29900,   // $299.00 / month
};

/**
 * Standard platform revenue split ratios.
 * 85% to Creator, 15% platform infrastructure fee.
 */
export const PLATFORM_REVENUE_SPLIT = {
  CREATOR_PERCENTAGE: 0.85,
  PLATFORM_FEE_PERCENTAGE: 0.15,
} as const;

/**
 * Tier-to-features mapping matrix for authoritative server entitlement synchronization.
 */
export const TIER_ENTITLEMENT_FEATURES: Record<EntitlementTier, string[]> = {
  FREE: ['community_access', 'basic_courses', 'free_discussions'],
  PRO_LEARNER: ['community_access', 'basic_courses', 'free_discussions', 'pro_courses', 'ai_companion', 'offline_downloads'],
  CREATOR_PRO: ['community_access', 'basic_courses', 'free_discussions', 'pro_courses', 'ai_companion', 'offline_downloads', 'course_creation', 'creator_analytics', 'community_hosting', 'monetization_payouts'],
  ENTERPRISE: ['community_access', 'basic_courses', 'free_discussions', 'pro_courses', 'ai_companion', 'offline_downloads', 'course_creation', 'creator_analytics', 'community_hosting', 'monetization_payouts', 'sso_saml', 'priority_support', 'dedicated_instance'],
};

// ==============================================================================
// ISO 4217 CURRENCY MINOR-UNIT RESOLUTION UTILITIES
// ==============================================================================

/**
 * ISO 4217 Zero-decimal currencies.
 * 1 unit in currency = 1 minor unit (no cents/sub-units).
 */
export const ZERO_DECIMAL_CURRENCIES = new Set<string>([
  'BIF', // Burundian Franc
  'CLP', // Chilean Peso
  'DJF', // Djiboutian Franc
  'GNF', // Guinean Franc
  'JPY', // Japanese Yen
  'KMF', // Comorian Franc
  'KRW', // South Korean Won
  'MGA', // Malagasy Ariary
  'PYG', // Paraguayan Guaraní
  'RWF', // Rwandan Franc
  'UGX', // Ugandan Shilling
  'VND', // Vietnamese Dong
  'VUV', // Vanuatu Vatu
  'XAF', // Central African CFA Franc
  'XOF', // West African CFA Franc
  'XPF', // CFP Franc
]);

/**
 * ISO 4217 Three-decimal currencies.
 * 1 unit in currency = 1000 minor units (e.g. Fils).
 */
export const THREE_DECIMAL_CURRENCIES = new Set<string>([
  'BHD', // Bahraini Dinar
  'IQD', // Iraqi Dinar
  'JOD', // Jordanian Dinar
  'KWD', // Kuwaiti Dinar
  'LYD', // Libyan Dinar
  'OMR', // Omani Rial
  'TND', // Tunisian Dinar
]);

/**
 * Recognized, standard 2-decimal currencies widely supported across platform providers.
 */
export const STANDARD_TWO_DECIMAL_CURRENCIES = new Set<string>([
  'USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD', 'AED', 'CHF', 'CNY',
  'BRL', 'MXN', 'NZD', 'SEK', 'NOK', 'DKK', 'PLN', 'HKD', 'ZAR', 'SAR',
  'TRY', 'THB', 'MYR', 'PHP', 'IDR', 'ILS', 'CZK', 'HUF', 'RON', 'TWD'
]);

/**
 * Validates whether a currency code conforms to 3-letter ISO 4217 alphabetic standards
 * and is recognized by the platform's multi-currency resolution matrix.
 */
export function isValidCurrencyCode(currency: unknown): boolean {
  if (typeof currency !== 'string') return false;
  const upper = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(upper)) return false;
  return (
    ZERO_DECIMAL_CURRENCIES.has(upper) ||
    THREE_DECIMAL_CURRENCIES.has(upper) ||
    STANDARD_TWO_DECIMAL_CURRENCIES.has(upper)
  );
}

/**
 * Validates and normalizes an ISO 4217 currency code.
 * Throws a descriptive Error if the code is invalid or unsupported.
 */
export function validateCurrencyCode(currency: unknown): string {
  if (typeof currency !== 'string') {
    throw new Error(`Invalid currency code: Expected 3-letter string, received ${typeof currency}`);
  }
  const upper = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(upper)) {
    throw new Error(`Invalid currency code format: '${currency}'. Must be a 3-letter uppercase alphabetic code.`);
  }
  if (!isValidCurrencyCode(upper)) {
    throw new Error(`Unsupported currency code: '${upper}'. Must be a recognized ISO 4217 currency.`);
  }
  return upper;
}

/**
 * Returns the exact number of decimal places (minor-unit exponent) for an ISO 4217 currency.
 * Rejects invalid or unsupported currency codes safely.
 */
export function getCurrencyDecimals(currency: string): number {
  const validated = validateCurrencyCode(currency);
  if (ZERO_DECIMAL_CURRENCIES.has(validated)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(validated)) return 3;
  return 2;
}

/**
 * Converts a standard decimal currency amount (e.g. 29.00 USD, 500 JPY, 10.500 BHD)
 * to its exact integer minor-unit representation.
 * Rounds deterministically to prevent floating-point drift.
 */
export function toMinorUnits(amountDecimal: number, currency: string): number {
  if (typeof amountDecimal !== 'number' || isNaN(amountDecimal) || !isFinite(amountDecimal)) {
    throw new Error(`Invalid amount: Expected finite number, received ${amountDecimal}`);
  }
  if (amountDecimal < 0) {
    throw new Error(`Invalid amount: Currency amount cannot be negative (${amountDecimal})`);
  }
  const decimals = getCurrencyDecimals(currency);
  return Math.round(amountDecimal * Math.pow(10, decimals));
}

/**
 * Converts integer minor units back to standard decimal currency units.
 * (e.g. 2900 USD minor -> 29.00, 500 JPY minor -> 500, 10500 BHD minor -> 10.500).
 */
export function fromMinorUnits(amountMinor: number, currency: string): number {
  if (typeof amountMinor !== 'number' || isNaN(amountMinor) || !isFinite(amountMinor)) {
    throw new Error(`Invalid minor amount: Expected finite integer, received ${amountMinor}`);
  }
  if (!Number.isInteger(amountMinor)) {
    throw new Error(`Invalid minor amount: Expected integer minor units, received ${amountMinor}`);
  }
  if (amountMinor < 0) {
    throw new Error(`Invalid minor amount: Minor units cannot be negative (${amountMinor})`);
  }
  const decimals = getCurrencyDecimals(currency);
  return amountMinor / Math.pow(10, decimals);
}

// ==============================================================================
// PROVIDER-NEUTRAL RESILIENCE CONTRACTS
// ==============================================================================

export type PaymentErrorCode =
  | 'GATEWAY_ERROR'
  | 'AUTHENTICATION_FAILED'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMIT_EXCEEDED'
  | 'NETWORK_TIMEOUT'
  | 'NETWORK_ERROR'
  | 'PROVIDER_UNAVAILABLE'
  | 'CARD_DECLINED'
  | 'INVALID_WEBHOOK_SIGNATURE'
  | 'IDEMPOTENCY_CONFLICT'
  | 'REFUND_FAILED';

export interface PaymentExceptionMetadata {
  code: PaymentErrorCode;
  provider?: PaymentProvider;
  status: number;
  isRetryable: boolean;
  retryAfterMs?: number;
  operation?: string;
  details?: Record<string, unknown>;
}

