import { describe, it, expect, vi } from 'vitest';
import { MonetizationService } from './monetization.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';
import type { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import type { DatabaseService } from '../database/database.service.js';

describe('Payment & Ledger Consistency Regression', () => {
  it('uses deterministic provider_transaction_id + upsert for payment.failed webhook retries', async () => {
    const upsertCalls: Array<{ payload: any; options: any }> = [];
    const db = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'payment_transactions') {
          return {
            upsert: vi.fn().mockImplementation(async (payload: any, options: any) => {
              upsertCalls.push({ payload, options });
              return { error: null };
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }),
    };

    const databaseService = {
      getAdminClient: () => db,
      getClient: () => db,
    } as unknown as DatabaseService;

    const service = new MonetizationService(databaseService, {} as unknown as PaymentAdapterRegistry);

    const event = {
      provider: 'STRIPE' as const,
      event: 'payment.failed' as const,
      user_id: 'user-1',
      amount_cents: 4900,
      currency: 'USD',
      timestamp: '2026-12-16T00:00:00.000Z',
    };

    await service.processNormalizedEvent(event, { providerEventId: 'evt_fail_123' });
    await service.processNormalizedEvent(event, { providerEventId: 'evt_fail_123' });

    expect(upsertCalls).toHaveLength(2);
    expect(upsertCalls[0].payload.provider_transaction_id).toBe('tx_failed_STRIPE_evt_fail_123');
    expect(upsertCalls[1].payload.provider_transaction_id).toBe('tx_failed_STRIPE_evt_fail_123');
    expect(upsertCalls[0].options).toEqual({
      onConflict: 'provider,provider_transaction_id',
      ignoreDuplicates: true,
    });
  });

  it('wires holdEntryId on dispute.won so DISPUTE_RELEASE is recorded and held balance returns to 0', async () => {
    const insertedLedger: any[] = [];
    const db = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'creator_ledger_entries') {
          return {
            select: vi.fn().mockImplementation(() => ({
              eq: vi.fn().mockImplementation((_col: string, val: any) => ({
                maybeSingle: vi.fn().mockResolvedValue({
                  data:
                    val === 'dispute_hold:STRIPE:dp_1' || val === 'hold-entry-1'
                      ? {
                          id: 'hold-entry-1',
                          creator_id: 'creator-1',
                          currency: 'USD',
                          original_entry_id: null,
                          settlement_eligible_at: '2026-01-01T00:00:00.000Z',
                        }
                      : null,
                  error: null,
                }),
              })),
            })),
            insert: vi.fn().mockImplementation((row: any) => {
              insertedLedger.push(row);
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({ data: { id: 'release-1', ...row }, error: null }),
                }),
              };
            }),
          };
        }
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }),
    };

    const databaseService = {
      getAdminClient: () => db,
      getClient: () => db,
    } as unknown as DatabaseService;

    const ledgerService = new CreatorLedgerService(databaseService);
    const service = new MonetizationService(databaseService, {} as unknown as PaymentAdapterRegistry, undefined, ledgerService);

    await service.processNormalizedEvent(
      {
        provider: 'STRIPE',
        event: 'dispute.won',
        creator_id: 'creator-1',
        amount_cents: 10000,
        currency: 'USD',
        provider_transfer_id: 'dp_1',
        timestamp: '2026-12-16T00:00:00.000Z',
      },
      { inboxEventId: 'inbox-1', providerEventId: 'evt_dp_won_1' }
    );

    expect(insertedLedger).toHaveLength(1);
    expect(insertedLedger[0].entry_type).toBe('DISPUTE_RELEASE');
    expect(insertedLedger[0].original_entry_id).toBe('hold-entry-1');
    expect(insertedLedger[0].amount_minor_units).toBe(8500);
  });

  it('aligns getCreatorLedgerSummary pending_payout_cents with migration 016 creator_payout_requests without double-subtracting PAYOUT_RESERVE', async () => {
    const db = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'creator_ledger_entries') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'e1',
                      creator_id: 'creator-1',
                      currency: 'USD',
                      amount_minor_units: 10000,
                      gross_amount_minor_units: 11765,
                      platform_fee_minor_units: 1765,
                      entry_type: 'COURSE_EARNING',
                      settlement_eligible_at: '2026-01-01T00:00:00.000Z',
                      created_at: '2026-01-01T00:00:00.000Z',
                    },
                    {
                      id: 'e2',
                      creator_id: 'creator-1',
                      currency: 'USD',
                      amount_minor_units: -4000,
                      gross_amount_minor_units: 0,
                      platform_fee_minor_units: 0,
                      entry_type: 'PAYOUT_RESERVE',
                      settlement_eligible_at: '2026-01-02T00:00:00.000Z',
                      created_at: '2026-01-02T00:00:00.000Z',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'creator_payout_records') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          };
        }
        if (table === 'creator_payout_requests') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [
                  { currency: 'USD', amount_minor_units: 4000, status: 'PENDING_REVIEW' },
                ],
                error: null,
              }),
            }),
          };
        }
        return { select: vi.fn().mockReturnThis() };
      }),
    };

    const ledgerService = new CreatorLedgerService({
      getAdminClient: () => db,
      getClient: () => db,
    } as unknown as DatabaseService);

    const summary = await ledgerService.getCreatorLedgerSummary('creator-1', {
      asOf: new Date('2026-12-16T00:00:00.000Z'),
    });

    expect(summary.available_balance_cents).toBe(6000);
    expect(summary.pending_payout_cents).toBe(4000);
  });
});
