import { describe, it, expect, beforeEach } from 'vitest';
import * as crypto from 'crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MonetizationService } from './monetization.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { StripeProviderAdapter } from './adapters/stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './adapters/lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './adapters/razorpay.adapter.js';
import { DatabaseService } from '../database/database.service.js';
import { TIER_PRICING_CENTS, PLATFORM_REVENUE_SPLIT } from '@platform/types';

describe('Learnova M6.5 — Monetization End-to-End Simulation & QA Suite', () => {
  let service: MonetizationService;
  let stripeAdapter: StripeProviderAdapter;
  let lemonSqueezyAdapter: LemonSqueezyProviderAdapter;
  let razorpayAdapter: RazorpayProviderAdapter;
  let adapterRegistry: PaymentAdapterRegistry;
  let mockDbStore: Record<string, any[]>;
  let mockDb: any;
  let databaseService: DatabaseService;

  const mockStripeSecret = 'whsec_test_stripe_simulation_secret_99999';
  const mockLemonSecret = 'lemonsqueezy_test_simulation_secret_88888';
  const mockRazorpaySecret = 'rzp_test_simulation_secret_77777';

  // Helper generators for provider webhook signatures
  function generateStripeSignature(rawBody: string, secret: string, timestamp?: number): string {
    const t = timestamp !== undefined ? timestamp : Math.floor(Date.now() / 1000);
    const signaturePayload = `${t}.${rawBody}`;
    const hmac = crypto.createHmac('sha256', secret).update(signaturePayload).digest('hex');
    return `t=${t},v1=${hmac}`;
  }

  function generateLemonSqueezySignature(rawBody: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  }

  function generateRazorpaySignature(rawBody: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  }

  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = mockStripeSecret;
    process.env.LEMON_SQUEEZY_WEBHOOK_SECRET = mockLemonSecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = mockRazorpaySecret;

    stripeAdapter = new StripeProviderAdapter();
    lemonSqueezyAdapter = new LemonSqueezyProviderAdapter();
    razorpayAdapter = new RazorpayProviderAdapter();
    adapterRegistry = new PaymentAdapterRegistry(
      stripeAdapter,
      lemonSqueezyAdapter,
      razorpayAdapter
    );

    mockDbStore = {
      payment_webhook_events: [],
      subscriptions: [],
      user_entitlements: [],
      payment_transactions: [],
      creator_payout_records: [],
      system_audit_logs: [],
      courses: [],
    };

    mockDb = {
      from: (table: string) => {
        let currentData = mockDbStore[table] || (mockDbStore[table] = []);
        let queryFilters: Record<string, any> = {};

        const chain: any = {
          then: (resolve: any) => {
            const filtered = currentData.filter((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            return resolve({ data: filtered, error: null });
          },
          select: () => chain,
          order: () => {
            const resultPromise: any = Promise.resolve({
              data: [...currentData],
              error: null,
            });
            resultPromise.eq = chain.eq;
            return resultPromise;
          },
          eq: (col: string, val: any) => {
            queryFilters[col] = val;
            return chain;
          },
          maybeSingle: async () => {
            const match = currentData.find((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            return { data: match || null, error: null };
          },
          single: async () => {
            const match = currentData.find((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            return { data: match || null, error: null };
          },
          insert: (recordOrArray: any) => {
            const records = Array.isArray(recordOrArray) ? recordOrArray : [recordOrArray];
            const inserted = records.map((r) => ({
              id: r.id || `mock-${Date.now()}-${Math.random().toString(36).substring(7)}`,
              ...r,
            }));
            currentData.push(...inserted);

            const resultPromise: any = Promise.resolve({
              data: inserted.length === 1 ? inserted[0] : inserted,
              error: null,
            });
            resultPromise.select = () => ({
              single: async () => ({ data: inserted[0], error: null }),
            });
            return resultPromise;
          },
          upsert: (record: any, options?: { onConflict?: string }) => {
            const conflictKey = options?.onConflict || 'id';
            const existingIdx = currentData.findIndex(
              (item) => item[conflictKey] === record[conflictKey]
            );

            let recordResult: any;
            if (existingIdx >= 0) {
              currentData[existingIdx] = { ...currentData[existingIdx], ...record };
              recordResult = currentData[existingIdx];
            } else {
              recordResult = {
                id: record.id || `mock-${Date.now()}-${Math.random().toString(36).substring(7)}`,
                ...record,
              };
              currentData.push(recordResult);
            }

            const resultPromise: any = Promise.resolve({
              data: recordResult,
              error: null,
            });
            resultPromise.select = () => ({
              single: async () => ({ data: recordResult, error: null }),
            });
            return resultPromise;
          },
          update: (updates: any) => {
            const matched = currentData.filter((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            matched.forEach((item) => Object.assign(item, updates));

            const resultPromise: any = Promise.resolve({
              data: matched,
              error: null,
            });
            resultPromise.eq = chain.eq;
            resultPromise.select = () => ({
              maybeSingle: async () => ({ data: matched[0] || null, error: null }),
              single: async () => ({ data: matched[0] || null, error: null }),
            });
            return resultPromise;
          },
        };

        return chain;
      },
    };

    databaseService = {
      getAdminClient: () => mockDb,
    } as any;

    service = new MonetizationService(databaseService, adapterRegistry);
  });

  // =========================================================================
  // Scope 1: Checkout Session Creation & Provider Mock Flows
  // =========================================================================
  describe('1. Checkout Session Creation & Provider Mock Flows', () => {
    it('creates a validated mock checkout session for Stripe with correct minor currency units', async () => {
      const res = await service.createCheckoutSession('user-checkout-stripe', {
        provider: 'STRIPE',
        tier: 'PRO_LEARNER',
        success_url: 'https://learnova.edu/checkout/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: 'https://learnova.edu/checkout/cancel',
      });

      expect(res.session_id).toMatch(/^cs_stripe_/);
      expect(res.checkout_url).toContain(res.session_id);
      expect(res.provider).toBe('STRIPE');
      expect(res.amount_cents).toBe(TIER_PRICING_CENTS.PRO_LEARNER); // 2900
      expect(res.currency).toBe('USD');
    });

    it('creates a validated mock checkout session for Lemon Squeezy ($79 CREATOR_PRO)', async () => {
      const res = await service.createCheckoutSession('user-checkout-ls', {
        provider: 'LEMON_SQUEEZY',
        tier: 'CREATOR_PRO',
        success_url: '/checkout/success',
        cancel_url: '/checkout/cancel',
      });

      expect(res.session_id).toMatch(/^ls_chk_/);
      expect(res.checkout_url).toContain(res.session_id);
      expect(res.provider).toBe('LEMON_SQUEEZY');
      expect(res.amount_cents).toBe(TIER_PRICING_CENTS.CREATOR_PRO); // 7900
    });

    it('creates a validated mock checkout session for Razorpay ($299 ENTERPRISE)', async () => {
      const res = await service.createCheckoutSession('user-checkout-rzp', {
        provider: 'RAZORPAY',
        tier: 'ENTERPRISE',
        success_url: '/checkout/success',
        cancel_url: '/checkout/cancel',
      });

      expect(res.session_id).toMatch(/^order_rzp_/);
      expect(res.provider).toBe('RAZORPAY');
      expect(res.amount_cents).toBe(TIER_PRICING_CENTS.ENTERPRISE); // 29900
    });

    it('rejects open-redirect attempts in checkout session success_url', async () => {
      await expect(
        service.createCheckoutSession('user-attacker', {
          provider: 'STRIPE',
          tier: 'PRO_LEARNER',
          success_url: 'https://evil-phishing-site.com/steal-session',
          cancel_url: 'https://learnova.edu/checkout/cancel',
        })
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // Scope 2: Multi-Provider Webhook Signature Validation
  // =========================================================================
  describe('2. Multi-Provider Webhook Signature Validation', () => {
    it('verifies valid Stripe v1 cryptographic signature', async () => {
      const payload = {
        id: 'evt_stripe_valid_sig',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: 'sub_stripe_sig_1',
            customer: 'cus_1',
            metadata: { user_id: 'usr-stripe-sig', tier: 'PRO_LEARNER' },
            status: 'active',
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      const result = await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      expect(result.status).toBe('SUCCESS');
      expect(result.eventId).toBe('evt_stripe_valid_sig');
    });

    it('rejects tampered body with Stripe signature mismatch', async () => {
      const rawBody = JSON.stringify({ id: 'evt_stripe_tampered' });
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await expect(
        service.handleWebhook('STRIPE', {
          rawBody: rawBody + 'tamper',
          headers: { 'stripe-signature': signature },
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('verifies valid Lemon Squeezy HMAC SHA256 signature', async () => {
      const payload = {
        meta: {
          event_name: 'subscription_created',
          webhook_id: 'wh_ls_12345',
          custom_data: { user_id: 'usr-ls-sig', tier: 'CREATOR_PRO' },
        },
        data: {
          id: 'ls_sub_sig_1',
          attributes: {
            customer_id: 12345,
            status: 'active',
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateLemonSqueezySignature(rawBody, mockLemonSecret);

      const result = await service.handleWebhook('LEMON_SQUEEZY', {
        rawBody,
        headers: {
          'x-signature': signature,
          'x-event-name': 'subscription_created',
        },
      });

      expect(result.status).toBe('SUCCESS');
      expect(result.eventId).toBe('ls_ls_sub_sig_1_wh_ls_12345');
    });

    it('verifies valid Razorpay HMAC SHA256 signature', async () => {
      const payload = {
        event: 'subscription.authenticated',
        created_at: 1700000000,
        payload: {
          subscription: {
            entity: {
              id: 'sub_rzp_sig_1',
              customer_id: 'cust_rzp_1',
              status: 'active',
              notes: { user_id: 'usr-rzp-sig', tier: 'ENTERPRISE' },
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateRazorpaySignature(rawBody, mockRazorpaySecret);

      const result = await service.handleWebhook('RAZORPAY', {
        rawBody,
        headers: { 'x-razorpay-signature': signature },
      });

      expect(result.status).toBe('SUCCESS');
      expect(result.eventId).toBe('rzp_evt_1700000000_sub_rzp_sig_1');
    });
  });

  // =========================================================================
  // Scope 3 & 4: Webhook Idempotency, Retries & Delayed Delivery
  // =========================================================================
  describe('3 & 4. Webhook Idempotency, Duplicate Delivery & Retries', () => {
    it('returns DUPLICATE on identical duplicate delivery without re-executing logic', async () => {
      const payload = {
        id: 'evt_stripe_idempotency_test',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: 'sub_idempotent_1',
            customer: 'cus_1',
            metadata: { user_id: 'usr-idempotency', tier: 'PRO_LEARNER' },
            status: 'active',
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      // First delivery
      const first = await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });
      expect(first.status).toBe('SUCCESS');

      // Second delivery (e.g. provider retry)
      const second = await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });
      expect(second.status).toBe('DUPLICATE');
      expect(second.eventId).toBe('evt_stripe_idempotency_test');

      // Verify subscriptions count is exactly 1
      expect(mockDbStore.subscriptions.length).toBe(1);
    });

    it('rejects Stripe signature older than 300s replay tolerance window', async () => {
      const expiredTimestamp = Math.floor(Date.now() / 1000) - 400; // 400 seconds ago (>300s)
      const payload = { id: 'evt_stripe_expired', type: 'customer.subscription.created' };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret, expiredTimestamp);

      await expect(
        service.handleWebhook('STRIPE', {
          rawBody,
          headers: { 'stripe-signature': signature },
        })
      ).rejects.toThrow(/tolerance window/i);
    });

    it('accepts legitimate delayed retries when delivery header is current', async () => {
      // For Razorpay: event created long ago, but delivered now with current x-razorpay-event-time
      const payload = {
        event: 'subscription.charged',
        payload: {
          subscription: {
            entity: {
              id: 'sub_rzp_delayed_retry',
              customer_id: 'cust_rzp_1',
              status: 'active',
              notes: { user_id: 'usr-delayed-user', tier: 'PRO_LEARNER' },
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateRazorpaySignature(rawBody, mockRazorpaySecret);
      const currentDeliveryTime = Math.floor(Date.now() / 1000);

      const result = await service.handleWebhook('RAZORPAY', {
        rawBody,
        headers: {
          'x-razorpay-signature': signature,
          'x-razorpay-event-time': String(currentDeliveryTime),
        },
      });

      expect(result.status).toBe('SUCCESS');
    });
  });

  // =========================================================================
  // Scope 5, 7: Subscription Full Lifecycle & Entitlements
  // =========================================================================
  describe('5 & 7. Subscription Lifecycle, Renewal & Grace Period Handling', () => {
    const userId = 'usr-lifecycle-learner';
    const subId = 'sub_stripe_lifecycle_100';

    it('activates PRO_LEARNER entitlement on subscription.created', async () => {
      const payload = {
        id: 'evt_stripe_sub_create',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: subId,
            customer: 'cus_lifecycle_1',
            metadata: { user_id: userId, tier: 'PRO_LEARNER' },
            status: 'active',
            current_period_start: Math.floor(Date.now() / 1000),
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const entitlement = await service.getUserEntitlement(userId);
      expect(entitlement.tier).toBe('PRO_LEARNER');
      expect(entitlement.status).toBe('ACTIVE');
      expect(entitlement.features.length).toBeGreaterThan(0);
    });

    it('upgrades entitlement on subscription.updated (PRO_LEARNER -> CREATOR_PRO)', async () => {
      const payload = {
        id: 'evt_stripe_sub_upgrade',
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: subId,
            customer: 'cus_lifecycle_1',
            metadata: { user_id: userId, tier: 'CREATOR_PRO' },
            status: 'active',
            current_period_start: Math.floor(Date.now() / 1000),
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const entitlement = await service.getUserEntitlement(userId);
      expect(entitlement.tier).toBe('CREATOR_PRO');
      expect(entitlement.status).toBe('ACTIVE');
    });

    it('preserves active entitlement when subscription canceled with cancel_at_period_end = true (grace period)', async () => {
      const futureEnd = Math.floor(Date.now() / 1000) + 15 * 86400; // 15 days remaining
      const payload = {
        id: 'evt_stripe_sub_cancel_grace',
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: subId,
            customer: 'cus_lifecycle_1',
            metadata: { user_id: userId, tier: 'CREATOR_PRO' },
            status: 'active',
            cancel_at_period_end: true,
            current_period_end: futureEnd,
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const entitlement = await service.getUserEntitlement(userId);
      // Entitlement MUST remain ACTIVE during the paid grace period
      expect(entitlement.tier).toBe('CREATOR_PRO');
      expect(entitlement.status).toBe('ACTIVE');
    });

    it('revokes entitlement to FREE when subscription is permanently deleted/expired', async () => {
      const payload = {
        id: 'evt_stripe_sub_deleted',
        type: 'customer.subscription.deleted',
        data: {
          object: {
            id: subId,
            customer: 'cus_lifecycle_1',
            metadata: { user_id: userId, tier: 'CREATOR_PRO' },
            status: 'canceled',
            cancel_at_period_end: false,
            current_period_end: Math.floor(Date.now() / 1000) - 100, // already passed
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const entitlement = await service.getUserEntitlement(userId);
      expect(entitlement.tier).toBe('FREE');
      expect(entitlement.status).toBe('REVOKED');
    });

    it('defends against stale/out-of-order events: an older subscription event cannot overwrite newer state', async () => {
      const orderUserId = 'usr-ordering-test';
      const orderSubId = 'sub_stripe_order_999';

      // 1. Authoritative newer event occurs: Upgrade to ENTERPRISE at t=2000
      const newerTimestamp = Math.floor(Date.now() / 1000);
      const upgradePayload = {
        id: 'evt_stripe_upgrade_enterprise',
        created: newerTimestamp,
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: orderSubId,
            customer: 'cus_order_1',
            metadata: { user_id: orderUserId, tier: 'ENTERPRISE' },
            status: 'active',
            current_period_start: newerTimestamp,
            current_period_end: newerTimestamp + 30 * 86400,
          },
        },
      };
      const rawUpgrade = JSON.stringify(upgradePayload);
      const sigUpgrade = generateStripeSignature(rawUpgrade, mockStripeSecret, newerTimestamp);

      await service.handleWebhook('STRIPE', {
        rawBody: rawUpgrade,
        headers: { 'stripe-signature': sigUpgrade },
      });

      let entitlement = await service.getUserEntitlement(orderUserId);
      expect(entitlement.tier).toBe('ENTERPRISE');
      expect(entitlement.status).toBe('ACTIVE');

      // 2. Delayed older event arrives: An older PRO_LEARNER event created at t=1000 (before upgrade)
      const olderTimestamp = newerTimestamp - 100;
      const delayedOlderPayload = {
        id: 'evt_stripe_older_pro',
        created: olderTimestamp,
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: orderSubId,
            customer: 'cus_order_1',
            metadata: { user_id: orderUserId, tier: 'PRO_LEARNER' },
            status: 'active',
            current_period_start: olderTimestamp,
            current_period_end: olderTimestamp + 30 * 86400,
          },
        },
      };
      const rawOlder = JSON.stringify(delayedOlderPayload);
      // Signature is valid at older timestamp
      const sigOlder = generateStripeSignature(rawOlder, mockStripeSecret, olderTimestamp);

      await service.handleWebhook('STRIPE', {
        rawBody: rawOlder,
        headers: { 'stripe-signature': sigOlder },
      });

      // Assert that authoritative state was NOT overwritten by the stale event!
      entitlement = await service.getUserEntitlement(orderUserId);
      expect(entitlement.tier).toBe('ENTERPRISE');
      expect(entitlement.status).toBe('ACTIVE');

      // 3. Stale cancellation cannot cancel an active re-subscribed/renewed subscription
      const staleCancelTimestamp = newerTimestamp - 50;
      const delayedCancelPayload = {
        id: 'evt_stripe_stale_cancel',
        created: staleCancelTimestamp,
        type: 'customer.subscription.deleted',
        data: {
          object: {
            id: orderSubId,
            customer: 'cus_order_1',
            metadata: { user_id: orderUserId, tier: 'ENTERPRISE' },
            status: 'canceled',
            current_period_end: staleCancelTimestamp,
          },
        },
      };
      const rawStaleCancel = JSON.stringify(delayedCancelPayload);
      const sigStaleCancel = generateStripeSignature(rawStaleCancel, mockStripeSecret, staleCancelTimestamp);

      await service.handleWebhook('STRIPE', {
        rawBody: rawStaleCancel,
        headers: { 'stripe-signature': sigStaleCancel },
      });

      // Still remains ENTERPRISE ACTIVE
      entitlement = await service.getUserEntitlement(orderUserId);
      expect(entitlement.tier).toBe('ENTERPRISE');
      expect(entitlement.status).toBe('ACTIVE');
    });
  });

  // =========================================================================
  // Scope 6: Full vs Partial Refund Entitlement Handling
  // =========================================================================
  describe('6. Full and Partial Refund Handling', () => {
    const refundUser = 'usr-refund-qa-learner';
    const refundSubId = 'sub_refund_test_200';

    beforeEach(async () => {
      // Seed user with active subscription entitlement
      await service.synchronizeUserEntitlement(
        refundUser,
        'PRO_LEARNER',
        'ACTIVE',
        refundSubId
      );
    });

    it('partial refund preserves user entitlement (does not revoke)', async () => {
      const payload = {
        id: 'evt_stripe_partial_refund',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_partial_1',
            amount: 2900,
            amount_refunded: 1000, // $10 partial refund
            currency: 'usd',
            metadata: {
              user_id: refundUser,
              subscription_id: refundSubId,
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const entitlement = await service.getUserEntitlement(refundUser);
      expect(entitlement.tier).toBe('PRO_LEARNER');
      expect(entitlement.status).toBe('ACTIVE');

      // Verify transaction recorded as REFUNDED
      const refundTx = mockDbStore.payment_transactions.find(
        (t) => t.user_id === refundUser && t.status === 'REFUNDED'
      );
      expect(refundTx).toBeDefined();
      expect(refundTx.metadata.is_partial_refund).toBe(true);
      expect(refundTx.amount_cents).toBe(1000);
    });

    it('full refund revokes active entitlement immediately', async () => {
      const payload = {
        id: 'evt_stripe_full_refund',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_full_1',
            amount: 2900,
            amount_refunded: 2900, // $29 full refund
            currency: 'usd',
            metadata: {
              user_id: refundUser,
              subscription_id: refundSubId,
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const entitlement = await service.getUserEntitlement(refundUser);
      expect(entitlement.tier).toBe('FREE');
      expect(entitlement.status).toBe('REVOKED');

      const refundTx = mockDbStore.payment_transactions.find(
        (t) => t.user_id === refundUser && t.status === 'REFUNDED' && !t.metadata.is_partial_refund
      );
      expect(refundTx).toBeDefined();
      expect(refundTx.amount_cents).toBe(2900);
    });
  });

  // =========================================================================
  // Scope 8: Course Purchase & Server-Authoritative Entitlement Gating
  // =========================================================================
  describe('8. Course Purchase Access & Enrollment Authorization', () => {
    const studentId = 'usr-student-purchaser';
    const premiumCourseId = 'course-ai-mastery-400';

    beforeEach(() => {
      // Seed course
      mockDbStore.courses.push({
        id: premiumCourseId,
        title: 'Mastering Agentic AI',
        price_cents: 4900,
        tier: 'PREMIUM',
        instructor_id: 'creator-ai-lead',
        is_published: true,
      });
    });

    it('denies access prior to payment for non-enterprise users', async () => {
      const hasAccess = await service.verifyCourseAccessEntitlement(studentId, premiumCourseId);
      expect(hasAccess).toBe(false);
    });

    it('grants access when course payment transaction succeeds', async () => {
      // Simulate successful checkout payment webhook
      mockDbStore.payment_transactions.push({
        id: 'tx_course_purchase_1',
        user_id: studentId,
        provider: 'STRIPE',
        provider_transaction_id: 'pi_course_sim_123',
        amount_cents: 4900,
        currency: 'USD',
        status: 'SUCCEEDED',
        metadata: {
          course_id: premiumCourseId,
          creator_id: 'creator-ai-lead',
        },
      });

      const hasAccess = await service.verifyCourseAccessEntitlement(studentId, premiumCourseId);
      expect(hasAccess).toBe(true);
    });

    it('grants access unconditionally to ENTERPRISE subscription users', async () => {
      const enterpriseUserId = 'usr-enterprise-scholar';
      await service.synchronizeUserEntitlement(
        enterpriseUserId,
        'ENTERPRISE',
        'ACTIVE'
      );

      const hasAccess = await service.verifyCourseAccessEntitlement(
        enterpriseUserId,
        premiumCourseId
      );
      expect(hasAccess).toBe(true);
    });

    it('does NOT grant access for a different course', async () => {
      const otherCourseId = 'course-different-999';
      mockDbStore.courses.push({
        id: otherCourseId,
        title: 'Unrelated Course',
        price_cents: 9900,
        tier: 'PREMIUM',
        instructor_id: 'creator-other',
        is_published: true,
      });

      // User has only purchased premiumCourseId
      const hasAccess = await service.verifyCourseAccessEntitlement(studentId, otherCourseId);
      expect(hasAccess).toBe(false);
    });
  });

  // =========================================================================
  // Scope 9: Creator Earnings & Payout Ledger Calculations (85/15 Split)
  // =========================================================================
  describe('9. Creator Earnings Calculations & Payout Ledger Consistency', () => {
    const creatorId = 'creator-master-123';

    it('accurately computes 85% creator split, platform fees, payouts and available balance', async () => {
      // 1. Two successful sales ($100 each = 10000 cents * 2 = 20000 cents)
      mockDbStore.payment_transactions.push(
        {
          id: 'tx_c1',
          user_id: 'buyer-1',
          provider: 'STRIPE',
          amount_cents: 10000,
          currency: 'USD',
          status: 'SUCCEEDED',
          metadata: { creator_id: creatorId, course_id: 'c1' },
          created_at: new Date(Date.now() - 3600000).toISOString(),
        },
        {
          id: 'tx_c2',
          user_id: 'buyer-2',
          provider: 'LEMON_SQUEEZY',
          amount_cents: 10000,
          currency: 'USD',
          status: 'SUCCEEDED',
          metadata: { creator_id: creatorId, course_id: 'c1' },
          created_at: new Date(Date.now() - 1800000).toISOString(),
        }
      );

      // 2. One partial refund ($20 = 2000 cents)
      mockDbStore.payment_transactions.push({
        id: 'tx_refund_1',
        user_id: 'buyer-1',
        provider: 'STRIPE',
        amount_cents: 2000,
        currency: 'USD',
        status: 'REFUNDED',
        metadata: { creator_id: creatorId, course_id: 'c1' },
        created_at: new Date().toISOString(),
      });

      // Total Gross: 20000 - 2000 = 18000 cents ($180.00)
      // Platform Fee (15%): round(18000 * 0.15) = 2700 cents ($27.00)
      // Creator Net (85%): 18000 - 2700 = 15300 cents ($153.00)

      // 3. One historical paid payout ($50 = 5000 cents) and one pending payout ($30 = 3000 cents)
      mockDbStore.creator_payout_records.push(
        {
          id: 'payout-1',
          creator_id: creatorId,
          amount_cents: 5000,
          currency: 'USD',
          status: 'PAID',
          created_at: new Date(Date.now() - 86400000).toISOString(),
        },
        {
          id: 'payout-2',
          creator_id: creatorId,
          amount_cents: 3000,
          currency: 'USD',
          status: 'PENDING',
          created_at: new Date().toISOString(),
        }
      );

      // Available Balance: 15300 - 5000 (PAID) - 3000 (PENDING) = 7300 cents ($73.00)

      const summary = await service.getCreatorEarningsSummary(creatorId);

      expect(summary.total_gross_cents).toBe(18000);
      expect(summary.total_platform_fee_cents).toBe(2700);
      expect(summary.total_net_cents).toBe(15300);
      expect(summary.lifetime_paid_cents).toBe(5000);
      expect(summary.pending_payout_cents).toBe(3000);
      expect(summary.available_balance_cents).toBe(7300);
      expect(summary.payout_records.length).toBe(2);
    });

    it('returns zero earnings cleanly for a creator with no transactions', async () => {
      const summary = await service.getCreatorEarningsSummary('creator-newbie');
      expect(summary.total_gross_cents).toBe(0);
      expect(summary.total_net_cents).toBe(0);
      expect(summary.available_balance_cents).toBe(0);
      expect(summary.payout_records).toEqual([]);
    });

    it('prevents double-counting duplicate refund events in creator earnings accounting', async () => {
      const creatorTarget = 'creator-refund-idempotent';
      const buyerId = 'usr-buyer-refund-idem';

      // Initial sale: $100 (10000 cents)
      mockDbStore.payment_transactions.push({
        id: 'tx_sale_base',
        user_id: buyerId,
        provider: 'STRIPE',
        provider_transaction_id: 'pi_sale_base_100',
        amount_cents: 10000,
        currency: 'USD',
        status: 'SUCCEEDED',
        metadata: { creator_id: creatorTarget, course_id: 'c-course-refund' },
        created_at: new Date(Date.now() - 3600000).toISOString(),
      });

      // Partial refund: $30 (3000 cents)
      const refundEventPayload = {
        id: 'evt_stripe_refund_dedup_1',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_refund_target',
            amount: 10000,
            amount_refunded: 3000,
            currency: 'usd',
            refunds: {
              data: [{ id: 're_stripe_part_1' }],
            },
            metadata: {
              user_id: buyerId,
              creator_id: creatorTarget,
              course_id: 'c-course-refund',
            },
          },
        },
      };

      const rawRefund = JSON.stringify(refundEventPayload);
      const sigRefund = generateStripeSignature(rawRefund, mockStripeSecret);

      // Deliver refund webhook 1st time
      await service.handleWebhook('STRIPE', {
        rawBody: rawRefund,
        headers: { 'stripe-signature': sigRefund },
      });

      // Deliver duplicate refund webhook (retry from provider)
      await service.handleWebhook('STRIPE', {
        rawBody: rawRefund,
        headers: { 'stripe-signature': sigRefund },
      });

      // Assert only 1 refund record in ledger
      const refundTxs = mockDbStore.payment_transactions.filter(
        (t) => t.status === 'REFUNDED' && t.metadata?.creator_id === creatorTarget
      );
      expect(refundTxs.length).toBe(1);
      expect(refundTxs[0].provider_transaction_id).toBe('re_stripe_part_1');

      // Verify arithmetic:
      // Gross: 10000 - 3000 = 7000 cents
      // Platform fee (15%): round(7000 * 0.15) = 1050 cents
      // Net (85%): 7000 - 1050 = 5950 cents
      // Available balance = 5950 cents
      const summary = await service.getCreatorEarningsSummary(creatorTarget);
      expect(summary.total_gross_cents).toBe(7000);
      expect(summary.total_platform_fee_cents).toBe(1050);
      expect(summary.total_net_cents).toBe(5950);
      expect(summary.available_balance_cents).toBe(5950);
    });

    it('supports multiple distinct legitimate partial refunds against a single payment while deduplicating retries', async () => {
      const multiRefundCreator = 'creator-multi-refund';
      const multiBuyer = 'usr-buyer-multi-refund';

      // Initial sale: $200 (20000 cents)
      mockDbStore.payment_transactions.push({
        id: 'tx_sale_200',
        user_id: multiBuyer,
        provider: 'STRIPE',
        provider_transaction_id: 'pi_sale_multi_200',
        amount_cents: 20000,
        currency: 'USD',
        status: 'SUCCEEDED',
        metadata: { creator_id: multiRefundCreator, course_id: 'c-ai-adv' },
        created_at: new Date(Date.now() - 7200000).toISOString(),
      });

      // 1st partial refund: $40 (4000 cents) with distinct refund ID 're_part_1'
      const refund1Payload = {
        id: 'evt_stripe_refund_batch_1',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_multi_sale',
            amount: 20000,
            amount_refunded: 4000,
            currency: 'usd',
            refunds: {
              data: [{ id: 're_part_1' }],
            },
            metadata: {
              user_id: multiBuyer,
              creator_id: multiRefundCreator,
              course_id: 'c-ai-adv',
            },
          },
        },
      };
      const raw1 = JSON.stringify(refund1Payload);
      const sig1 = generateStripeSignature(raw1, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody: raw1,
        headers: { 'stripe-signature': sig1 },
      });

      // Retry of 1st partial refund (must be deduplicated)
      await service.handleWebhook('STRIPE', {
        rawBody: raw1,
        headers: { 'stripe-signature': sig1 },
      });

      // 2nd distinct partial refund: $60 (6000 cents) with distinct refund ID 're_part_2'
      const refund2Payload = {
        id: 'evt_stripe_refund_batch_2',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_multi_sale',
            amount: 20000,
            amount_refunded: 6000,
            currency: 'usd',
            refunds: {
              data: [{ id: 're_part_2' }],
            },
            metadata: {
              user_id: multiBuyer,
              creator_id: multiRefundCreator,
              course_id: 'c-ai-adv',
            },
          },
        },
      };
      const raw2 = JSON.stringify(refund2Payload);
      const sig2 = generateStripeSignature(raw2, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody: raw2,
        headers: { 'stripe-signature': sig2 },
      });

      // Verify that exactly 2 distinct refund records exist in the ledger
      const refundLedgerEntries = mockDbStore.payment_transactions.filter(
        (t) => t.status === 'REFUNDED' && t.metadata?.creator_id === multiRefundCreator
      );
      expect(refundLedgerEntries.length).toBe(2);
      expect(refundLedgerEntries.map((e) => e.provider_transaction_id)).toEqual([
        're_part_1',
        're_part_2',
      ]);

      // Verify cumulative arithmetic:
      // Gross: 20000 - 4000 - 6000 = 10000 cents ($100.00)
      // Platform Fee (15%): round(10000 * 0.15) = 1500 cents ($15.00)
      // Creator Net (85%): 10000 - 1500 = 8500 cents ($85.00)
      // Available Balance: 8500 cents
      const summary = await service.getCreatorEarningsSummary(multiRefundCreator);
      expect(summary.total_gross_cents).toBe(10000);
      expect(summary.total_platform_fee_cents).toBe(1500);
      expect(summary.total_net_cents).toBe(8500);
      expect(summary.available_balance_cents).toBe(8500);
    });
  });

  // =========================================================================
  // Scope 10: Security, Sanitization & Audit Logging
  // =========================================================================
  describe('10. Security, Sanitization & Audit Trails', () => {
    it('sanitizes credit card numbers, cvc, and sensitive fields before storing webhook payloads', async () => {
      const sensitivePayload = {
        id: 'evt_stripe_sensitive_data',
        type: 'charge.succeeded',
        data: {
          object: {
            id: 'ch_sensitive_1',
            amount: 5000,
            currency: 'usd',
            card: {
              number: '4242424242424242',
              cvc: '123',
              exp_month: 12,
              exp_year: 2028,
            },
            source: {
              token: 'tok_secret_token_abc',
            },
          },
        },
      };

      const rawBody = JSON.stringify(sensitivePayload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const loggedEvent = mockDbStore.payment_webhook_events.find(
        (e) => e.provider_event_id === 'evt_stripe_sensitive_data'
      );
      expect(loggedEvent).toBeDefined();

      const rawJson = JSON.stringify(loggedEvent.payload);
      expect(rawJson).not.toContain('4242424242424242');
      expect(rawJson).not.toContain('123');
      expect(rawJson).not.toContain('tok_secret_token_abc');
      expect(rawJson).toContain('[REDACTED_SENSITIVE_PAYMENT_DATA]');
    });

    it('writes tamper-proof system audit logs on successful webhook processing', async () => {
      const payload = {
        id: 'evt_stripe_audit_check',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: 'sub_audit_1',
            customer: 'cus_audit_1',
            metadata: { user_id: 'usr-audit-check', tier: 'PRO_LEARNER' },
            status: 'active',
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = generateStripeSignature(rawBody, mockStripeSecret);

      await service.handleWebhook('STRIPE', {
        rawBody,
        headers: { 'stripe-signature': signature },
      });

      const auditLog = mockDbStore.system_audit_logs.find(
        (log) => log.action === 'WEBHOOK_PROCESSED_SUCCESS'
      );
      expect(auditLog).toBeDefined();
      expect(auditLog.entity_type).toBe('MONETIZATION');
      expect(auditLog.metadata.provider).toBe('STRIPE');
      expect(auditLog.metadata.providerEventId).toBe('evt_stripe_audit_check');
    });
  });
});
