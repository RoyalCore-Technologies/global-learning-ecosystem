import { describe, it, expect, vi } from 'vitest';
import { LedgerReconciliationService } from './ledger-reconciliation.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';

function createMockReconciliationDb(params: {
  transactions: any[];
  ledgerEntries: any[];
}) {
  const audits: any[] = [];
  const client: any = {
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'payment_transactions') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: params.transactions, error: null }),
          }),
        };
      }
      if (table === 'creator_ledger_entries') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Array<{ col: string; val: any }> = [];
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters.push({ col, val });
                return chain;
              }),
              order: vi.fn().mockImplementation(async () => {
                let rows = [...params.ledgerEntries];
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
      if (table === 'system_audit_logs') {
        return {
          insert: vi.fn().mockImplementation(async (entry: any) => {
            audits.push(entry);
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

  return { audits, databaseService };
}

describe('LedgerReconciliationService (P2.3 Non-Destructive Audit & Discrepancy Detection)', () => {
  it('returns CLEAN report across USD and INR when all transactions and 85/15 ledger entries reconcile', async () => {
    const { audits, databaseService } = createMockReconciliationDb({
      transactions: [
        {
          id: 'tx-usd-1',
          user_id: 'buyer-1',
          provider: 'STRIPE',
          provider_transaction_id: 'pi_usd_1',
          amount_cents: 10000,
          currency: 'USD',
          status: 'SUCCEEDED',
          metadata: { creator_id: 'creator-1' },
          created_at: '2026-12-01T00:00:00Z',
        },
        {
          id: 'tx-inr-1',
          user_id: 'buyer-2',
          provider: 'RAZORPAY',
          provider_transaction_id: 'pay_inr_1',
          amount_cents: 50000,
          currency: 'INR',
          status: 'SUCCEEDED',
          metadata: { creator_id: 'creator-1' },
          created_at: '2026-12-01T01:00:00Z',
        },
      ],
      ledgerEntries: [
        {
          id: 'led-1',
          creator_id: 'creator-1',
          currency: 'USD',
          amount_minor_units: 8500,
          gross_amount_minor_units: 10000,
          platform_fee_minor_units: 1500,
          entry_type: 'EARNING_CREDIT',
          source_transaction_id: 'tx-usd-1',
          created_at: '2026-12-01T00:00:05Z',
          settlement_eligible_at: '2026-12-08T00:00:05Z',
        },
        {
          id: 'led-2',
          creator_id: 'creator-1',
          currency: 'INR',
          amount_minor_units: 42500,
          gross_amount_minor_units: 50000,
          platform_fee_minor_units: 7500,
          entry_type: 'EARNING_CREDIT',
          source_transaction_id: 'tx-inr-1',
          created_at: '2026-12-01T01:00:05Z',
          settlement_eligible_at: '2026-12-08T01:00:05Z',
        },
      ],
    });

    const ledgerService = new CreatorLedgerService(databaseService);
    const reconciliation = new LedgerReconciliationService(databaseService, ledgerService);

    const report = await reconciliation.reconcileCreatorLedger({ actorAdminId: 'admin-1' });
    expect(report.status).toBe('CLEAN');
    expect(report.discrepancy_count).toBe(0);
    expect(report.summaries_by_currency).toHaveLength(2);
    expect(report.summaries_by_currency.find((s) => s.currency === 'USD')?.expected_creator_net_minor_units).toBe(8500);
    expect(report.summaries_by_currency.find((s) => s.currency === 'INR')?.actual_creator_net_minor_units).toBe(42500);
    expect(audits).toHaveLength(1);
    expect(audits[0].action).toBe('LEDGER_RECONCILIATION_RUN');
  });

  it('detects missing, duplicate, split mismatch, refund mismatch, currency mismatch, hold mismatch & negative balances', async () => {
    const { databaseService } = createMockReconciliationDb({
      transactions: [
        {
          id: 'tx-missing',
          user_id: 'buyer-1',
          provider: 'STRIPE',
          provider_transaction_id: 'pi_miss',
          amount_cents: 10000,
          currency: 'USD',
          status: 'SUCCEEDED',
          metadata: { creator_id: 'creator-1' },
          created_at: '2026-12-01T00:00:00Z',
        },
        {
          id: 'tx-dup',
          user_id: 'buyer-2',
          provider: 'STRIPE',
          provider_transaction_id: 'pi_dup',
          amount_cents: 10000,
          currency: 'USD',
          status: 'SUCCEEDED',
          metadata: { creator_id: 'creator-1' },
          created_at: '2026-12-01T00:00:00Z',
        },
        {
          id: 'tx-refund-miss',
          user_id: 'buyer-3',
          provider: 'STRIPE',
          provider_transaction_id: 're_miss',
          amount_cents: 10000,
          currency: 'USD',
          status: 'REFUNDED',
          metadata: { creator_id: 'creator-1' },
          created_at: '2026-12-02T00:00:00Z',
        },
      ],
      ledgerEntries: [
        {
          id: 'led-dup-1',
          creator_id: 'creator-1',
          currency: 'EUR',
          amount_minor_units: 9000,
          gross_amount_minor_units: 10000,
          platform_fee_minor_units: 1000,
          entry_type: 'EARNING_CREDIT',
          source_transaction_id: 'tx-dup',
          created_at: '2026-12-01T00:01:00Z',
          settlement_eligible_at: '2026-11-29T00:00:00Z',
        },
        {
          id: 'led-dup-2',
          creator_id: 'creator-1',
          currency: 'USD',
          amount_minor_units: 8500,
          gross_amount_minor_units: 10000,
          platform_fee_minor_units: 1500,
          entry_type: 'EARNING_CREDIT',
          source_transaction_id: 'tx-dup',
          created_at: '2026-12-01T00:01:05Z',
          settlement_eligible_at: '2026-12-08T00:01:05Z',
        },
        {
          id: 'led-neg-loss',
          creator_id: 'creator-2',
          currency: 'INR',
          amount_minor_units: -5000,
          gross_amount_minor_units: 0,
          platform_fee_minor_units: 0,
          entry_type: 'DISPUTE_LOSS',
          source_transaction_id: null,
          created_at: '2026-12-02T00:00:00Z',
          settlement_eligible_at: '2026-12-02T00:00:00Z',
        },
      ],
    });

    const ledgerService = new CreatorLedgerService(databaseService);
    const reconciliation = new LedgerReconciliationService(databaseService, ledgerService);

    const report = await reconciliation.reconcileCreatorLedger();
    expect(report.status).toBe('DISCREPANCIES_FOUND');

    const types = new Set(report.discrepancies.map((d) => d.type));
    expect(types.has('MISSING_LEDGER_ENTRY')).toBe(true);
    expect(types.has('DUPLICATE_LEDGER_ENTRY')).toBe(true);
    expect(types.has('CURRENCY_MISMATCH')).toBe(true);
    expect(types.has('INVALID_REVENUE_SPLIT')).toBe(true);
    expect(types.has('SETTLEMENT_HOLD_INCONSISTENCY')).toBe(true);
    expect(types.has('REFUND_REVERSAL_MISMATCH')).toBe(true);
    expect(types.has('NEGATIVE_CREATOR_BALANCE')).toBe(true);
  });
});
