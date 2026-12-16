import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  PLATFORM_REVENUE_SPLIT,
  type CreatorEarningsSummary,
  type CreatorLedgerEntry,
  type CreatorLedgerEntryType,
  type CreatorPayoutRecord,
  type CurrencyEarningsBreakdown,
} from '@platform/types';
import { DatabaseService } from '../database/database.service.js';

export const DEFAULT_SETTLEMENT_HOLD_DAYS = 7;

export interface RecordEarningInput {
  creatorId: string;
  currency: string;
  grossMinorUnits: number;
  idempotencyKey: string;
  sourceTransactionId?: string | null;
  sourceWebhookEventId?: string | null;
  holdDays?: number;
  settlementEligibleAt?: string;
  metadata?: Record<string, unknown>;
}

export interface RecordRefundInput {
  creatorId: string;
  currency: string;
  refundGrossMinorUnits: number;
  idempotencyKey: string;
  sourceTransactionId?: string | null;
  sourceWebhookEventId?: string | null;
  originalEntryId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface RecordDisputeHoldInput {
  creatorId: string;
  currency: string;
  disputedNetMinorUnits: number;
  idempotencyKey: string;
  sourceTransactionId?: string | null;
  sourceWebhookEventId?: string | null;
  originalEntryId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface ResolveDisputeInput {
  creatorId: string;
  currency: string;
  holdEntryId?: string | null;
  amountNetMinorUnits: number;
  outcome: 'WON' | 'LOST';
  idempotencyKeyPrefix: string;
  sourceTransactionId?: string | null;
  sourceWebhookEventId?: string | null;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class CreatorLedgerService {
  private readonly logger = new Logger(CreatorLedgerService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  getConfiguredHoldDays(): number {
    const raw = process.env.CREATOR_SETTLEMENT_HOLD_DAYS;
    if (!raw) return DEFAULT_SETTLEMENT_HOLD_DAYS;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed) || parsed < 0) return DEFAULT_SETTLEMENT_HOLD_DAYS;
    return Math.min(parsed, 90);
  }

  /**
   * Computes exact integer minor-unit 85/15 platform revenue split with zero float drift.
   */
  calculateRevenueSplit(grossMinorUnits: number): {
    grossMinorUnits: number;
    platformFeeMinorUnits: number;
    creatorNetMinorUnits: number;
  } {
    if (!Number.isInteger(grossMinorUnits) || grossMinorUnits <= 0) {
      throw new BadRequestException('Transaction gross amount must be a positive integer in minor units.');
    }

    const platformFeeMinorUnits = Math.round(
      grossMinorUnits * PLATFORM_REVENUE_SPLIT.PLATFORM_FEE_PERCENTAGE
    );
    const creatorNetMinorUnits = grossMinorUnits - platformFeeMinorUnits;

    return {
      grossMinorUnits,
      platformFeeMinorUnits,
      creatorNetMinorUnits,
    };
  }

  normalizeCurrency(currency?: string | null): string {
    const code = (currency || 'USD').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) {
      throw new BadRequestException(`Invalid ISO-4217 currency code: ${currency}`);
    }
    return code;
  }

  async recordEarningCredit(input: RecordEarningInput): Promise<{
    entryId: string | null;
    duplicate: boolean;
  }> {
    const currency = this.normalizeCurrency(input.currency);
    const split = this.calculateRevenueSplit(input.grossMinorUnits);
    const holdDays =
      input.holdDays !== undefined ? Math.max(0, Math.min(Math.trunc(input.holdDays), 90)) : this.getConfiguredHoldDays();

    const settlementEligibleAt =
      input.settlementEligibleAt ||
      new Date(Date.now() + holdDays * 24 * 60 * 60 * 1000).toISOString();

    return this.insertLedgerEntryIdempotent({
      creator_id: input.creatorId,
      currency,
      amount_minor_units: split.creatorNetMinorUnits,
      gross_amount_minor_units: split.grossMinorUnits,
      platform_fee_minor_units: split.platformFeeMinorUnits,
      entry_type: 'EARNING_CREDIT',
      source_transaction_id: input.sourceTransactionId || null,
      source_webhook_event_id: input.sourceWebhookEventId || null,
      original_entry_id: null,
      idempotency_key: input.idempotencyKey,
      settlement_eligible_at: settlementEligibleAt,
      metadata: input.metadata || {},
    });
  }

  async recordRefundReversal(input: RecordRefundInput): Promise<{
    entryId: string | null;
    duplicate: boolean;
  }> {
    const currency = this.normalizeCurrency(input.currency);
    const split = this.calculateRevenueSplit(input.refundGrossMinorUnits);

    return this.insertLedgerEntryIdempotent({
      creator_id: input.creatorId,
      currency,
      amount_minor_units: -split.creatorNetMinorUnits,
      gross_amount_minor_units: -split.grossMinorUnits,
      platform_fee_minor_units: -split.platformFeeMinorUnits,
      entry_type: 'REFUND_REVERSAL',
      source_transaction_id: input.sourceTransactionId || null,
      source_webhook_event_id: input.sourceWebhookEventId || null,
      original_entry_id: input.originalEntryId || null,
      idempotency_key: input.idempotencyKey,
      settlement_eligible_at: new Date().toISOString(),
      metadata: input.metadata || {},
    });
  }

  async recordDisputeHold(input: RecordDisputeHoldInput): Promise<{
    entryId: string | null;
    duplicate: boolean;
  }> {
    if (!Number.isInteger(input.disputedNetMinorUnits) || input.disputedNetMinorUnits <= 0) {
      throw new BadRequestException('Dispute hold amount must be a positive integer in minor units.');
    }

    const currency = this.normalizeCurrency(input.currency);
    return this.insertLedgerEntryIdempotent({
      creator_id: input.creatorId,
      currency,
      amount_minor_units: -input.disputedNetMinorUnits,
      gross_amount_minor_units: 0,
      platform_fee_minor_units: 0,
      entry_type: 'DISPUTE_HOLD',
      source_transaction_id: input.sourceTransactionId || null,
      source_webhook_event_id: input.sourceWebhookEventId || null,
      original_entry_id: input.originalEntryId || null,
      idempotency_key: input.idempotencyKey,
      settlement_eligible_at: new Date().toISOString(),
      metadata: input.metadata || {},
    });
  }

  async recordDisputeResolution(input: ResolveDisputeInput): Promise<void> {
    if (!Number.isInteger(input.amountNetMinorUnits) || input.amountNetMinorUnits <= 0) {
      throw new BadRequestException('Dispute resolution amount must be a positive integer in minor units.');
    }

    const currency = this.normalizeCurrency(input.currency);
    const db = this.databaseService.getAdminClient();
    const nowIso = new Date().toISOString();

    let resolvedHoldEntryId = input.holdEntryId;
    if (!resolvedHoldEntryId) {
      const { data: fallbackHold } = await db
        .from('creator_ledger_entries')
        .select('id')
        .eq('creator_id', input.creatorId)
        .eq('currency', currency)
        .eq('entry_type', 'DISPUTE_HOLD')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      resolvedHoldEntryId = fallbackHold?.id;
    }

    let releaseSettlementAt = nowIso;
    if (resolvedHoldEntryId) {
      const { data: holdEntry } = await db
        .from('creator_ledger_entries')
        .select('id, creator_id, currency, original_entry_id, settlement_eligible_at')
        .eq('id', resolvedHoldEntryId)
        .maybeSingle();

      if (holdEntry) {
        if (holdEntry.creator_id !== input.creatorId || holdEntry.currency !== currency) {
          throw new ForbiddenException('Dispute release creator/currency mismatch.');
        }

        // Preserve original T+N settlement hold timestamp so dispute resolution cannot release pending funds early
        const holdTargetId = holdEntry.original_entry_id || holdEntry.id;
        if (holdEntry.original_entry_id) {
          const { data: origCredit } = await db
            .from('creator_ledger_entries')
            .select('settlement_eligible_at')
            .eq('id', holdTargetId)
            .maybeSingle();

          if (origCredit?.settlement_eligible_at && origCredit.settlement_eligible_at > releaseSettlementAt) {
            releaseSettlementAt = origCredit.settlement_eligible_at;
          }
        } else if (holdEntry.settlement_eligible_at > releaseSettlementAt) {
          releaseSettlementAt = holdEntry.settlement_eligible_at;
        }

        await this.insertLedgerEntryIdempotent({
          creator_id: input.creatorId,
          currency,
          amount_minor_units: input.amountNetMinorUnits,
          gross_amount_minor_units: 0,
          platform_fee_minor_units: 0,
          entry_type: 'DISPUTE_RELEASE',
          source_transaction_id: input.sourceTransactionId || null,
          source_webhook_event_id: input.sourceWebhookEventId || null,
          original_entry_id: resolvedHoldEntryId,
          idempotency_key: `${input.idempotencyKeyPrefix}:release`,
          settlement_eligible_at: releaseSettlementAt,
          metadata: input.metadata || {},
        });
      }
    }

    if (input.outcome === 'LOST') {
      await this.insertLedgerEntryIdempotent({
        creator_id: input.creatorId,
        currency,
        amount_minor_units: -input.amountNetMinorUnits,
        gross_amount_minor_units: 0,
        platform_fee_minor_units: 0,
        entry_type: 'DISPUTE_LOSS',
        source_transaction_id: input.sourceTransactionId || null,
        source_webhook_event_id: input.sourceWebhookEventId || null,
        original_entry_id: input.holdEntryId || null,
        idempotency_key: `${input.idempotencyKeyPrefix}:loss`,
        settlement_eligible_at: nowIso,
        metadata: input.metadata || {},
      });
    }
  }

  /**
   * Queries indexed creator ledger entries and payout records grouped strictly per currency.
   * Negative balances remain visible (never floored to zero). Pending entries stay locked until T+N.
   */
  async getCreatorLedgerSummary(
    creatorId: string,
    options?: { asOf?: Date }
  ): Promise<CreatorEarningsSummary> {
    const asOfMs = (options?.asOf ?? new Date()).getTime();
    const db = this.databaseService.getAdminClient();

    const payoutReqBuilder = db.from('creator_payout_requests');
    const payoutRequestsPromise =
      payoutReqBuilder && typeof payoutReqBuilder.select === 'function'
        ? payoutReqBuilder
            .select('currency, amount_minor_units, status')
            .eq('creator_id', creatorId)
        : Promise.resolve({ data: [], error: null });

    const [ledgerRes, payoutRes, payoutRequestsRes] = await Promise.all([
      db
        .from('creator_ledger_entries')
        .select('*')
        .eq('creator_id', creatorId)
        .order('created_at', { ascending: false }),
      db
        .from('creator_payout_records')
        .select('*')
        .eq('creator_id', creatorId)
        .order('created_at', { ascending: false }),
      payoutRequestsPromise,
    ]);

    if (ledgerRes.error) {
      this.logger.error(`Failed to query creator ledger entries: ${ledgerRes.error.message}`);
      throw new InternalServerErrorException('Failed to calculate creator earnings.');
    }

    if (payoutRes.error) {
      this.logger.error(`Failed to fetch creator payout records: ${payoutRes.error.message}`);
      throw new InternalServerErrorException('Failed to fetch payout records.');
    }

    const entries = (ledgerRes.data || []) as CreatorLedgerEntry[];
    const payoutRecords = (payoutRes.data || []) as CreatorPayoutRecord[];
    const payoutRequests = (
      payoutRequestsRes && !payoutRequestsRes.error && Array.isArray(payoutRequestsRes.data)
        ? payoutRequestsRes.data
        : []
    ) as Array<{ currency: string; amount_minor_units: number; status: string }>;

    const entriesById = new Map<string, CreatorLedgerEntry>();
    for (const entry of entries) {
      entriesById.set(entry.id, entry);
    }

    const byCurrency = new Map<
      string,
      CurrencyEarningsBreakdown & { rawDisputeHoldDelta: number }
    >();

    const getBucket = (rawCurrency?: string | null) => {
      const currency = (rawCurrency || 'USD').trim().toUpperCase();
      let existing = byCurrency.get(currency);
      if (!existing) {
        existing = {
          currency,
          gross_minor_units: 0,
          platform_fee_minor_units: 0,
          net_minor_units: 0,
          pending_settlement_minor_units: 0,
          held_minor_units: 0,
          reversed_minor_units: 0,
          available_balance_minor_units: 0,
          pending_payout_minor_units: 0,
          lifetime_paid_minor_units: 0,
          rawDisputeHoldDelta: 0,
        };
        byCurrency.set(currency, existing);
      }
      return existing;
    };

    for (const entry of entries) {
      const bucket = getBucket(entry.currency);
      const amt = Number(entry.amount_minor_units || 0);
      const gross = Number(entry.gross_amount_minor_units || 0);
      const fee = Number(entry.platform_fee_minor_units || 0);

      bucket.gross_minor_units += gross;
      bucket.platform_fee_minor_units += fee;

      if (
        entry.entry_type === 'EARNING_CREDIT' ||
        entry.entry_type === 'REFUND_REVERSAL' ||
        entry.entry_type === 'DISPUTE_LOSS' ||
        entry.entry_type === 'MANUAL_ADJUSTMENT'
      ) {
        bucket.net_minor_units += amt;
      }

      if (entry.entry_type === 'REFUND_REVERSAL' || entry.entry_type === 'DISPUTE_LOSS') {
        bucket.reversed_minor_units += -amt;
      }

      if (entry.entry_type === 'DISPUTE_HOLD' || entry.entry_type === 'DISPUTE_RELEASE') {
        bucket.rawDisputeHoldDelta += -amt;
      }

      const settlementMs = Date.parse(entry.settlement_eligible_at);
      const origEntry = entry.original_entry_id ? entriesById.get(entry.original_entry_id) : undefined;
      const origSettlementMs = origEntry ? Date.parse(origEntry.settlement_eligible_at) : NaN;

      const isPendingEarning =
        (entry.entry_type === 'EARNING_CREDIT' || entry.entry_type === 'DISPUTE_RELEASE') &&
        settlementMs > asOfMs;
      const tiedToPendingEarning =
        ['REFUND_REVERSAL', 'DISPUTE_HOLD', 'DISPUTE_RELEASE', 'DISPUTE_LOSS'].includes(
          entry.entry_type
        ) &&
        !Number.isNaN(origSettlementMs) &&
        origSettlementMs > asOfMs;

      if (isPendingEarning || tiedToPendingEarning) {
        bucket.pending_settlement_minor_units += amt;
      } else {
        bucket.available_balance_minor_units += amt;
      }
    }

    for (const payout of payoutRecords) {
      const bucket = getBucket(payout.currency);
      const amount = Number(payout.amount_cents || 0);
      if (payout.status === 'PAID') {
        bucket.lifetime_paid_minor_units += amount;
        bucket.available_balance_minor_units -= amount;
      } else if (payout.status === 'PENDING' || payout.status === 'PROCESSING') {
        bucket.pending_payout_minor_units += amount;
        bucket.available_balance_minor_units -= amount;
      }
    }

    // Migration 016 payout requests already write negative PAYOUT_RESERVE entries into creator_ledger_entries,
    // so only aggregate pending/completed totals here without double-subtracting available_balance_minor_units.
    for (const req of payoutRequests) {
      const bucket = getBucket(req.currency);
      const amount = Number(req.amount_minor_units || 0);
      if (req.status === 'COMPLETED') {
        bucket.lifetime_paid_minor_units += amount;
      } else if (
        req.status === 'PENDING_REVIEW' ||
        req.status === 'APPROVED' ||
        req.status === 'PROVIDER_PENDING'
      ) {
        bucket.pending_payout_minor_units += amount;
      }
    }

    const balancesByCurrency: CurrencyEarningsBreakdown[] = Array.from(byCurrency.values())
      .map(({ rawDisputeHoldDelta, ...rest }) => ({
        ...rest,
        held_minor_units: Math.max(0, rawDisputeHoldDelta),
      }))
      .sort((a, b) => a.currency.localeCompare(b.currency));

    const primary =
      balancesByCurrency.find((b) => b.currency === 'USD') ||
      balancesByCurrency[0] || {
        currency: 'USD',
        gross_minor_units: 0,
        platform_fee_minor_units: 0,
        net_minor_units: 0,
        pending_settlement_minor_units: 0,
        held_minor_units: 0,
        reversed_minor_units: 0,
        available_balance_minor_units: 0,
        pending_payout_minor_units: 0,
        lifetime_paid_minor_units: 0,
      };

    return {
      creator_id: creatorId,
      currency: primary.currency,
      total_gross_cents: primary.gross_minor_units,
      total_platform_fee_cents: primary.platform_fee_minor_units,
      total_net_cents: primary.net_minor_units,
      pending_settlement_cents: primary.pending_settlement_minor_units,
      held_balance_cents: primary.held_minor_units,
      reversed_amount_cents: primary.reversed_minor_units,
      available_balance_cents: primary.available_balance_minor_units,
      pending_payout_cents: primary.pending_payout_minor_units,
      lifetime_paid_cents: primary.lifetime_paid_minor_units,
      can_receive_payouts: false,
      balances_by_currency: balancesByCurrency,
      payout_records: payoutRecords,
    };
  }

  private async insertLedgerEntryIdempotent(entry: {
    creator_id: string;
    currency: string;
    amount_minor_units: number;
    gross_amount_minor_units: number;
    platform_fee_minor_units: number;
    entry_type: CreatorLedgerEntryType;
    source_transaction_id: string | null;
    source_webhook_event_id: string | null;
    original_entry_id: string | null;
    idempotency_key: string;
    settlement_eligible_at: string;
    metadata: Record<string, unknown>;
  }): Promise<{ entryId: string | null; duplicate: boolean }> {
    const db = this.databaseService.getAdminClient();

    // Pre-validate original_entry_id ownership & currency
    if (entry.original_entry_id) {
      const { data: orig } = await db
        .from('creator_ledger_entries')
        .select('id, creator_id, currency')
        .eq('id', entry.original_entry_id)
        .maybeSingle();

      if (orig && (orig.creator_id !== entry.creator_id || orig.currency !== entry.currency)) {
        throw new ForbiddenException('Compensating ledger entry must match original creator and currency.');
      }
    }

    const { data: existing } = await db
      .from('creator_ledger_entries')
      .select('id')
      .eq('idempotency_key', entry.idempotency_key)
      .maybeSingle();

    if (existing) {
      return { entryId: existing.id, duplicate: true };
    }

    const { data: inserted, error } = await db
      .from('creator_ledger_entries')
      .insert(entry)
      .select('id')
      .single();

    if (error) {
      if (error.code === '23505') {
        const { data: raced } = await db
          .from('creator_ledger_entries')
          .select('id')
          .eq('idempotency_key', entry.idempotency_key)
          .maybeSingle();
        return { entryId: raced?.id || null, duplicate: true };
      }

      this.logger.error(`Failed to insert creator ledger entry [${entry.entry_type}]: ${error.message}`);
      throw new InternalServerErrorException('Failed to record financial ledger entry.');
    }

    return { entryId: inserted.id, duplicate: false };
  }
}
