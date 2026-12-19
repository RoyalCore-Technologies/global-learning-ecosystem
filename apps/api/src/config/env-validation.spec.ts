import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  validatePaymentEnvironment,
  validateProductionEnvironment,
} from './env-validation.js';

describe('Payment & Infrastructure Environment Validation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('validateProductionEnvironment()', () => {
    it('passes when SUPABASE_URL is valid HTTPS in production', () => {
      expect(() => {
        validateProductionEnvironment();
      }).not.toThrow();
    });

    it('throws when SUPABASE_URL contains placeholder in production', () => {
      process.env.NODE_ENV = 'production';
      process.env.SUPABASE_URL = 'https://placeholder.supabase.co';
      expect(() => {
        validateProductionEnvironment();
      }).toThrow(/SUPABASE_URL must be configured/);
    });

    it('throws when SUPABASE_URL is not HTTPS in production', () => {
      process.env.NODE_ENV = 'production';
      process.env.SUPABASE_URL = 'http://insecure-supabase.co';
      expect(() => {
        validateProductionEnvironment();
      }).toThrow(/HTTPS protocol/);
    });
  });

  describe('validatePaymentEnvironment() in Production (Fail-Closed)', () => {
    it('throws when PAYMENT_MODE=mock is set in production', () => {
      const env = {
        NODE_ENV: 'production',
        PAYMENT_MODE: 'mock',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'sk_live_' + 'synthetic_unit_fixture_key_0001',
        STRIPE_WEBHOOK_SECRET: 'whsec_' + 'synthetic_unit_webhook_value_0001',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /PAYMENT_MODE=mock is strictly prohibited in production/
      );
    });

    it('throws when ACTIVE_PAYMENT_PROVIDERS contains an unsupported provider', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE,BITCOIN_PAY',
        STRIPE_SECRET_KEY: 'sk_live_valid_prod_key_1234567890123456',
        STRIPE_WEBHOOK_SECRET: 'whsec_valid_prod_secret_1234567890',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /Unsupported payment provider 'BITCOIN_PAY'/
      );
    });

    it('throws when active Stripe has missing STRIPE_SECRET_KEY in production', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_WEBHOOK_SECRET: 'whsec_valid_prod_secret_1234567890',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /Production STRIPE_SECRET_KEY is required/
      );
    });

    it('throws when active Stripe uses test key (sk_test_*) in production', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'sk_test_51MockSandboxKey1234567890123456789',
        STRIPE_WEBHOOK_SECRET: 'whsec_valid_prod_secret_1234567890',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /cannot use test keys \(sk_test_\*\) in production/
      );
    });

    it('throws when active Stripe uses placeholder credentials in production', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'placeholder_stripe_secret_key_prod',
        STRIPE_WEBHOOK_SECRET: 'whsec_valid_prod_secret_1234567890',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /cannot use placeholder credentials/
      );
    });

    it('throws when active Stripe has missing or placeholder STRIPE_WEBHOOK_SECRET in production', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'sk_live_valid_prod_key_1234567890123456',
        STRIPE_WEBHOOK_SECRET: 'whsec_mock_stripe_secret_key_12345',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /STRIPE_WEBHOOK_SECRET cannot use placeholder credentials/
      );
    });

    it('throws when active Lemon Squeezy has missing or placeholder credentials in production', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'LEMON_SQUEEZY',
        LEMON_SQUEEZY_API_KEY: 'your-api-key-placeholder',
        LEMON_SQUEEZY_WEBHOOK_SECRET: 'whsec_valid_prod_secret_1234567890',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /Valid production Lemon Squeezy API key/
      );
    });

    it('throws when active Razorpay uses test key (rzp_test_*) or missing secret in production', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'RAZORPAY',
        RAZORPAY_KEY_ID: 'rzp_test_1234567890',
        RAZORPAY_KEY_SECRET: 'valid_secret_1234567890',
        RAZORPAY_WEBHOOK_SECRET: 'valid_wh_secret_1234567890',
      };

      expect(() => validatePaymentEnvironment(env)).toThrow(
        /cannot use test keys \(rzp_test_\*\) in production/
      );
    });

    it('passes when valid production credentials are provided for active providers', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'sk_live_' + 'synthetic_unit_fixture_key_0001',
        STRIPE_WEBHOOK_SECRET: 'whsec_' + 'synthetic_unit_webhook_value_0001',
      };

      const result = validatePaymentEnvironment(env);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.activeProviders).toEqual(['STRIPE']);
    });

    it('does NOT require Stripe credentials when Stripe is not an active provider', () => {
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'RAZORPAY',
        // No STRIPE keys provided at all!
        RAZORPAY_KEY_ID: 'rzp_live_real_merchant_key_id_123',
        RAZORPAY_KEY_SECRET: 'real_production_razorpay_key_secret_456',
        RAZORPAY_WEBHOOK_SECRET: 'real_production_razorpay_webhook_secret_789',
      };

      const result = validatePaymentEnvironment(env);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.activeProviders).toEqual(['RAZORPAY']);
    });
  });

  describe('validatePaymentEnvironment() in Development & Test (Sandbox Mode)', () => {
    it('permits sandbox test keys in development environment', () => {
      const env = {
        NODE_ENV: 'development',
        PAYMENT_MODE: 'sandbox',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'sk_test_51SampleTestKeyForDev',
        STRIPE_WEBHOOK_SECRET: 'whsec_sample_dev_webhook_secret',
      };

      const result = validatePaymentEnvironment(env);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('warns but does not throw when webhook secret is missing in sandbox mode', () => {
      const env = {
        NODE_ENV: 'development',
        PAYMENT_MODE: 'sandbox',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
      };

      const result = validatePaymentEnvironment(env, { throwOnError: false });
      expect(result.isValid).toBe(true);
      expect(result.warnings.some((w) => w.includes('STRIPE_WEBHOOK_SECRET'))).toBe(true);
    });

    it('permits multiple enabled providers in development', () => {
      const env = {
        NODE_ENV: 'test',
        PAYMENT_MODE: 'sandbox',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE, LEMON_SQUEEZY, RAZORPAY',
      };

      const result = validatePaymentEnvironment(env);
      expect(result.isValid).toBe(true);
      expect(result.activeProviders).toEqual(['STRIPE', 'LEMON_SQUEEZY', 'RAZORPAY']);
    });
  });

  describe('Security Guarantee: Zero Secret Exposure in Errors', () => {
    it('never includes actual credential values in exception messages', () => {
      const sensitiveKey = 'sk_test_super_secret_unmasked_value_99999';
      const env = {
        NODE_ENV: 'production',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: sensitiveKey,
        STRIPE_WEBHOOK_SECRET: 'whsec_mock_stripe_secret_key_12345',
      };

      try {
        validatePaymentEnvironment(env);
        expect.fail('Should have thrown');
      } catch (err: any) {
        expect(err.message).not.toContain(sensitiveKey);
        expect(err.message).not.toContain('super_secret_unmasked_value');
        expect(err.message).toContain('STRIPE_SECRET_KEY');
      }
    });

    it('permits PAYMENT_MODE=sandbox with sk_test_* when NODE_ENV=production for isolated staging', () => {
      const stagingEnv = {
        NODE_ENV: 'production',
        PAYMENT_MODE: 'sandbox',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
        STRIPE_SECRET_KEY: 'sk_test_staging_dummy_key_1234567890',
        STRIPE_WEBHOOK_SECRET: 'whsec_staging_dummy_secret_1234567890',
      };

      const result = validatePaymentEnvironment(stagingEnv);
      expect(result.isValid).toBe(true);
      expect(result.paymentMode).toBe('sandbox');
      expect(result.errors).toHaveLength(0);
    });
  });
});
