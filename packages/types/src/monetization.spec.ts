import { describe, it, expect } from 'vitest';
import {
  PLATFORM_REVENUE_SPLIT,
  type Subscription,
  type CreatorPayoutRecord,
  type WebhookProcessingStatus,
  type AllowlistedWebhookPayload,
  type ProcessWebhookRpcParams,
  type ProcessWebhookRpcResult,
  ZERO_DECIMAL_CURRENCIES,
  THREE_DECIMAL_CURRENCIES,
  STANDARD_TWO_DECIMAL_CURRENCIES,
  isValidCurrencyCode,
  validateCurrencyCode,
  getCurrencyDecimals,
  toMinorUnits,
  fromMinorUnits,
} from './monetization.js';

describe('Monetization Types & Contracts', () => {
  it('defines the standard platform revenue split accurately', () => {
    expect(PLATFORM_REVENUE_SPLIT.CREATOR_PERCENTAGE).toBe(0.85);
    expect(PLATFORM_REVENUE_SPLIT.PLATFORM_FEE_PERCENTAGE).toBe(0.15);
    expect(PLATFORM_REVENUE_SPLIT.CREATOR_PERCENTAGE + PLATFORM_REVENUE_SPLIT.PLATFORM_FEE_PERCENTAGE).toBe(1.0);
  });

  it('validates subscription model shape and typing constraints', () => {
    const sub: Subscription = {
      id: 'sub-123',
      user_id: 'usr-456',
      provider: 'STRIPE',
      provider_customer_id: 'cus_xyz',
      provider_subscription_id: 'sub_xyz',
      status: 'ACTIVE',
      tier: 'PRO_LEARNER',
      current_period_start: new Date().toISOString(),
      current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
      cancel_at_period_end: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    expect(sub.status).toBe('ACTIVE');
    expect(sub.provider).toBe('STRIPE');
    expect(sub.cancel_at_period_end).toBe(false);
  });

  it('validates creator payout record structure', () => {
    const payout: CreatorPayoutRecord = {
      id: 'pay-001',
      creator_id: 'creator-999',
      amount_cents: 8500,
      currency: 'USD',
      provider_transfer_id: 'tr_123',
      status: 'PAID',
      created_at: new Date().toISOString(),
    };

    expect(payout.amount_cents).toBe(8500);
    expect(payout.currency).toBe('USD');
    expect(payout.status).toBe('PAID');
  });

  it('verifies WebhookProcessingStatus type expansion', () => {
    const statuses: WebhookProcessingStatus[] = [
      'RECEIVED',
      'PROCESSING',
      'SUCCESS',
      'DUPLICATE',
      'FAILED',
      'RETRY_PENDING',
      'DEAD_LETTER',
      'IGNORED',
    ];
    expect(statuses).toHaveLength(8);
  });

  it('verifies AllowlistedWebhookPayload structure excludes sensitive PII and raw card info', () => {
    const payload: AllowlistedWebhookPayload = {
      provider_event_id: 'evt_test_123',
      event_type: 'payment_intent.succeeded',
      timestamp: new Date().toISOString(),
      object_ids: {
        customer_id: 'cus_abc',
        subscription_id: 'sub_xyz',
        transaction_id: 'ch_test_456',
      },
      financial: {
        amount_minor_units: 2900,
        currency: 'USD',
        status: 'succeeded',
      },
      metadata: {
        user_id: '00000000-0000-0000-0000-000000000001',
        tier: 'PRO_LEARNER',
      },
    };

    expect(payload.provider_event_id).toBe('evt_test_123');
    expect(payload.financial.amount_minor_units).toBe(2900);
    // Explicitly confirm no card numbers or CVVs can exist on this strict type
    expect((payload as Record<string, unknown>).raw_body).toBeUndefined();
    expect((payload as Record<string, unknown>).card).toBeUndefined();
  });

  it('validates ProcessWebhookRpcParams and Result contract types', () => {
    const params: ProcessWebhookRpcParams = {
      p_event_id: '00000000-0000-0000-0000-000000000001',
      p_user_id: '00000000-0000-0000-0000-000000000002',
      p_provider: 'STRIPE',
      p_provider_transaction_id: 'txn_123',
      p_amount_cents: 2900,
      p_currency: 'USD',
      p_tier: 'PRO_LEARNER',
      p_provider_subscription_id: 'sub_123',
      p_provider_customer_id: 'cus_123',
      p_current_period_start: new Date().toISOString(),
      p_current_period_end: new Date().toISOString(),
      p_cancel_at_period_end: false,
      p_subscription_status: 'ACTIVE',
      p_entitlement_status: 'ACTIVE',
      p_is_refund: false,
      p_is_partial_refund: false,
      p_metadata: { source: 'checkout_session' },
    };

    const result: ProcessWebhookRpcResult = {
      success: true,
      transaction_id: '00000000-0000-0000-0000-000000000003',
      subscription_id: '00000000-0000-0000-0000-000000000004',
      entitlement_id: '00000000-0000-0000-0000-000000000005',
    };

    expect(params.p_provider).toBe('STRIPE');
    expect(result.success).toBe(true);
    expect(result.transaction_id).toBeDefined();
  });
});

describe('ISO 4217 Currency Minor-Unit Resolution', () => {
  describe('Zero-Decimal Currencies (JPY, KRW, etc.)', () => {
    it('identifies zero-decimal currencies correctly', () => {
      expect(ZERO_DECIMAL_CURRENCIES.has('JPY')).toBe(true);
      expect(ZERO_DECIMAL_CURRENCIES.has('KRW')).toBe(true);
      expect(ZERO_DECIMAL_CURRENCIES.has('VND')).toBe(true);
      expect(ZERO_DECIMAL_CURRENCIES.has('CLP')).toBe(true);

      expect(getCurrencyDecimals('JPY')).toBe(0);
      expect(getCurrencyDecimals('KRW')).toBe(0);
      expect(getCurrencyDecimals('jpy')).toBe(0); // Normalized uppercase
    });

    it('converts to and from minor units with 0 decimals (multiplier 1)', () => {
      // 5000 JPY should remain 5000 minor units
      expect(toMinorUnits(5000, 'JPY')).toBe(5000);
      expect(fromMinorUnits(5000, 'JPY')).toBe(5000);

      // KRW
      expect(toMinorUnits(15000, 'KRW')).toBe(15000);
      expect(fromMinorUnits(15000, 'KRW')).toBe(15000);
    });
  });

  describe('Standard Two-Decimal Currencies (USD, EUR, INR, GBP, etc.)', () => {
    it('identifies standard two-decimal currencies correctly', () => {
      expect(STANDARD_TWO_DECIMAL_CURRENCIES.has('USD')).toBe(true);
      expect(STANDARD_TWO_DECIMAL_CURRENCIES.has('EUR')).toBe(true);
      expect(STANDARD_TWO_DECIMAL_CURRENCIES.has('INR')).toBe(true);
      expect(STANDARD_TWO_DECIMAL_CURRENCIES.has('GBP')).toBe(true);

      expect(getCurrencyDecimals('USD')).toBe(2);
      expect(getCurrencyDecimals('EUR')).toBe(2);
      expect(getCurrencyDecimals('INR')).toBe(2);
      expect(getCurrencyDecimals('GBP')).toBe(2);
    });

    it('converts to and from minor units with 2 decimals (multiplier 100)', () => {
      expect(toMinorUnits(29.00, 'USD')).toBe(2900);
      expect(fromMinorUnits(2900, 'USD')).toBe(29.00);

      expect(toMinorUnits(499.50, 'INR')).toBe(49950);
      expect(fromMinorUnits(49950, 'INR')).toBe(499.50);

      expect(toMinorUnits(12.34, 'EUR')).toBe(1234);
      expect(fromMinorUnits(1234, 'EUR')).toBe(12.34);
    });

    it('handles floating-point multiplication deterministically without rounding errors', () => {
      // 19.99 * 100 in vanilla JS is 1998.9999999999998
      expect(toMinorUnits(19.99, 'USD')).toBe(1999);
      expect(fromMinorUnits(1999, 'USD')).toBe(19.99);

      // 0.29 * 100
      expect(toMinorUnits(0.29, 'USD')).toBe(29);
      expect(fromMinorUnits(29, 'USD')).toBe(0.29);
    });
  });

  describe('Three-Decimal Currencies (BHD, KWD, OMR, etc.)', () => {
    it('identifies three-decimal currencies correctly', () => {
      expect(THREE_DECIMAL_CURRENCIES.has('BHD')).toBe(true);
      expect(THREE_DECIMAL_CURRENCIES.has('KWD')).toBe(true);
      expect(THREE_DECIMAL_CURRENCIES.has('OMR')).toBe(true);
      expect(THREE_DECIMAL_CURRENCIES.has('TND')).toBe(true);

      expect(getCurrencyDecimals('BHD')).toBe(3);
      expect(getCurrencyDecimals('KWD')).toBe(3);
      expect(getCurrencyDecimals('OMR')).toBe(3);
    });

    it('converts to and from minor units with 3 decimals (multiplier 1000)', () => {
      // 1.250 BHD = 1250 fils
      expect(toMinorUnits(1.25, 'BHD')).toBe(1250);
      expect(fromMinorUnits(1250, 'BHD')).toBe(1.25);

      // 10.500 KWD = 10500 fils
      expect(toMinorUnits(10.5, 'KWD')).toBe(10500);
      expect(fromMinorUnits(10500, 'KWD')).toBe(10.5);
    });
  });

  describe('Validation & Error Handling', () => {
    it('validates currency code presence and format', () => {
      expect(isValidCurrencyCode('USD')).toBe(true);
      expect(isValidCurrencyCode('usd')).toBe(true);
      expect(isValidCurrencyCode('  JPY  ')).toBe(true);
      expect(isValidCurrencyCode('BHD')).toBe(true);

      expect(isValidCurrencyCode('')).toBe(false);
      expect(isValidCurrencyCode('US')).toBe(false);
      expect(isValidCurrencyCode('USDT')).toBe(false);
      expect(isValidCurrencyCode('123')).toBe(false);
      expect(isValidCurrencyCode('XYZ')).toBe(false); // Valid ISO code format but unsupported
      expect(isValidCurrencyCode(null)).toBe(false);
      expect(isValidCurrencyCode(undefined)).toBe(false);
      expect(isValidCurrencyCode(42)).toBe(false);
    });

    it('throws descriptive errors on validateCurrencyCode for invalid currencies', () => {
      expect(() => validateCurrencyCode(null)).toThrow('Expected 3-letter string');
      expect(() => validateCurrencyCode('US')).toThrow('Must be a 3-letter uppercase alphabetic code');
      expect(() => validateCurrencyCode('XYZ')).toThrow("Unsupported currency code: 'XYZ'");
      expect(validateCurrencyCode('  eur ')).toBe('EUR');
    });

    it('throws on invalid or negative amounts in toMinorUnits', () => {
      expect(() => toMinorUnits(-5, 'USD')).toThrow('cannot be negative');
      expect(() => toMinorUnits(NaN, 'USD')).toThrow('Expected finite number');
      expect(() => toMinorUnits(Infinity, 'USD')).toThrow('Expected finite number');
      expect(() => toMinorUnits('10' as unknown as number, 'USD')).toThrow('Expected finite number');
    });

    it('throws on non-integer or negative amounts in fromMinorUnits', () => {
      expect(() => fromMinorUnits(-100, 'USD')).toThrow('cannot be negative');
      expect(() => fromMinorUnits(10.5, 'USD')).toThrow('Expected integer minor units');
      expect(() => fromMinorUnits(NaN, 'USD')).toThrow('Expected finite integer');
      expect(() => fromMinorUnits(Infinity, 'USD')).toThrow('Expected finite integer');
    });

    it('handles zero amount safely across all currency scales', () => {
      expect(toMinorUnits(0, 'USD')).toBe(0);
      expect(fromMinorUnits(0, 'USD')).toBe(0);
      expect(toMinorUnits(0, 'JPY')).toBe(0);
      expect(fromMinorUnits(0, 'JPY')).toBe(0);
      expect(toMinorUnits(0, 'BHD')).toBe(0);
      expect(fromMinorUnits(0, 'BHD')).toBe(0);
    });
  });
});
