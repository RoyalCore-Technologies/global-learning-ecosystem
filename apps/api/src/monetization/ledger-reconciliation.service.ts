import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import {
  type CreatorLedgerEntry,
  type ReconciliationCurrencySummary,
  type ReconciliationDiscrepancy,
  type ReconciliationReport,
} from '@platform/types';
import { DatabaseService } from '../database/database.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';

interface PaymentTransactionAuditRow {
  id: string;
  user_id: string;
  provider: string;
  provider_transaction_id: string;
  amount_cents: number;
  currency: string;
  status: 'SUCCEEDED' | 'PENDING' | 'FAILED' | 'REFUNDED';
  metadata?: Record<string, any> | null;
  created_at: string;
}

@Injectable()
export class LedgerReconciliationService {
  private readonly logger = new Logger(LedgerReconciliationService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly creatorLedgerService: CreatorLedgerService
  ) {}

  /**
   * Non-destructive reconciliation between payment_transactions and creator_ledger_entries.
   * Never alters, deletes, or silently overwrites financial records.
   */
  async reconcileCreatorLedger(options?: {
    creatorId?: string;
    actorAdminId?: string | null;
    asOf?: Date;
  }): Promise<ReconciliationReport> {
    const db = this.databaseService.getAdminClient();
    const asOf = options?.asOf ?? new Date();
    const scopeCreatorId = options?.creatorId ?? null;

    let ledgerQuery = db
      .from('creator_ledger_entries')
      .select('*')
      .order('created_at', { ascending: true });

    if (scopeCreatorId) {
      ledgerQuery = ledgerQuery.eq('creator_id', scopeCreatorId);
    }

    const [txRes, ledgerRes] = await Promise.all([
      db.from('payment_transactions').select('*').order('created_at', { ascending: true }),
      ledgerQuery,
    ]);

    if (txRes.error) {
      this.logger.error(`Reconciliation failed reading transactions: ${txRes.error.message}`);
      throw new InternalServerErrorException('Failed to read payment transactions for reconciliation.');
    }

    if (ledgerRes.error) {
      this.logger.error(`Reconciliation failed reading creator ledger: ${ledgerRes.error.message}`);
      throw new InternalServerErrorException('Failed to read creator ledger for reconciliation.');
    }

    const allTransactions = (txRes.data || []) as PaymentTransactionAuditRow[];
    const transactions = allTransactions.filter((tx) => {
      const creatorId = tx.metadata?.creator_id;
      if (!creatorId) return false;
      return scopeCreatorId ? creatorId === scopeCreatorId : true;
    });

    const ledgerEntries = (ledgerRes.data || []) as CreatorLedgerEntry[];
    const discrepancies: ReconciliationDiscrepancy[] = [];

    const ledgerBySourceTx = new Map<string, CreatorLedgerEntry[]>();
    const ledgerById = new Map<string, CreatorLedgerEntry>();
    for (const entry of ledgerEntries) {
      ledgerById.set(entry.id, entry);
      if (entry.source_transaction_id) {
        const existing = ledgerBySourceTx.get(entry.source_transaction_id) || [];
        existing.push(entry);
        ledgerBySourceTx.set(entry.source_transaction_id, existing);
      }
    }

    const currencySummaries = new Map<string, ReconciliationCurrencySummary>();
    const getCurrencyBucket = (rawCurr?: string | null) => {
      const currency = (rawCurr || 'USD').trim().toUpperCase();
      let bucket = currencySummaries.get(currency);
      if (!bucket) {
        bucket = {
          currency,
          transactions_checked: 0,
          ledger_entries_checked: 0,
          expected_creator_net_minor_units: 0,
          actual_creator_net_minor_units: 0,
          discrepancy_count: 0,
        };
        currencySummaries.set(currency, bucket);
      }
      return bucket;
    };

    const recordDiscrepancy = (d: ReconciliationDiscrepancy) => {
      discrepancies.push(d);
      getCurrencyBucket(d.currency).discrepancy_count += 1;
    };

    // 1. Verify every creator-attributed SUCCEEDED / REFUNDED transaction against ledger entries
    for (const tx of transactions) {
      if (tx.status !== 'SUCCEEDED' && tx.status !== 'REFUNDED') continue;
      const currency = (tx.currency || 'USD').trim().toUpperCase();
      const creatorId = String(tx.metadata?.creator_id);
      const bucket = getCurrencyBucket(currency);
      bucket.transactions_checked += 1;

      const split =
        tx.amount_cents > 0
          ? this.creatorLedgerService.calculateRevenueSplit(tx.amount_cents)
          : { grossMinorUnits: 0, platformFeeMinorUnits: 0, creatorNetMinorUnits: 0 };

      if (tx.status === 'SUCCEEDED') {
        bucket.expected_creator_net_minor_units += split.creatorNetMinorUnits;
        const matched = (ledgerBySourceTx.get(tx.id) || []).filter(
          (e) => e.entry_type === 'EARNING_CREDIT'
        );

        if (matched.length === 0) {
          recordDiscrepancy({
            type: 'MISSING_LEDGER_ENTRY',
            severity: 'HIGH',
            creator_id: creatorId,
            currency,
            source_transaction_id: tx.id,
            ledger_entry_id: null,
            expected_minor_units: split.creatorNetMinorUnits,
            actual_minor_units: 0,
            message: `SUCCEEDED transaction ${tx.provider_transaction_id} has no matching EARNING_CREDIT ledger entry.`,
          });
        } else {
          if (matched.length > 1) {
            recordDiscrepancy({
              type: 'DUPLICATE_LEDGER_ENTRY',
              severity: 'HIGH',
              creator_id: creatorId,
              currency,
              source_transaction_id: tx.id,
              ledger_entry_id: matched[1].id,
              expected_minor_units: 1,
              actual_minor_units: matched.length,
              message: `SUCCEEDED transaction ${tx.provider_transaction_id} produced ${matched.length} EARNING_CREDIT rows.`,
            });
          }

          const credit = matched[0];
          if ((credit.currency || '').toUpperCase() !== currency) {
            recordDiscrepancy({
              type: 'CURRENCY_MISMATCH',
              severity: 'HIGH',
              creator_id: creatorId,
              currency,
              source_transaction_id: tx.id,
              ledger_entry_id: credit.id,
              message: `Transaction currency (${currency}) differs from ledger entry currency (${credit.currency}).`,
            });
          }

          if (
            credit.amount_minor_units !== split.creatorNetMinorUnits ||
            credit.platform_fee_minor_units !== split.platformFeeMinorUnits
          ) {
            recordDiscrepancy({
              type: 'INVALID_REVENUE_SPLIT',
              severity: 'HIGH',
              creator_id: creatorId,
              currency,
              source_transaction_id: tx.id,
              ledger_entry_id: credit.id,
              expected_minor_units: split.creatorNetMinorUnits,
              actual_minor_units: credit.amount_minor_units,
              message: `Ledger credit ${credit.amount_minor_units} violates expected 85/15 split (${split.creatorNetMinorUnits}).`,
            });
          }
        }
      } else if (tx.status === 'REFUNDED') {
        bucket.expected_creator_net_minor_units -= split.creatorNetMinorUnits;
        const matched = (ledgerBySourceTx.get(tx.id) || []).filter(
          (e) => e.entry_type === 'REFUND_REVERSAL'
        );

        if (matched.length === 0) {
          recordDiscrepancy({
            type: 'REFUND_REVERSAL_MISMATCH',
            severity: 'HIGH',
            creator_id: creatorId,
            currency,
            source_transaction_id: tx.id,
            ledger_entry_id: null,
            expected_minor_units: -split.creatorNetMinorUnits,
            actual_minor_units: 0,
            message: `REFUNDED transaction ${tx.provider_transaction_id} has no matching REFUND_REVERSAL ledger entry.`,
          });
        } else {
          if (matched.length > 1) {
            recordDiscrepancy({
              type: 'DUPLICATE_LEDGER_ENTRY',
              severity: 'HIGH',
              creator_id: creatorId,
              currency,
              source_transaction_id: tx.id,
              ledger_entry_id: matched[1].id,
              expected_minor_units: 1,
              actual_minor_units: matched.length,
              message: `REFUNDED transaction ${tx.provider_transaction_id} produced ${matched.length} REFUND_REVERSAL rows.`,
            });
          }

          const reversal = matched[0];
          if (reversal.amount_minor_units !== -split.creatorNetMinorUnits) {
            recordDiscrepancy({
              type: 'REFUND_REVERSAL_MISMATCH',
              severity: 'HIGH',
              creator_id: creatorId,
              currency,
              source_transaction_id: tx.id,
              ledger_entry_id: reversal.id,
              expected_minor_units: -split.creatorNetMinorUnits,
              actual_minor_units: reversal.amount_minor_units,
              message: `Refund reversal ${reversal.amount_minor_units} differs from expected 85% reversal (-${split.creatorNetMinorUnits}).`,
            });
          }
        }
      }
    }

    // 2. Inspect ledger invariants, dispute hold matching, settlement consistency & per-(creator,currency) balances
    const creatorCurrencyNet = new Map<string, number>();
    const holdNetByOrig = new Map<string, number>();

    for (const entry of ledgerEntries) {
      const currency = (entry.currency || 'USD').trim().toUpperCase();
      const bucket = getCurrencyBucket(currency);
      bucket.ledger_entries_checked += 1;

      if (
        ['EARNING_CREDIT', 'REFUND_REVERSAL', 'DISPUTE_LOSS', 'MANUAL_ADJUSTMENT'].includes(
          entry.entry_type
        )
      ) {
        bucket.actual_creator_net_minor_units += Number(entry.amount_minor_units || 0);
      }

      if (
        entry.entry_type === 'EARNING_CREDIT' &&
        entry.amount_minor_units + entry.platform_fee_minor_units !== entry.gross_amount_minor_units
      ) {
        recordDiscrepancy({
          type: 'INVALID_REVENUE_SPLIT',
          severity: 'HIGH',
          creator_id: entry.creator_id,
          currency,
          source_transaction_id: entry.source_transaction_id,
          ledger_entry_id: entry.id,
          expected_minor_units: entry.gross_amount_minor_units,
          actual_minor_units: entry.amount_minor_units + entry.platform_fee_minor_units,
          message: `EARNING_CREDIT entry ${entry.id} fails gross = net + fee reconciliation.`,
        });
      }

      if (entry.entry_type === 'EARNING_CREDIT') {
        if (Date.parse(entry.settlement_eligible_at) < Date.parse(entry.created_at)) {
          recordDiscrepancy({
            type: 'SETTLEMENT_HOLD_INCONSISTENCY',
            severity: 'HIGH',
            creator_id: entry.creator_id,
            currency,
            source_transaction_id: entry.source_transaction_id,
            ledger_entry_id: entry.id,
            message: `EARNING_CREDIT ${entry.id} has settlement_eligible_at earlier than created_at.`,
          });
        }
      }

      if (entry.entry_type === 'DISPUTE_HOLD' || entry.entry_type === 'DISPUTE_RELEASE') {
        const key = entry.original_entry_id || entry.source_transaction_id || entry.id;
        holdNetByOrig.set(key, (holdNetByOrig.get(key) || 0) + Number(entry.amount_minor_units || 0));

        if (entry.original_entry_id) {
          const orig = ledgerById.get(entry.original_entry_id);
          if (orig) {
            if ((orig.currency || '').toUpperCase() !== currency) {
              recordDiscrepancy({
                type: 'CURRENCY_MISMATCH',
                severity: 'HIGH',
                creator_id: entry.creator_id,
                currency,
                source_transaction_id: entry.source_transaction_id,
                ledger_entry_id: entry.id,
                message: `Compensating entry ${entry.id} currency disagrees with original entry ${orig.id}.`,
              });
            }
            if (
              entry.entry_type === 'DISPUTE_RELEASE' &&
              Date.parse(entry.settlement_eligible_at) < Date.parse(orig.settlement_eligible_at)
            ) {
              recordDiscrepancy({
                type: 'SETTLEMENT_HOLD_INCONSISTENCY',
                severity: 'HIGH',
                creator_id: entry.creator_id,
                currency,
                source_transaction_id: entry.source_transaction_id,
                ledger_entry_id: entry.id,
                message: `DISPUTE_RELEASE ${entry.id} releases earlier than original hold ${orig.id}.`,
              });
            }
          }
        }
      }

      const ccKey = `${entry.creator_id}::${currency}`;
      creatorCurrencyNet.set(
        ccKey,
        (creatorCurrencyNet.get(ccKey) || 0) + Number(entry.amount_minor_units || 0)
      );
    }

    for (const [holdKey, delta] of holdNetByOrig.entries()) {
      if (delta > 0) {
        const sample = ledgerEntries.find(
          (e) => (e.original_entry_id || e.source_transaction_id || e.id) === holdKey
        );
        recordDiscrepancy({
          type: 'DISPUTE_HOLD_MISMATCH',
          severity: 'MEDIUM',
          creator_id: sample?.creator_id || null,
          currency: (sample?.currency || 'USD').toUpperCase(),
          source_transaction_id: sample?.source_transaction_id || null,
          ledger_entry_id: sample?.id || null,
          expected_minor_units: 0,
          actual_minor_units: delta,
          message: `Dispute releases exceed dispute holds by ${delta} minor units for reference ${holdKey}.`,
        });
      }
    }

    for (const [ccKey, balance] of creatorCurrencyNet.entries()) {
      if (balance < 0) {
        const [creatorId, currency] = ccKey.split('::');
        recordDiscrepancy({
          type: 'NEGATIVE_CREATOR_BALANCE',
          severity: 'MEDIUM',
          creator_id: creatorId,
          currency,
          source_transaction_id: null,
          ledger_entry_id: null,
          expected_minor_units: 0,
          actual_minor_units: balance,
          message: `Creator ${creatorId} holds negative ${currency} ledger balance (${balance} minor units) requiring treasury review.`,
        });
      }
    }

    const summariesByCurrency = Array.from(currencySummaries.values()).sort((a, b) =>
      a.currency.localeCompare(b.currency)
    );

    const report: ReconciliationReport = {
      generated_at: asOf.toISOString(),
      scope_creator_id: scopeCreatorId,
      status: discrepancies.length === 0 ? 'CLEAN' : 'DISCREPANCIES_FOUND',
      total_transactions_checked: transactions.length,
      total_ledger_entries_checked: ledgerEntries.length,
      discrepancy_count: discrepancies.length,
      summaries_by_currency: summariesByCurrency,
      discrepancies,
    };

    try {
      await db.from('system_audit_logs').insert({
        actor_id: options?.actorAdminId || null,
        action: 'LEDGER_RECONCILIATION_RUN',
        entity_type: 'CREATOR_LEDGER',
        entity_id: scopeCreatorId,
        metadata: {
          status: report.status,
          transactions_checked: report.total_transactions_checked,
          ledger_entries_checked: report.total_ledger_entries_checked,
          discrepancy_count: report.discrepancy_count,
        },
      });
    } catch (auditErr: any) {
      this.logger.warn(`Failed to audit reconciliation run: ${auditErr.message}`);
    }

    return report;
  }
}
