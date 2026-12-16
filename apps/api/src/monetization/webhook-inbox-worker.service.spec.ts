import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { WebhookInboxWorkerService } from './webhook-inbox-worker.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { StripeProviderAdapter } from './adapters/stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './adapters/lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './adapters/razorpay.adapter.js';
import { PaymentGatewayException } from './resilience/payment-exceptions.js';

function createMockInboxDb(initialEvents: any[] = []) {
  const store = {
    payment_webhook_events: initialEvents.map((e) => ({ ...e })),
    system_audit_logs: [] as any[],
  };

  const client: any = {
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'payment_webhook_events') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Array<{ col: string; val: any }> = [];
            const exec = () => {
              let rows = [...store.payment_webhook_events];
              for (const f of filters) {
                rows = rows.filter((r) => r[f.col] === f.val);
              }
              return rows;
            };
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters.push({ col, val });
                return chain;
              }),
              order: vi.fn().mockImplementation(async () => ({
                data: exec().sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)),
                error: null,
              })),
              maybeSingle: vi.fn().mockImplementation(async () => ({
                data: exec()[0] ?? null,
                error: null,
              })),
            };
            return chain;
          }),
          update: vi.fn().mockImplementation((payload: any) => {
            const filters: Array<{ col: string; val: any }> = [];
            const applyUpdate = () => {
              const matched: any[] = [];
              for (const row of store.payment_webhook_events) {
                if (filters.every((f) => row[f.col] === f.val)) {
                  Object.assign(row, payload);
                  matched.push({ ...row });
                }
              }
              return matched;
            };
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters.push({ col, val });
                return chain;
              }),
              select: vi.fn().mockImplementation(() => ({
                maybeSingle: vi.fn().mockImplementation(async () => ({
                  data: applyUpdate()[0] ?? null,
                  error: null,
                })),
              })),
              then: (resolve: any) => Promise.resolve({ data: applyUpdate(), error: null }).then(resolve),
            };
            return chain;
          }),
        };
      }

      if (table === 'system_audit_logs') {
        return {
          insert: vi.fn().mockImplementation(async (entry: any) => {
            store.system_audit_logs.push(entry);
            return { error: null };
          }),
        };
      }

      return {};
    }),
  };

  const databaseService: any = {
    getAdminClient: () => client,
    getClient: () => client,
  };

  return { store, databaseService };
}

describe('WebhookInboxWorkerService (P2.3 Durable Consumer, Ordering & Dead-Letter)', () => {
  let adapterRegistry: PaymentAdapterRegistry;

  beforeEach(() => {
    vi.restoreAllMocks();
    adapterRegistry = new PaymentAdapterRegistry(
      new StripeProviderAdapter(),
      new LemonSqueezyProviderAdapter(),
      new RazorpayProviderAdapter()
    );
  });

  it('recovers crashed PROCESSING leases, enforces FIFO ordering per ordering_key, and prevents concurrent double-processing', async () => {
    const t0 = new Date('2026-12-03T10:00:00.000Z');
    const { store, databaseService } = createMockInboxDb([
      {
        id: 'evt-crashed',
        provider: 'STRIPE',
        provider_event_id: 'evt_stripe_crashed',
        event_type: 'payment_intent.succeeded',
        status: 'PROCESSING',
        locked_by: 'dead-worker',
        locked_at: '2026-12-03T09:50:00.000Z',
        retry_count: 0,
        ordering_key: 'ord-key-A',
        created_at: '2026-12-03T09:50:00.000Z',
        payload: {
          id: 'evt_stripe_crashed',
          type: 'payment_intent.succeeded',
          data: { object: { id: 'pi_1', amount: 5000, currency: 'usd', metadata: { user_id: 'u1' } } },
        },
      },
      {
        id: 'evt-ordered-2',
        provider: 'STRIPE',
        provider_event_id: 'evt_stripe_refund',
        event_type: 'charge.refunded',
        status: 'RECEIVED',
        retry_count: 0,
        ordering_key: 'ord-key-A',
        created_at: '2026-12-03T09:51:00.000Z',
        payload: {
          id: 'evt_stripe_refund',
          type: 'charge.refunded',
          data: { object: { id: 'ch_1', amount_refunded: 5000, currency: 'usd', metadata: { user_id: 'u1' } } },
        },
      },
    ]);

    const processedOrder: string[] = [];
    const mockMonetizationService: any = {
      processNormalizedEvent: vi.fn().mockImplementation(async (evt: any) => {
        processedOrder.push(evt.event);
      }),
    };

    const worker = new WebhookInboxWorkerService(databaseService, adapterRegistry, mockMonetizationService);

    // Pass 1: recovers crashed event & claims evt-crashed ONLY (blocks evt-ordered-2 until evt-crashed succeeds!)
    const pass1 = await worker.processPendingBatch({ workerId: 'w1', now: t0, leaseSeconds: 60 });
    expect(pass1.recoveredStaleCount).toBe(1);
    expect(pass1.claimedCount).toBe(1);
    expect(pass1.succeededCount).toBe(1);
    expect(processedOrder).toEqual(['payment.succeeded']);
    expect(store.payment_webhook_events[0].status).toBe('SUCCESS');

    // Pass 2: now evt-ordered-2 processes in exact FIFO order; concurrent run yields 0 duplicate claims
    const [pass2, concurrent] = await Promise.all([
      worker.processPendingBatch({ workerId: 'w2', now: new Date(t0.getTime() + 1000) }),
      worker.processPendingBatch({ workerId: 'w3', now: new Date(t0.getTime() + 1000) }),
    ]);

    expect(pass2.succeededCount + concurrent.succeededCount).toBe(1);
    expect(processedOrder).toEqual(['payment.succeeded', 'payment.refunded']);
  });

  it('schedules bounded exponential retry backoff, redacts secrets in logs/DB, and moves exhausted failures to DEAD_LETTER', async () => {
    const t0 = new Date('2026-12-03T12:00:00.000Z');
    const { store, databaseService } = createMockInboxDb([
      {
        id: 'evt-flaky',
        provider: 'STRIPE',
        provider_event_id: 'evt_flaky_1',
        event_type: 'payment_intent.succeeded',
        status: 'RECEIVED',
        retry_count: 0,
        ordering_key: 'pi_flaky',
        created_at: '2026-12-03T11:59:00.000Z',
        payload: {
          id: 'evt_flaky_1',
          type: 'payment_intent.succeeded',
          data: { object: { id: 'pi_flaky', amount: 4900, currency: 'usd', metadata: { user_id: 'u1' } } },
        },
      },
    ]);

    const mockMonetizationService: any = {
      processNormalizedEvent: vi.fn().mockRejectedValue(
        new PaymentGatewayException(
          'Upstream timeout with Bearer sk_live_SECRET12345678',
          { provider: 'STRIPE', isRetryable: true, status: 503 }
        )
      ),
    };

    const mockEligibility: any = {
      assertIsActiveAdmin: vi.fn().mockResolvedValue(undefined),
    };

    const worker = new WebhookInboxWorkerService(
      databaseService,
      adapterRegistry,
      mockMonetizationService,
      mockEligibility
    );

    // Attempt 1 -> RETRY_PENDING with redacted secret & backoff
    const res1 = await worker.processPendingBatch({
      workerId: 'w-retry',
      now: t0,
      maxAttempts: 2,
      baseBackoffSeconds: 30,
    });
    expect(res1.retriedCount).toBe(1);
    expect(store.payment_webhook_events[0].status).toBe('RETRY_PENDING');
    expect(store.payment_webhook_events[0].error_message).not.toContain('sk_live_SECRET12345678');

    // Too early -> skipped (next_retry_at in future)
    const tooEarly = await worker.processPendingBatch({
      workerId: 'w-retry',
      now: new Date(t0.getTime() + 5000),
      maxAttempts: 2,
    });
    expect(tooEarly.claimedCount).toBe(0);

    // Attempt 2 (>= maxAttempts) -> DEAD_LETTER + audit record
    const res2 = await worker.processPendingBatch({
      workerId: 'w-retry',
      now: new Date(t0.getTime() + 60_000),
      maxAttempts: 2,
    });
    expect(res2.deadLetteredCount).toBe(1);
    expect(store.payment_webhook_events[0].status).toBe('DEAD_LETTER');
    expect(store.system_audit_logs.some((l) => l.action === 'WEBHOOK_DEAD_LETTERED')).toBe(true);

    // Active admin can requeue DEAD_LETTER event back to RETRY_PENDING
    const requeued = await worker.requeueDeadLetterEvent('admin-1', 'evt-flaky');
    expect(requeued.status).toBe('RETRY_PENDING');
    expect(store.payment_webhook_events[0].status).toBe('RETRY_PENDING');
    expect(store.payment_webhook_events[0].retry_count).toBe(0);

    // Non-admin requeue blocked
    mockEligibility.assertIsActiveAdmin.mockRejectedValueOnce(new ForbiddenException('Forbidden'));
    await expect(worker.requeueDeadLetterEvent('student-1', 'evt-flaky')).rejects.toThrow(
      ForbiddenException
    );
  });

  it('immediately dead-letters unsupported provider events without throwing worker crashes', async () => {
    const { store, databaseService } = createMockInboxDb([
      {
        id: 'evt-bad-prov',
        provider: 'UNKNOWN_GATEWAY',
        provider_event_id: 'evt_bad_1',
        event_type: 'unknown',
        status: 'RECEIVED',
        retry_count: 0,
        created_at: '2026-12-03T11:59:00.000Z',
        payload: {},
      },
    ]);

    const worker = new WebhookInboxWorkerService(databaseService, adapterRegistry, {} as any);
    const res = await worker.processPendingBatch({ maxAttempts: 5 });
    expect(res.deadLetteredCount).toBe(1);
    expect(store.payment_webhook_events[0].status).toBe('DEAD_LETTER');
  });
});
