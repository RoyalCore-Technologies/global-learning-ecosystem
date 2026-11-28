import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as crypto from 'crypto';
import { StripeProviderAdapter } from './stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './razorpay.adapter.js';
import { PaymentAdapterRegistry } from './payment-adapter.registry.js';
import {
  PaymentProviderAdapter,
  CreateCheckoutSessionParams,
  RequestRefundParams,
} from './payment-provider.adapter.js';

describe('Payment Provider Adapters & Registry (Phase 2)', () => {
  const originalEnv = { ...process.env };

  let stripeAdapter: StripeProviderAdapter;
  let lemonAdapter: LemonSqueezyProviderAdapter;
  let razorpayAdapter: RazorpayProviderAdapter;
  let registry: PaymentAdapterRegistry;

  beforeEach(() => {
    process.env = { ...originalEnv };
    stripeAdapter = new StripeProviderAdapter();
    lemonAdapter = new LemonSqueezyProviderAdapter();
    razorpayAdapter = new RazorpayProviderAdapter();
    registry = new PaymentAdapterRegistry(stripeAdapter, lemonAdapter, razorpayAdapter);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('Contract Compliance (All 7 Required Methods)', () => {
    const adapters: { name: string; getAdapter: () => PaymentProviderAdapter }[] = [
      { name: 'Stripe', getAdapter: () => stripeAdapter },
      { name: 'Lemon Squeezy', getAdapter: () => lemonAdapter },
      { name: 'Razorpay', getAdapter: () => razorpayAdapter },
    ];

    adapters.forEach(({ name, getAdapter }) => {
      describe(`${name} Adapter Contract Implementation`, () => {
        it('implements createCheckoutSession()', async () => {
          const adapter = getAdapter();
          const params: CreateCheckoutSessionParams = {
            userId: 'usr-test-123',
            amountCents: 2900,
            amountMinorUnits: 2900,
            currency: 'USD',
            productName: 'Pro Tier Subscription',
            successUrl: 'https://learnova.app/success',
            cancelUrl: 'https://learnova.app/cancel',
            metadata: { tier: 'PRO_LEARNER' },
          };

          const session = await adapter.createCheckoutSession(params);
          expect(session).toBeDefined();
          expect(session.session_id).toBeTruthy();
          expect(session.checkout_url).toBeTruthy();
          expect(session.provider).toBe(adapter.provider);
          expect(session.amount_cents).toBe(2900);
        });

        it('implements getCheckoutSession()', async () => {
          const adapter = getAdapter();
          const details = await adapter.getCheckoutSession('sess_test_123');
          expect(details).toBeDefined();
          expect(details.sessionId).toBe('sess_test_123');
          expect(details.provider).toBe(adapter.provider);
          expect(details.status).toBe('complete');
          expect(details.paymentStatus).toBe('paid');
          expect(details.amountTotalMinorUnits).toBeGreaterThan(0);
        });

        it('implements verifyPaymentStatus()', async () => {
          const adapter = getAdapter();
          const status = await adapter.verifyPaymentStatus('pay_test_456');
          expect(status).toBeDefined();
          expect(status.sessionId).toBe('pay_test_456');
          expect(status.provider).toBe(adapter.provider);
          expect(status.status).toBe('complete');
        });

        it('implements requestRefund()', async () => {
          const adapter = getAdapter();
          const refundParams: RequestRefundParams = {
            transactionId: 'txn_refund_test_789',
            amountMinorUnits: 1500,
            reason: 'requested_by_customer',
          };

          const refundResult = await adapter.requestRefund(refundParams);
          expect(refundResult).toBeDefined();
          expect(refundResult.refundId).toBeTruthy();
          expect(refundResult.status).toBe('succeeded');
          expect(refundResult.amountMinorUnits).toBe(1500);
        });

        it('implements validateConfiguration()', () => {
          const adapter = getAdapter();
          const health = adapter.validateConfiguration();
          expect(health).toBeDefined();
          expect(typeof health.isConfigured).toBe('boolean');
          expect(['sandbox', 'production', 'unconfigured']).toContain(health.mode);
          expect(Array.isArray(health.supportedCurrencies)).toBe(true);
          expect(Array.isArray(health.issues)).toBe(true);
        });

        it('implements normalizeWebhookEvent() and rejects non-object raw events', () => {
          const adapter = getAdapter();
          expect(() => adapter.normalizeWebhookEvent(null)).toThrow(/Expected non-null object/);
          expect(() => adapter.normalizeWebhookEvent('string-payload')).toThrow(/Expected non-null object/);
        });
      });
    });
  });

  describe('Elimination of Hardcoded Mock Secret Fallbacks (Fail-Closed)', () => {
    it('Stripe rejects webhook verification when STRIPE_WEBHOOK_SECRET is not configured', async () => {
      delete process.env.STRIPE_WEBHOOK_SECRET;

      const result = await stripeAdapter.verifyWebhook({
        rawBody: '{"id":"evt_test"}',
        headers: { 'stripe-signature': 't=12345,v1=fake_signature' },
      });

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('signing secret is not configured');
    });

    it('Lemon Squeezy rejects webhook verification when LEMON_SQUEEZY_WEBHOOK_SECRET is not configured', async () => {
      delete process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;

      const result = await lemonAdapter.verifyWebhook({
        rawBody: '{"meta":{"event_name":"order_created"}}',
        headers: { 'x-signature': 'fake_signature' },
      });

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('webhook secret is not configured');
    });

    it('Razorpay rejects webhook verification when RAZORPAY_WEBHOOK_SECRET is not configured', async () => {
      delete process.env.RAZORPAY_WEBHOOK_SECRET;

      const result = await razorpayAdapter.verifyWebhook({
        rawBody: '{"event":"payment.captured"}',
        headers: { 'x-razorpay-signature': 'fake_signature' },
      });

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('webhook secret is not configured');
    });
  });

  describe('PaymentAdapterRegistry Dynamic Configuration & Isolation', () => {
    it('registers all default adapters on construction', () => {
      const all = registry.getAllAdapters();
      expect(all.length).toBe(3);
      expect(all.map((a) => a.provider)).toEqual(
        expect.arrayContaining(['STRIPE', 'LEMON_SQUEEZY', 'RAZORPAY'])
      );
    });

    it('returns all registered providers when ACTIVE_PAYMENT_PROVIDERS is unset in dev/test', () => {
      delete process.env.ACTIVE_PAYMENT_PROVIDERS;
      delete process.env.NODE_ENV;

      const active = registry.getActiveProviders();
      expect(active).toEqual(
        expect.arrayContaining(['STRIPE', 'LEMON_SQUEEZY', 'RAZORPAY'])
      );
    });

    it('defaults strictly to [STRIPE] in production when ACTIVE_PAYMENT_PROVIDERS is unset', () => {
      delete process.env.ACTIVE_PAYMENT_PROVIDERS;
      process.env.NODE_ENV = 'production';

      const active = registry.getActiveProviders();
      expect(active).toEqual(['STRIPE']);
    });

    it('filters active providers according to explicit ACTIVE_PAYMENT_PROVIDERS configuration', () => {
      process.env.ACTIVE_PAYMENT_PROVIDERS = 'RAZORPAY, LEMON_SQUEEZY';

      expect(registry.isProviderActive('RAZORPAY')).toBe(true);
      expect(registry.isProviderActive('LEMON_SQUEEZY')).toBe(true);
      expect(registry.isProviderActive('STRIPE')).toBe(false);

      const active = registry.getActiveProviders();
      expect(active).toEqual(['RAZORPAY', 'LEMON_SQUEEZY']);
    });

    it('prevents accidental provider activation: getAdapter returns undefined for inactive providers', () => {
      // Explicitly activate ONLY Razorpay
      process.env.ACTIVE_PAYMENT_PROVIDERS = 'RAZORPAY';

      // Razorpay must be returned
      const rzp = registry.getAdapter('RAZORPAY');
      expect(rzp).toBeDefined();
      expect(rzp?.provider).toBe('RAZORPAY');

      // Stripe must FAIL CLOSED and return undefined (prevent accidental invocation!)
      const stripe = registry.getAdapter('STRIPE');
      expect(stripe).toBeUndefined();

      // Lemon Squeezy must also FAIL CLOSED and return undefined
      const ls = registry.getAdapter('LEMON_SQUEEZY');
      expect(ls).toBeUndefined();
    });

    it('allows inactive adapter retrieval when allowInactive: true is explicitly requested', () => {
      process.env.ACTIVE_PAYMENT_PROVIDERS = 'RAZORPAY';

      const stripe = registry.getAdapter('STRIPE', { allowInactive: true });
      expect(stripe).toBeDefined();
      expect(stripe?.provider).toBe('STRIPE');
    });

    it('executes validateAllConfigurations() across all registered adapters', () => {
      const healthMap = registry.validateAllConfigurations();
      expect(healthMap.STRIPE).toBeDefined();
      expect(healthMap.LEMON_SQUEEZY).toBeDefined();
      expect(healthMap.RAZORPAY).toBeDefined();
    });
  });

  describe('Cryptographic Signature Verification with Explicit Secrets', () => {
    it('verifies Stripe webhook correctly when secret is explicitly set', async () => {
      const secret = 'whsec_test_secret_for_adapter_spec_12345';
      process.env.STRIPE_WEBHOOK_SECRET = secret;

      const rawBody = JSON.stringify({ id: 'evt_stripe_spec_001', type: 'payment_intent.succeeded' });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${rawBody}`, 'utf8')
        .digest('hex');

      const result = await stripeAdapter.verifyWebhook({
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(result.isValid).toBe(true);
      expect(result.providerEventId).toBe('evt_stripe_spec_001');
      expect(result.eventType).toBe('payment_intent.succeeded');
    });

    it('verifies Razorpay webhook correctly when secret is explicitly set', async () => {
      const secret = 'rzp_test_secret_for_adapter_spec_67890';
      process.env.RAZORPAY_WEBHOOK_SECRET = secret;

      const rawBody = JSON.stringify({
        event: 'payment.captured',
        created_at: Math.floor(Date.now() / 1000),
        payload: { payment: { entity: { id: 'pay_rzp_spec_001' } } },
      });
      const signature = crypto
        .createHmac('sha256', secret)
        .update(rawBody, 'utf8')
        .digest('hex');

      const result = await razorpayAdapter.verifyWebhook({
        rawBody,
        headers: {
          'x-razorpay-signature': signature,
        },
      });

      expect(result.isValid).toBe(true);
      expect(result.eventType).toBe('payment.captured');
      expect(result.providerEventId).toContain('pay_rzp_spec_001');
    });
  });
});
