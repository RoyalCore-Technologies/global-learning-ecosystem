import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as crypto from 'crypto';
import { BadRequestException, ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { MonetizationService } from './monetization.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { StripeProviderAdapter } from './adapters/stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './adapters/lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './adapters/razorpay.adapter.js';
import { DatabaseService } from '../database/database.service.js';

describe('MonetizationService & Webhook Ingestion Tests', () => {
  let service: MonetizationService;
  let stripeAdapter: StripeProviderAdapter;
  let lemonSqueezyAdapter: LemonSqueezyProviderAdapter;
  let razorpayAdapter: RazorpayProviderAdapter;
  let adapterRegistry: PaymentAdapterRegistry;
  let mockDb: any;
  let mockDbStore: Record<string, any[]>;
  let databaseService: DatabaseService;

  const mockStripeSecret = 'whsec_mock_stripe_secret_key_12345';
  const mockLemonSecret = 'lemonsqueezy_mock_signing_secret_67890';
  const mockRazorpaySecret = 'rzp_mock_webhook_secret_key_54321';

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

    // Mock Database Service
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
        let currentData = mockDbStore[table] || [];
        let queryFilters: Record<string, any> = {};

        const chain: any = {
          then: (resolve: any) => {
            const filtered = currentData.filter((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            return resolve({ data: filtered, error: null });
          },
          select: vi.fn().mockImplementation((fields: string) => chain),
          order: vi.fn().mockImplementation(() => {
            const resultPromise: any = Promise.resolve({
              data: currentData,
              error: null,
            });
            resultPromise.eq = chain.eq;
            return resultPromise;
          }),
          eq: vi.fn().mockImplementation((col: string, val: any) => {
            queryFilters[col] = val;
            return chain;
          }),
          maybeSingle: vi.fn().mockImplementation(async () => {
            const match = currentData.find((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            return { data: match || null, error: null };
          }),
          single: vi.fn().mockImplementation(async () => {
            const match = currentData.find((item) =>
              Object.entries(queryFilters).every(([k, v]) => item[k] === v)
            );
            return { data: match || null, error: null };
          }),
          insert: vi.fn().mockImplementation((recordOrArray: any) => {
            if (mockDb._simulateInsertError) {
              const err = mockDb._simulateInsertError;
              const failPromise: any = Promise.resolve({ data: null, error: err });
              failPromise.select = vi.fn().mockReturnValue({
                single: async () => ({ data: null, error: err }),
              });
              return failPromise;
            }
            const records = Array.isArray(recordOrArray) ? recordOrArray : [recordOrArray];
            if (table === 'payment_webhook_events') {
              for (const r of records) {
                const duplicate = currentData.find(
                  (item) => item.provider === r.provider && item.provider_event_id === r.provider_event_id
                );
                if (duplicate) {
                  const error: any = new Error(
                    'duplicate key value violates unique constraint "uq_payment_webhook_provider_event"'
                  );
                  error.code = '23505';
                  const failPromise: any = Promise.resolve({ data: null, error });
                  failPromise.select = vi.fn().mockReturnValue({
                    single: async () => ({ data: null, error }),
                  });
                  return failPromise;
                }
              }
            }
            const inserted = records.map((r) => ({
              id: r.id || `mock-${Date.now()}-${Math.random().toString(36).substring(7)}`,
              ...r,
            }));
            currentData.push(...inserted);

            const resultPromise: any = Promise.resolve({
              data: inserted.length === 1 ? inserted[0] : inserted,
              error: null,
            });
            resultPromise.select = vi.fn().mockReturnValue({
              single: async () => ({ data: inserted[0], error: null }),
            });
            return resultPromise;
          }),
          upsert: vi.fn().mockImplementation((record: any, options?: any) => {
            const onConflictKey = options?.onConflict || 'id';
            const index = currentData.findIndex(
              (item) => item[onConflictKey] === record[onConflictKey]
            );
            let savedRecord = {
              id: record.id || `upsert-${Date.now()}`,
              ...record,
            };
            if (index >= 0) {
              currentData[index] = { ...currentData[index], ...record };
              savedRecord = currentData[index];
            } else {
              currentData.push(savedRecord);
            }

            const resultPromise: any = Promise.resolve({
              data: savedRecord,
              error: null,
            });
            resultPromise.select = vi.fn().mockReturnValue({
              single: async () => ({ data: savedRecord, error: null }),
            });
            return resultPromise;
          }),
          update: vi.fn().mockImplementation((updates: any) => {
            const updated: any[] = [];
            currentData.forEach((item, idx) => {
              const matches = Object.entries(queryFilters).every(([k, v]) => item[k] === v);
              if (matches) {
                currentData[idx] = { ...item, ...updates };
                updated.push(currentData[idx]);
              }
            });
            return {
              data: updated,
              error: null,
              eq: (col: string, val: any) => {
                queryFilters[col] = val;
                return chain;
              },
              select: () => ({
                maybeSingle: async () => ({ data: updated[0] || null, error: null }),
              }),
            };
          }),
        };
        return chain;
      },
    };

    databaseService = {
      getClient: vi.fn(),
      getAdminClient: vi.fn().mockReturnValue(mockDb),
    } as any;

    service = new MonetizationService(databaseService, adapterRegistry);
  });

  it('verifies valid Stripe webhook signature and synchronizes active subscription & PRO entitlement', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const userId = 'usr-00000000-0001';
    const payloadObj = {
      id: 'evt_stripe_test_1',
      type: 'customer.subscription.created',
      created: timestamp,
      data: {
        object: {
          id: 'sub_stripe_123',
          customer: 'cus_123',
          status: 'active',
          client_reference_id: userId,
          metadata: {
            user_id: userId,
            tier: 'PRO_LEARNER',
          },
          current_period_start: timestamp,
          current_period_end: timestamp + 30 * 86400,
          cancel_at_period_end: false,
        },
      },
    };

    const rawBody = JSON.stringify(payloadObj);
    const signedPayload = `${timestamp}.${rawBody}`;
    const signature = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(signedPayload, 'utf8')
      .digest('hex');

    const result = await service.handleWebhook('STRIPE', {
      rawBody,
      headers: {
        'stripe-signature': `t=${timestamp},v1=${signature}`,
      },
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.provider).toBe('STRIPE');
    expect(result.event).toBe('subscription.created');

    // Verify user entitlement is set to PRO_LEARNER
    const entitlement = await service.getUserEntitlement(userId);
    expect(entitlement.tier).toBe('PRO_LEARNER');
    expect(entitlement.status).toBe('ACTIVE');
    expect(entitlement.features).toContain('pro_courses');
    expect(entitlement.features).toContain('ai_companion');
  });

  it('rejects webhook with invalid cryptographic signature', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const rawBody = JSON.stringify({ id: 'evt_bad', type: 'customer.subscription.created' });
    const forgedSignature = 'bad_forged_hex_signature_abcdef1234567890';

    await expect(
      service.handleWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${forgedSignature}`,
        },
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects replay attempt with expired timestamp outside tolerance window', async () => {
    const expiredTimestamp = Math.floor(Date.now() / 1000) - 600; // 10 minutes ago
    const rawBody = JSON.stringify({ id: 'evt_replay', type: 'customer.subscription.created' });
    const signedPayload = `${expiredTimestamp}.${rawBody}`;
    const signature = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(signedPayload, 'utf8')
      .digest('hex');

    await expect(
      service.handleWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${expiredTimestamp},v1=${signature}`,
        },
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces idempotency and returns DUPLICATE status on repeated delivery without duplicate processing', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const payloadObj = {
      id: 'evt_stripe_idempotent_1',
      type: 'customer.subscription.created',
      created: timestamp,
      data: {
        object: {
          id: 'sub_test_idemp',
          customer: 'cus_test',
          status: 'active',
          metadata: { user_id: 'usr-idemp-1', tier: 'PRO_LEARNER' },
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBody}`, 'utf8')
      .digest('hex');

    // First delivery -> SUCCESS
    const firstResult = await service.handleWebhook('STRIPE', {
      rawBody,
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    });
    expect(firstResult.status).toBe('SUCCESS');

    // Second delivery with identical eventId -> DUPLICATE
    const secondResult = await service.handleWebhook('STRIPE', {
      rawBody,
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    });
    expect(secondResult.status).toBe('DUPLICATE');
  });

  it('verifies Lemon Squeezy webhook signature and handles subscription cancellation and entitlement revocation', async () => {
    const userId = 'usr-lemon-cancel-1';
    // 1. Initial subscription active
    await service.synchronizeUserEntitlement(userId, 'PRO_LEARNER', 'ACTIVE', 'sub_ls_123');
    const initialEntitlement = await service.getUserEntitlement(userId);
    expect(initialEntitlement.tier).toBe('PRO_LEARNER');

    // 2. Cancellation webhook from Lemon Squeezy
    const lsPayload = {
      meta: {
        event_name: 'subscription_cancelled',
        webhook_id: 'wh_ls_test_1',
        custom_data: { user_id: userId },
      },
      data: {
        id: 'sub_ls_123',
        attributes: {
          customer_id: 'cus_ls_999',
          status: 'cancelled',
          cancelled: true,
          ends_at: new Date().toISOString(),
        },
      },
    };
    const rawBody = JSON.stringify(lsPayload);
    const signature = crypto
      .createHmac('sha256', mockLemonSecret)
      .update(rawBody, 'utf8')
      .digest('hex');

    const result = await service.handleWebhook('LEMON_SQUEEZY', {
      rawBody,
      headers: {
        'x-signature': signature,
      },
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.event).toBe('subscription.canceled');

    // Entitlement must be revoked and reverted to FREE
    const updatedEntitlement = await service.getUserEntitlement(userId);
    expect(updatedEntitlement.tier).toBe('FREE');
    expect(updatedEntitlement.status).toBe('REVOKED');
  });

  it('verifies Razorpay webhook signature and processes payment.captured transaction state', async () => {
    const userId = 'usr-rzp-001';
    const rzpPayload = {
      event: 'payment.captured',
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_98765',
            amount: 4900,
            currency: 'USD',
            status: 'captured',
            notes: {
              user_id: userId,
              tier: 'CREATOR_PRO',
            },
          },
        },
      },
    };

    const rawBody = JSON.stringify(rzpPayload);
    const signature = crypto
      .createHmac('sha256', mockRazorpaySecret)
      .update(rawBody, 'utf8')
      .digest('hex');

    const result = await service.handleWebhook('RAZORPAY', {
      rawBody,
      headers: {
        'x-razorpay-signature': signature,
      },
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.event).toBe('payment.succeeded');
  });

  it('guarantees sensitive payment data (card numbers, cvc, tokens) is never saved in raw audit logs', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const payloadWithSensitiveData = {
      id: 'evt_sensitive_test',
      type: 'invoice.payment_succeeded',
      created: timestamp,
      data: {
        object: {
          id: 'in_123',
          customer: 'cus_safe',
          client_reference_id: 'usr-safe-1',
          amount: 2900,
          card: {
            number: '4242424242424242',
            cvc: '123',
            exp_month: 12,
            exp_year: 2028,
          },
          token: 'tok_secret_card_token',
        },
      },
    };

    const rawBody = JSON.stringify(payloadWithSensitiveData);
    const signature = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBody}`, 'utf8')
      .digest('hex');

    const result = await service.handleWebhook('STRIPE', {
      rawBody,
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    });

    expect(result.status).toBe('SUCCESS');

    // Retrieve saved event from mockDb
    const adminDb = databaseService.getAdminClient();
    const { data: savedEvent } = await adminDb
      .from('payment_webhook_events')
      .select('*')
      .eq('provider_event_id', 'evt_sensitive_test')
      .single();

    expect(savedEvent).toBeDefined();
    // Verify redaction
    const cardData = savedEvent.payload.data.object.card;
    expect(cardData).toBe('[REDACTED_SENSITIVE_PAYMENT_DATA]');
    expect(savedEvent.payload.data.object.token).toBe('[REDACTED_SENSITIVE_PAYMENT_DATA]');
    expect(JSON.stringify(savedEvent.payload)).not.toContain('4242424242424242');
    expect(JSON.stringify(savedEvent.payload)).not.toContain('tok_secret_card_token');
  });

  it('preserves active entitlement during cancel_at_period_end grace period and revokes when period ends or cancelled immediately', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const futureUnixSeconds = Math.floor(Date.now() / 1000) + 14 * 24 * 60 * 60;
    const futurePeriodEnd = new Date(futureUnixSeconds * 1000).toISOString();

    // 1. Subscription cancelled with cancel_at_period_end = true (future date)
    const gracefulCancelPayload = {
      id: 'evt_cancel_graceful',
      type: 'customer.subscription.updated',
      created: timestamp,
      data: {
        object: {
          id: 'sub_grace_1',
          customer: 'cus_grace',
          client_reference_id: 'usr-grace-1',
          status: 'canceled',
          cancel_at_period_end: true,
          current_period_end: futureUnixSeconds,
          metadata: {
            user_id: 'usr-grace-1',
            tier: 'PRO_LEARNER',
          },
        },
      },
    };

    const rawBodyGrace = JSON.stringify(gracefulCancelPayload);
    const sigGrace = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBodyGrace}`, 'utf8')
      .digest('hex');

    const resultGrace = await service.handleWebhook('STRIPE', {
      rawBody: rawBodyGrace,
      headers: { 'stripe-signature': `t=${timestamp},v1=${sigGrace}` },
    });

    expect(resultGrace.status).toBe('SUCCESS');

    // User entitlement should still be active until futurePeriodEnd
    const entitlementGrace = await service.getUserEntitlement('usr-grace-1');
    expect(entitlementGrace.tier).toBe('PRO_LEARNER');
    expect(entitlementGrace.status).toBe('ACTIVE');
    expect(entitlementGrace.expires_at).toBe(futurePeriodEnd);

    // 2. Immediate deletion / cancellation with no future grace period
    const immediateCancelPayload = {
      id: 'evt_cancel_immediate',
      type: 'customer.subscription.deleted',
      created: timestamp,
      data: {
        object: {
          id: 'sub_grace_1',
          customer: 'cus_grace',
          client_reference_id: 'usr-grace-1',
          status: 'canceled',
          cancel_at_period_end: false,
          current_period_end: Math.floor(Date.now() / 1000) - 100, // already lapsed
          metadata: {
            user_id: 'usr-grace-1',
          },
        },
      },
    };

    const rawBodyImm = JSON.stringify(immediateCancelPayload);
    const sigImm = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBodyImm}`, 'utf8')
      .digest('hex');

    const resultImm = await service.handleWebhook('STRIPE', {
      rawBody: rawBodyImm,
      headers: { 'stripe-signature': `t=${timestamp},v1=${sigImm}` },
    });

    expect(resultImm.status).toBe('SUCCESS');
    const entitlementRevoked = await service.getUserEntitlement('usr-grace-1');
    expect(entitlementRevoked.tier).toBe('FREE');
    expect(entitlementRevoked.status).toBe('REVOKED');
  });

  it('records payment.refunded and immediately revokes associated user subscription entitlements', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const refundPayload = {
      id: 'evt_refund_test',
      type: 'charge.refunded',
      created: timestamp,
      data: {
        object: {
          id: 'ch_refund_1',
          customer: 'cus_refund',
          subscription: 'sub_refund_1',
          client_reference_id: 'usr-refund-1',
          amount: 4900,
          currency: 'usd',
          metadata: {
            user_id: 'usr-refund-1',
            tier: 'PRO_LEARNER',
          },
        },
      },
    };

    const rawBody = JSON.stringify(refundPayload);
    const signature = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBody}`, 'utf8')
      .digest('hex');

    const result = await service.handleWebhook('STRIPE', {
      rawBody,
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.event).toBe('payment.refunded');

    const entitlement = await service.getUserEntitlement('usr-refund-1');
    expect(entitlement.tier).toBe('FREE');
    expect(entitlement.status).toBe('REVOKED');
  });

  it('enforces timestamp replay expiration on explicit delivery timestamp headers', async () => {
    // 1. Expired Razorpay webhook delivery header (more than 300s old)
    const oldTimestamp = Math.floor(Date.now() / 1000) - 500;
    const rzpPayload = {
      event: 'payment.captured',
      created_at: oldTimestamp,
      payload: { payment: { entity: { id: 'pay_old_1' } } },
    };
    const rzpRaw = JSON.stringify(rzpPayload);
    const rzpSig = crypto
      .createHmac('sha256', mockRazorpaySecret)
      .update(rzpRaw, 'utf8')
      .digest('hex');

    await expect(
      service.handleWebhook('RAZORPAY', {
        rawBody: rzpRaw,
        headers: {
          'x-razorpay-signature': rzpSig,
          'x-razorpay-event-time': String(oldTimestamp),
        },
      })
    ).rejects.toThrow('Webhook timestamp expired or out of tolerance window (300s)');

    // 2. Expired Lemon Squeezy webhook delivery header (more than 300s old)
    const lsPayload = {
      meta: { event_name: 'order_created' },
      data: {
        id: '123',
        attributes: {
          created_at: new Date(Date.now() - 500 * 1000).toISOString(),
        },
      },
    };
    const lsRaw = JSON.stringify(lsPayload);
    const lsSig = crypto
      .createHmac('sha256', mockLemonSecret)
      .update(lsRaw, 'utf8')
      .digest('hex');

    await expect(
      service.handleWebhook('LEMON_SQUEEZY', {
        rawBody: lsRaw,
        headers: {
          'x-signature': lsSig,
          'x-delivery-time': String(oldTimestamp),
        },
      })
    ).rejects.toThrow('Webhook timestamp expired or out of tolerance window (300s)');
  });

  it('safely handles legitimate delayed webhook retries where event creation is hours old but delivery is fresh', async () => {
    // Razorpay event generated 10 hours ago during an outage, now being retried
    const eventCreated10HoursAgo = Math.floor(Date.now() / 1000) - 36000;
    const freshDeliveryTimestamp = Math.floor(Date.now() / 1000) - 10; // 10s ago

    const rzpRetryPayload = {
      event: 'payment.captured',
      created_at: eventCreated10HoursAgo,
      payload: {
        payment: {
          entity: {
            id: 'pay_retry_10h_delayed',
            amount: 5000,
            currency: 'INR',
            notes: { user_id: 'usr-delayed-retry', tier: 'PRO_LEARNER' },
          },
        },
      },
    };

    const rzpRaw = JSON.stringify(rzpRetryPayload);
    const rzpSig = crypto
      .createHmac('sha256', mockRazorpaySecret)
      .update(rzpRaw, 'utf8')
      .digest('hex');

    const result = await service.handleWebhook('RAZORPAY', {
      rawBody: rzpRaw,
      headers: {
        'x-razorpay-signature': rzpSig,
        'x-razorpay-event-time': String(freshDeliveryTimestamp),
      },
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.event).toBe('payment.succeeded');
  });

  it('differentiates partial refunds from full refunds: preserves entitlements on partial refund, revokes on full refund', async () => {
    const timestamp = Math.floor(Date.now() / 1000);

    // 1. First give user an active PRO_LEARNER subscription
    await service.synchronizeUserEntitlement(
      'usr-refund-policy',
      'PRO_LEARNER',
      'ACTIVE',
      'sub_refund_test',
      new Date(Date.now() + 30 * 86400000).toISOString()
    );

    const initialEntitlement = await service.getUserEntitlement('usr-refund-policy');
    expect(initialEntitlement.tier).toBe('PRO_LEARNER');
    expect(initialEntitlement.status).toBe('ACTIVE');

    // 2. Process PARTIAL refund ($10 refund on a $50 subscription)
    const partialRefundPayload = {
      id: 'evt_partial_refund_1',
      type: 'charge.refunded',
      created: timestamp,
      data: {
        object: {
          id: 'ch_partial_1',
          customer: 'cus_partial',
          subscription: 'sub_refund_test',
          client_reference_id: 'usr-refund-policy',
          amount: 5000,
          amount_refunded: 1000, // partial!
          refunded: false,
          currency: 'usd',
          metadata: {
            user_id: 'usr-refund-policy',
            tier: 'PRO_LEARNER',
          },
        },
      },
    };

    const rawBodyPartial = JSON.stringify(partialRefundPayload);
    const sigPartial = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBodyPartial}`, 'utf8')
      .digest('hex');

    const resultPartial = await service.handleWebhook('STRIPE', {
      rawBody: rawBodyPartial,
      headers: { 'stripe-signature': `t=${timestamp},v1=${sigPartial}` },
    });

    expect(resultPartial.status).toBe('SUCCESS');
    expect(resultPartial.event).toBe('payment.refunded');

    // User should STILL have active PRO_LEARNER entitlement after partial refund!
    const afterPartialEntitlement = await service.getUserEntitlement('usr-refund-policy');
    expect(afterPartialEntitlement.tier).toBe('PRO_LEARNER');
    expect(afterPartialEntitlement.status).toBe('ACTIVE');

    // 3. Process FULL refund ($50 refund on a $50 subscription)
    const fullRefundPayload = {
      id: 'evt_full_refund_1',
      type: 'charge.refunded',
      created: timestamp,
      data: {
        object: {
          id: 'ch_partial_1',
          customer: 'cus_partial',
          subscription: 'sub_refund_test',
          client_reference_id: 'usr-refund-policy',
          amount: 5000,
          amount_refunded: 5000, // full!
          refunded: true,
          currency: 'usd',
          metadata: {
            user_id: 'usr-refund-policy',
            tier: 'PRO_LEARNER',
          },
        },
      },
    };

    const rawBodyFull = JSON.stringify(fullRefundPayload);
    const sigFull = crypto
      .createHmac('sha256', mockStripeSecret)
      .update(`${timestamp}.${rawBodyFull}`, 'utf8')
      .digest('hex');

    const resultFull = await service.handleWebhook('STRIPE', {
      rawBody: rawBodyFull,
      headers: { 'stripe-signature': `t=${timestamp},v1=${sigFull}` },
    });

    expect(resultFull.status).toBe('SUCCESS');
    expect(resultFull.event).toBe('payment.refunded');

    // User entitlement should now be REVOKED to FREE
    const afterFullEntitlement = await service.getUserEntitlement('usr-refund-policy');
    expect(afterFullEntitlement.tier).toBe('FREE');
    expect(afterFullEntitlement.status).toBe('REVOKED');
  });

  describe('M6.3 Checkout Sessions, Creator Earnings & Entitlements', () => {
    it('creates a Stripe checkout session for a subscription tier with server-enforced pricing', async () => {
      const session = await service.createCheckoutSession('user-checkout-1', {
        tier: 'PRO_LEARNER',
        provider: 'STRIPE',
        success_url: '/dashboard?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: '/dashboard',
      });

      expect(session.session_id).toContain('cs_stripe_');
      expect(session.provider).toBe('STRIPE');
      expect(session.amount_cents).toBe(2900); // $29.00
      expect(session.currency).toBe('USD');
      expect(session.checkout_url).toContain('https://checkout.stripe.com/c/pay/');
    });

    it('creates a Lemon Squeezy and Razorpay checkout session for tiers', async () => {
      const lsSession = await service.createCheckoutSession('user-checkout-2', {
        tier: 'CREATOR_PRO',
        provider: 'LEMON_SQUEEZY',
        success_url: '/creator?success=true',
        cancel_url: '/creator',
      });
      expect(lsSession.session_id).toContain('ls_chk_');
      expect(lsSession.amount_cents).toBe(7900); // $79.00
      expect(lsSession.checkout_url).toContain('https://checkout.lemonsqueezy.com/buy/');

      const rzpSession = await service.createCheckoutSession('user-checkout-3', {
        tier: 'ENTERPRISE',
        provider: 'RAZORPAY',
        success_url: '/enterprise/success',
        cancel_url: '/enterprise/cancel',
      });
      expect(rzpSession.session_id).toContain('order_rzp_');
      expect(rzpSession.amount_cents).toBe(29900); // $299.00
      expect(rzpSession.checkout_url).toContain('https://api.razorpay.com/v1/checkout/hosted');
    });

    it('rejects checkout session creation with untrusted open-redirect URLs', async () => {
      await expect(
        service.createCheckoutSession('user-attacker', {
          tier: 'PRO_LEARNER',
          success_url: 'https://evil-phishing-site.com/steal-creds',
          cancel_url: '/dashboard',
        })
      ).rejects.toThrow('Untrusted redirect domain in success_url');

      await expect(
        service.createCheckoutSession('user-attacker', {
          tier: 'PRO_LEARNER',
          success_url: '/dashboard',
          cancel_url: 'javascript:alert(1)',
        })
      ).rejects.toThrow('Invalid protocol in cancel_url');
    });

    it('creates a course checkout session referencing authoritative course price', async () => {
      const db = databaseService.getAdminClient();
      await db.from('courses').insert({
        id: 'course-premium-101',
        title: 'Deep Learning with PyTorch',
        price_cents: 4900,
        tier: 'PREMIUM',
        instructor_id: 'creator-prof-1',
        is_published: true,
      });

      const session = await service.createCheckoutSession('student-buyer-1', {
        course_id: 'course-premium-101',
        success_url: '/courses/deep-learning?enrolled=true',
        cancel_url: '/courses/deep-learning',
      });

      expect(session.amount_cents).toBe(4900);
      expect(session.product_name).toBe('Course: Deep Learning with PyTorch');
    });

    it('accurately computes creator earnings summary adhering to 85/15 revenue split', async () => {
      const db = databaseService.getAdminClient();
      const creatorId = 'creator-mathematics-prof';

      // 1. Seed succeeded transactions for this creator's courses
      // Two sales of $100 ($100.00 each) and one sale of $50 ($50.00) = $250.00 gross (25000 cents)
      await db.from('payment_transactions').insert([
        {
          user_id: 'buyer-1',
          provider: 'STRIPE',
          provider_transaction_id: 'tx_s1',
          amount_cents: 10000,
          status: 'SUCCEEDED',
          metadata: { creator_id: creatorId },
        },
        {
          user_id: 'buyer-2',
          provider: 'STRIPE',
          provider_transaction_id: 'tx_s2',
          amount_cents: 10000,
          status: 'SUCCEEDED',
          metadata: { creator_id: creatorId },
        },
        {
          user_id: 'buyer-3',
          provider: 'STRIPE',
          provider_transaction_id: 'tx_s3',
          amount_cents: 5000,
          status: 'SUCCEEDED',
          metadata: { creator_id: creatorId },
        },
        // Refund of $50 on buyer-3
        {
          user_id: 'buyer-3',
          provider: 'STRIPE',
          provider_transaction_id: 'tx_r1',
          amount_cents: 5000,
          status: 'REFUNDED',
          metadata: { creator_id: creatorId },
        },
        // Another creator's transaction (must NOT be counted)
        {
          user_id: 'buyer-4',
          provider: 'STRIPE',
          provider_transaction_id: 'tx_other',
          amount_cents: 80000,
          status: 'SUCCEEDED',
          metadata: { creator_id: 'other-creator-uuid' },
        },
      ]);

      // Net gross for creator = 10000 + 10000 + 5000 - 5000 = 20000 cents ($200.00)
      // Platform fee = 15% of 20000 = 3000 cents ($30.00)
      // Creator net = 85% of 20000 = 17000 cents ($170.00)

      // Seed previous paid payout of $70 (7000 cents) and pending payout of $50 (5000 cents)
      await db.from('creator_payout_records').insert([
        {
          creator_id: creatorId,
          amount_cents: 7000,
          status: 'PAID',
        },
        {
          creator_id: creatorId,
          amount_cents: 5000,
          status: 'PENDING',
        },
      ]);

      const summary = await service.getCreatorEarningsSummary(creatorId);

      expect(summary.total_gross_cents).toBe(20000);
      expect(summary.total_platform_fee_cents).toBe(3000);
      expect(summary.total_net_cents).toBe(17000);
      expect(summary.lifetime_paid_cents).toBe(7000);
      expect(summary.pending_payout_cents).toBe(5000);
      // Available = 17000 - 7000 - 5000 = 5000 cents ($50.00)
      expect(summary.available_balance_cents).toBe(5000);
      expect(summary.payout_records.length).toBe(2);
    });

    it('verifies course access entitlement policy for users with ENTERPRISE, PRO_LEARNER, and individual purchase', async () => {
      const db = databaseService.getAdminClient();
      const courseId = 'course-quantum-computing-401';

      // Seed premium course
      await db.from('courses').insert({
        id: courseId,
        tier: 'PREMIUM',
        price_cents: 9900,
        is_published: true,
      });

      // 1. FREE user has no access
      expect(await service.verifyCourseAccessEntitlement('user-free-1', courseId)).toBe(false);

      // 2. ENTERPRISE user has all-access entitlement
      await service.synchronizeUserEntitlement(
        'user-ent-1',
        'ENTERPRISE',
        'ACTIVE'
      );
      expect(await service.verifyCourseAccessEntitlement('user-ent-1', courseId)).toBe(true);

      // 3. User with direct individual course purchase transaction
      await db.from('payment_transactions').insert({
        user_id: 'user-purchased-1',
        provider: 'STRIPE',
        provider_transaction_id: 'tx_course_direct_buy',
        amount_cents: 9900,
        status: 'SUCCEEDED',
        metadata: { course_id: courseId },
      });
      expect(await service.verifyCourseAccessEntitlement('user-purchased-1', courseId)).toBe(true);

      // 4. Verify individual purchase grants access ONLY to the purchased course, not other premium courses
      const otherPremiumCourseId = 'course-other-premium-999';
      await db.from('courses').insert({
        id: otherPremiumCourseId,
        tier: 'PREMIUM',
        price_cents: 14900,
        is_published: true,
      });
      expect(await service.verifyCourseAccessEntitlement('user-purchased-1', otherPremiumCourseId)).toBe(false);

      // 5. PRO_LEARNER / CREATOR_PRO tier user without individual purchase is denied for PREMIUM course
      await service.synchronizeUserEntitlement(
        'user-pro-learner-1',
        'PRO_LEARNER',
        'ACTIVE'
      );
      expect(await service.verifyCourseAccessEntitlement('user-pro-learner-1', courseId)).toBe(false);

      await service.synchronizeUserEntitlement(
        'user-creator-pro-1',
        'CREATOR_PRO',
        'ACTIVE'
      );
      expect(await service.verifyCourseAccessEntitlement('user-creator-pro-1', courseId)).toBe(false);
    });
  });

  describe('P1 Phase 4: Durable Webhook Inbox Ingestion (ingestWebhook)', () => {
    it('ingests valid Stripe webhook into durable inbox with status RECEIVED and retry_count 0', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        id: 'evt_p4_stripe_001',
        type: 'payment_intent.succeeded',
        created: timestamp,
        data: {
          object: {
            id: 'pi_test_100',
            amount: 4900,
            currency: 'usd',
          },
        },
      };

      const rawBody = JSON.stringify(payloadObj);
      const signedPayload = `${timestamp}.${rawBody}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      const result = await service.ingestWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(result.status).toBe('RECEIVED');
      expect(result.provider).toBe('STRIPE');
      expect(result.eventId).toBe('evt_p4_stripe_001');
      expect(result.eventType).toBe('payment_intent.succeeded');
      expect(result.inboxId).toBeDefined();

      expect(mockDbStore.payment_webhook_events.length).toBe(1);
      const stored = mockDbStore.payment_webhook_events[0];
      expect(stored.provider).toBe('STRIPE');
      expect(stored.provider_event_id).toBe('evt_p4_stripe_001');
      expect(stored.event_type).toBe('payment_intent.succeeded');
      expect(stored.status).toBe('RECEIVED');
      expect(stored.retry_count).toBe(0);
      expect(stored.next_retry_at).toBeDefined();
    });

    it('ingests valid Razorpay webhook using official x-razorpay-event-id header', async () => {
      const rzpPayload = {
        event: 'payment.captured',
        created_at: Math.floor(Date.now() / 1000),
        payload: {
          payment: {
            entity: {
              id: 'pay_rzp_p4_100',
              amount: 5000,
              currency: 'INR',
              status: 'captured',
            },
          },
        },
      };

      const rawBody = JSON.stringify(rzpPayload);
      const signature = crypto
        .createHmac('sha256', mockRazorpaySecret)
        .update(rawBody, 'utf8')
        .digest('hex');

      const result = await service.ingestWebhook('RAZORPAY', {
        rawBody,
        headers: {
          'x-razorpay-signature': signature,
          'x-razorpay-event-id': 'rzp_evt_header_456',
        },
      });

      expect(result.status).toBe('RECEIVED');
      expect(result.provider).toBe('RAZORPAY');
      expect(result.eventId).toBe('rzp_evt_header_456');
      expect(result.eventType).toBe('payment.captured');

      expect(mockDbStore.payment_webhook_events.length).toBe(1);
      const stored = mockDbStore.payment_webhook_events[0];
      expect(stored.provider).toBe('RAZORPAY');
      expect(stored.provider_event_id).toBe('rzp_evt_header_456');
      expect(stored.status).toBe('RECEIVED');
      expect(stored.retry_count).toBe(0);
    });

    it('ingests valid Lemon Squeezy webhook into durable inbox', async () => {
      const lsPayload = {
        meta: {
          event_name: 'order_created',
          webhook_id: 'wh_ls_order_789',
        },
        data: {
          id: 'order_789',
          type: 'orders',
          attributes: {
            total: 2900,
            status: 'paid',
          },
        },
      };

      const rawBody = JSON.stringify(lsPayload);
      const signature = crypto
        .createHmac('sha256', mockLemonSecret)
        .update(rawBody, 'utf8')
        .digest('hex');

      const result = await service.ingestWebhook('LEMON_SQUEEZY', {
        rawBody,
        headers: {
          'x-signature': signature,
          'x-event-name': 'order_created',
        },
      });

      expect(result.status).toBe('RECEIVED');
      expect(result.provider).toBe('LEMON_SQUEEZY');
      expect(result.eventId).toBe('ls_order_789_wh_ls_order_789');
      expect(result.eventType).toBe('order_created');

      expect(mockDbStore.payment_webhook_events.length).toBe(1);
      expect(mockDbStore.payment_webhook_events[0].provider_event_id).toBe('ls_order_789_wh_ls_order_789');
    });

    it('strictly guarantees Phase 5 Entitlement Isolation during ingestion (zero synchronous entitlement mutations)', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        id: 'evt_p4_isolation_001',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: 'sub_isolation_1',
            client_reference_id: 'usr-isolation-1',
            status: 'active',
            metadata: { user_id: 'usr-isolation-1', tier: 'PRO_LEARNER' },
          },
        },
      };

      const rawBody = JSON.stringify(payloadObj);
      const signedPayload = `${timestamp}.${rawBody}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      // Assert database stores are empty before ingestion
      expect(mockDbStore.user_entitlements.length).toBe(0);
      expect(mockDbStore.subscriptions.length).toBe(0);
      expect(mockDbStore.payment_transactions.length).toBe(0);

      const result = await service.ingestWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(result.status).toBe('RECEIVED');

      // INBOX row exists
      expect(mockDbStore.payment_webhook_events.length).toBe(1);

      // CRITICAL PHASE 5 ISOLATION GUARANTEE:
      // ZERO synchronous entitlements, subscriptions, or transactions granted during Phase 4 ingestion!
      expect(mockDbStore.user_entitlements.length).toBe(0);
      expect(mockDbStore.subscriptions.length).toBe(0);
      expect(mockDbStore.payment_transactions.length).toBe(0);
    });

    it('rejects missing, undefined, or empty raw body with BadRequestException', async () => {
      await expect(
        service.ingestWebhook('STRIPE', {
          rawBody: '',
          headers: {},
        })
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.ingestWebhook('STRIPE', {
          rawBody: null as any,
          headers: {},
        })
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.ingestWebhook('STRIPE', {
          rawBody: undefined as any,
          headers: {},
        })
      ).rejects.toThrow(BadRequestException);

      // Nothing written to inbox
      expect(mockDbStore.payment_webhook_events.length).toBe(0);
    });

    it('rejects invalid or forged cryptographic signatures and avoids persisting to inbox', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const rawBody = JSON.stringify({ id: 'evt_forged', type: 'payment_intent.succeeded' });
      const badSignature = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

      await expect(
        service.ingestWebhook('STRIPE', {
          rawBody,
          headers: {
            'stripe-signature': `t=${timestamp},v1=${badSignature}`,
          },
        })
      ).rejects.toThrow(BadRequestException);

      expect(mockDbStore.payment_webhook_events.length).toBe(0);
    });

    it('rejects webhook with missing or invalid provider event ID', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const rawBody = JSON.stringify({ id: '   ', type: 'payment_intent.succeeded' });
      const signedPayload = `${timestamp}.${rawBody}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      await expect(
        service.ingestWebhook('STRIPE', {
          rawBody,
          headers: {
            'stripe-signature': `t=${timestamp},v1=${signature}`,
          },
        })
      ).rejects.toThrow(BadRequestException);

      expect(mockDbStore.payment_webhook_events.length).toBe(0);
    });

    it('handles duplicate delivery idempotently via unique constraint and returns DUPLICATE status', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        id: 'evt_p4_duplicate_test',
        type: 'payment_intent.succeeded',
        data: { object: { id: 'pi_test_dup' } },
      };

      const rawBody = JSON.stringify(payloadObj);
      const signedPayload = `${timestamp}.${rawBody}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      // First delivery
      const firstResult = await service.ingestWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(firstResult.status).toBe('RECEIVED');
      expect(mockDbStore.payment_webhook_events.length).toBe(1);
      const initialRow = mockDbStore.payment_webhook_events[0];

      // Second duplicate delivery
      const duplicateResult = await service.ingestWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(duplicateResult.status).toBe('DUPLICATE');
      expect(duplicateResult.inboxId).toBe(initialRow.id);
      expect(duplicateResult.eventId).toBe('evt_p4_duplicate_test');

      // Assert no second row was inserted into payment_webhook_events
      expect(mockDbStore.payment_webhook_events.length).toBe(1);

      // Assert existing row was NOT overwritten or reset
      expect(mockDbStore.payment_webhook_events[0].status).toBe('RECEIVED');
      expect(mockDbStore.payment_webhook_events[0].retry_count).toBe(0);
    });

    it('throws InternalServerErrorException on genuine database insertion failure (non-23505)', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const rawBody = JSON.stringify({ id: 'evt_p4_db_fail', type: 'payment_intent.succeeded' });
      const signedPayload = `${timestamp}.${rawBody}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      // Simulate database failure
      mockDb._simulateInsertError = { code: '57P01', message: 'admin shutdown' };

      await expect(
        service.ingestWebhook('STRIPE', {
          rawBody,
          headers: {
            'stripe-signature': `t=${timestamp},v1=${signature}`,
          },
        })
      ).rejects.toThrow(InternalServerErrorException);

      delete mockDb._simulateInsertError;
    });

    it('supports raw request body passed as a Buffer', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        id: 'evt_p4_buffer_test',
        type: 'payment_intent.succeeded',
      };

      const rawString = JSON.stringify(payloadObj);
      const signedPayload = `${timestamp}.${rawString}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      const rawBuffer = Buffer.from(rawString, 'utf8');

      const result = await service.ingestWebhook('STRIPE', {
        rawBody: rawBuffer,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(result.status).toBe('RECEIVED');
      expect(result.eventId).toBe('evt_p4_buffer_test');
      expect(mockDbStore.payment_webhook_events.length).toBe(1);
    });

    it('sanitizes sensitive card and credential data before storing in inbox payload', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        id: 'evt_p4_sensitive',
        type: 'invoice.payment_succeeded',
        data: {
          card: {
            number: '4242424242424242',
            cvc: '123',
          },
          token: 'secret_oauth_token',
        },
      };

      const rawBody = JSON.stringify(payloadObj);
      const signedPayload = `${timestamp}.${rawBody}`;
      const signature = crypto
        .createHmac('sha256', mockStripeSecret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      const result = await service.ingestWebhook('STRIPE', {
        rawBody,
        headers: {
          'stripe-signature': `t=${timestamp},v1=${signature}`,
        },
      });

      expect(result.status).toBe('RECEIVED');
      const stored = mockDbStore.payment_webhook_events[0];
      expect(stored.payload.data.card).toBe('[REDACTED_SENSITIVE_PAYMENT_DATA]');
      expect(stored.payload.data.token).toBe('[REDACTED_SENSITIVE_PAYMENT_DATA]');
    });

    it('blocks course checkout session when instructor fails P2.1 paid-course eligibility', async () => {
      const db = databaseService.getAdminClient();
      await db.from('courses').insert({
        id: 'course-ineligible-999',
        title: 'Blocked Paid Course',
        price_cents: 4900,
        tier: 'PREMIUM',
        instructor_id: 'minor-unverified-inst',
        is_published: true,
      });

      const mockEligibility: any = {
        assertCanAuthorPaidCourse: vi
          .fn()
          .mockRejectedValue(new ForbiddenException('Minor or unverified creators cannot sell paid courses.')),
      };

      const gatedMonetization = new MonetizationService(databaseService, adapterRegistry, mockEligibility);

      await expect(
        gatedMonetization.createCheckoutSession('student-buyer-1', {
          course_id: 'course-ineligible-999',
          success_url: '/courses/blocked?enrolled=true',
          cancel_url: '/courses/blocked',
        })
      ).rejects.toThrow(ForbiddenException);

      expect(mockEligibility.assertCanAuthorPaidCourse).toHaveBeenCalledWith('minor-unverified-inst');
    });
  });
});
