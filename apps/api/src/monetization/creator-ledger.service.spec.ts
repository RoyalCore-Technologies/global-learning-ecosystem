import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CreatorLedgerService } from './creator-ledger.service.js';

function createMockLedgerDb() {
  const store: {
    creator_ledger_entries: any[];
    creator_payout_records: any[];
  } = {
    creator_ledger_entries: [],
    creator_payout_records: [],
  };

  let idSeq = 1;

  const client = {
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'creator_ledger_entries') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Array<{ col: string; val: any }> = [];
            const exec = () => {
              let rows = [...store.creator_ledger_entries];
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
                data: exec().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
                error: null,
              })),
              maybeSingle: vi.fn().mockImplementation(async () => ({
                data: exec()[0] ?? null,
                error: null,
              })),
            };
            return chain;
          }),
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockImplementation(async () => {
                const dup = store.creator_ledger_entries.find(
                  (r) => r.idempotency_key === payload.idempotency_key
                );
                if (dup) {
                  return { data: null, error: { code: '23505', message: 'duplicate key value' } };
                }
                const row = {
                  id: `led-${idSeq++}`,
                  created_at: new Date().toISOString(),
                  ...payload,
                };
                store.creator_ledger_entries.push(row);
                return { data: row, error: null };
              }),
            }),
          })),
        };
      }

      if (table === 'creator_payout_records') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Array<{ col: string; val: any }> = [];
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters.push({ col, val });
                return chain;
              }),
              order: vi.fn().mockImplementation(async () => {
                let rows = [...store.creator_payout_records];
                for (const f of filters) {
                  rows = rows.filter((r) => r[f.col] === f.val);
                }
                return { data: rows, error: null };
              }),
            };
            return chain;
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

describe('CreatorLedgerService (P2.2 Multi-Currency Immutable Ledger & Settlement)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.CREATOR_SETTLEMENT_HOLD_DAYS;
  });

  it('enforces exact integer 85/15 split and rejects floats/non-positive/invalid currencies', () => {
    const { databaseService } = createMockLedgerDb();
    const ledger = new CreatorLedgerService(databaseService);

    const split = ledger.calculateRevenueSplit(10001);
    expect(split.platformFeeMinorUnits).toBe(1500);
    expect(split.creatorNetMinorUnits).toBe(8501);
    expect(split.creatorNetMinorUnits + split.platformFeeMinorUnits).toBe(10001);

    expect(() => ledger.calculateRevenueSplit(99.5)).toThrow(BadRequestException);
    expect(() => ledger.calculateRevenueSplit(0)).toThrow(BadRequestException);
    expect(() => ledger.normalizeCurrency('EURO')).toThrow(BadRequestException);
  });

  it('keeps USD and INR separated and enforces T+N settlement holds without premature release', async () => {
    const { store, databaseService } = createMockLedgerDb();
    const ledger = new CreatorLedgerService(databaseService);

    const t0 = new Date('2026-12-01T00:00:00.000Z');
    const tPlus7 = new Date('2026-12-08T00:00:00.000Z');
    const settledPast = new Date('2026-11-20T00:00:00.000Z').toISOString();
    const pendingFuture = new Date('2026-12-10T00:00:00.000Z').toISOString();

    await ledger.recordEarningCredit({
      creatorId: 'cr-1',
      currency: 'usd',
      grossMinorUnits: 10000,
      idempotencyKey: 'usd-1',
      settlementEligibleAt: settledPast,
    });

    await ledger.recordEarningCredit({
      creatorId: 'cr-1',
      currency: 'INR',
      grossMinorUnits: 50000,
      idempotencyKey: 'inr-1',
      settlementEligibleAt: pendingFuture,
    });

    // Idempotent duplicate does NOT create a second entry
    const dup = await ledger.recordEarningCredit({
      creatorId: 'cr-1',
      currency: 'USD',
      grossMinorUnits: 10000,
      idempotencyKey: 'usd-1',
      settlementEligibleAt: settledPast,
    });
    expect(dup.duplicate).toBe(true);
    expect(store.creator_ledger_entries).toHaveLength(2);

    // At T0: USD settled (8500 available), INR still pending (42500 pending, 0 available)
    const beforeSummary = await ledger.getCreatorLedgerSummary('cr-1', { asOf: t0 });
    expect(beforeSummary.can_receive_payouts).toBe(false);
    expect(beforeSummary.balances_by_currency).toHaveLength(2);

    const inrBefore = beforeSummary.balances_by_currency!.find((b) => b.currency === 'INR')!;
    const usdBefore = beforeSummary.balances_by_currency!.find((b) => b.currency === 'USD')!;

    expect(usdBefore.available_balance_minor_units).toBe(8500);
    expect(inrBefore.pending_settlement_minor_units).toBe(42500);
    expect(inrBefore.available_balance_minor_units).toBe(0);

    // Even at T+7 (< Dec 10), INR stays pending
    const midSummary = await ledger.getCreatorLedgerSummary('cr-1', { asOf: tPlus7 });
    expect(midSummary.balances_by_currency!.find((b) => b.currency === 'INR')!.available_balance_minor_units).toBe(0);

    // After Dec 10, INR settles into available_balance_minor_units
    const afterSummary = await ledger.getCreatorLedgerSummary('cr-1', {
      asOf: new Date('2026-12-11T00:00:00.000Z'),
    });
    expect(afterSummary.balances_by_currency!.find((b) => b.currency === 'INR')!.available_balance_minor_units).toBe(
      42500
    );
  });

  it('tracks dispute holds, dispute outcomes without early pending release, and negative post-payout balances', async () => {
    const { store, databaseService } = createMockLedgerDb();
    const ledger = new CreatorLedgerService(databaseService);

    const pendingAt = new Date(Date.now() + 7 * 86400_000).toISOString();
    const pastAt = new Date(Date.now() - 2 * 86400_000).toISOString();

    const settledCredit = await ledger.recordEarningCredit({
      creatorId: 'cr-2',
      currency: 'USD',
      grossMinorUnits: 10000,
      idempotencyKey: 'usd-cr2-settled',
      settlementEligibleAt: pastAt,
    });

    const pendingCredit = await ledger.recordEarningCredit({
      creatorId: 'cr-2',
      currency: 'USD',
      grossMinorUnits: 20000,
      idempotencyKey: 'usd-cr2-pending',
      settlementEligibleAt: pendingAt,
    });

    // Dispute hold on settled entry
    const holdRes = await ledger.recordDisputeHold({
      creatorId: 'cr-2',
      currency: 'USD',
      disputedNetMinorUnits: 8500,
      idempotencyKey: 'hold-cr2-1',
      originalEntryId: settledCredit.entryId,
    });

    let summary = await ledger.getCreatorLedgerSummary('cr-2');
    expect(summary.held_balance_cents).toBe(8500);
    expect(summary.available_balance_cents).toBe(0);
    expect(summary.pending_settlement_cents).toBe(17000);

    // Dispute on pending entry -> Won must preserve original T+N settlement hold!
    const pendingHold = await ledger.recordDisputeHold({
      creatorId: 'cr-2',
      currency: 'USD',
      disputedNetMinorUnits: 17000,
      idempotencyKey: 'hold-cr2-pending',
      originalEntryId: pendingCredit.entryId,
    });
    await ledger.recordDisputeResolution({
      creatorId: 'cr-2',
      currency: 'USD',
      holdEntryId: pendingHold.entryId,
      amountNetMinorUnits: 17000,
      outcome: 'WON',
      idempotencyKeyPrefix: 'res-pending-win',
    });

    summary = await ledger.getCreatorLedgerSummary('cr-2');
    // Pending 17000 did NOT leak into available early
    expect(summary.available_balance_cents).toBe(0);
    expect(summary.pending_settlement_cents).toBe(17000);

    // Settled hold LOST + previous paid payout of 8500 -> visible negative balance (-8500)
    await ledger.recordDisputeResolution({
      creatorId: 'cr-2',
      currency: 'USD',
      holdEntryId: holdRes.entryId,
      amountNetMinorUnits: 8500,
      outcome: 'LOST',
      idempotencyKeyPrefix: 'res-settled-loss',
    });
    store.creator_payout_records.push({
      id: 'po-1',
      creator_id: 'cr-2',
      amount_cents: 8500,
      currency: 'USD',
      status: 'PAID',
      created_at: pastAt,
    });

    summary = await ledger.getCreatorLedgerSummary('cr-2');
    expect(summary.held_balance_cents).toBe(0);
    expect(summary.reversed_amount_cents).toBe(8500);
    expect(summary.available_balance_cents).toBe(-8500);
    expect(summary.pending_settlement_cents).toBe(17000);
    expect(summary.can_receive_payouts).toBe(false);

    // Reject cross-creator / cross-currency compensating reference
    await expect(
      ledger.recordRefundReversal({
        creatorId: 'cr-other',
        currency: 'USD',
        refundGrossMinorUnits: 5000,
        idempotencyKey: 'bad-cross-1',
        originalEntryId: settledCredit.entryId,
      })
    ).rejects.toThrow(ForbiddenException);
  });
});
