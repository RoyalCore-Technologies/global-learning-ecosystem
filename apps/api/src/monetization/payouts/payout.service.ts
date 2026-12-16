import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreatorPayoutAuditEventRecord,
  CreatorPayoutRequestRecord,
  PayoutDispatchResult,
  PayoutEligibilityAssessment,
  PayoutOnboardingState,
  PayoutProviderCode,
  PayoutProviderWebhookUpdate,
  PayoutRequestStatus,
} from '@platform/types';
import { DatabaseService } from '../../database/database.service.js';
import { CreatorEligibilityService } from '../../creator-eligibility/creator-eligibility.service.js';
import { CreatorLedgerService } from '../creator-ledger.service.js';
import { PayoutPolicyService } from './payout-policy.service.js';
import {
  type PayoutProviderAdapter,
  RazorpayRouteStubPayoutProvider,
  StripeConnectStubPayoutProvider,
  UnconfiguredPayoutProvider,
} from './payout-provider.interface.js';
import {
  SIMULATION_DISCLAIMER,
  SimulatedTestPayoutProvider,
} from './simulated-payout.provider.js';

const PRODUCTION_ALLOWED_PROVIDERS: ReadonlySet<PayoutProviderCode> = new Set([
  'UNCONFIGURED',
  'STRIPE_CONNECT_STUB',
  'RAZORPAY_ROUTE_STUB',
]);

const VALID_TRANSITIONS: Record<PayoutRequestStatus, readonly PayoutRequestStatus[]> = {
  INELIGIBLE: [],
  DRAFT: ['PENDING_REVIEW', 'CANCELLED'],
  PENDING_REVIEW: ['APPROVED', 'CANCELLED', 'FAILED'],
  APPROVED: ['PROVIDER_PENDING', 'CANCELLED', 'FAILED'],
  PROVIDER_PENDING: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
};

@Injectable()
export class PayoutService {
  private readonly logger = new Logger(PayoutService.name);
  private readonly productionProviders: Map<PayoutProviderCode, PayoutProviderAdapter>;

  constructor(
    @Inject(DatabaseService) private readonly databaseService: DatabaseService,
    @Inject(CreatorEligibilityService) private readonly creatorEligibilityService: CreatorEligibilityService,
    @Inject(CreatorLedgerService) private readonly creatorLedgerService: CreatorLedgerService,
    @Inject(PayoutPolicyService) private readonly payoutPolicyService: PayoutPolicyService,
    @Inject(UnconfiguredPayoutProvider) private readonly unconfiguredProvider: UnconfiguredPayoutProvider,
    @Inject(StripeConnectStubPayoutProvider) private readonly stripeStubProvider: StripeConnectStubPayoutProvider,
    @Inject(RazorpayRouteStubPayoutProvider) private readonly razorpayStubProvider: RazorpayRouteStubPayoutProvider,
    @Inject(SimulatedTestPayoutProvider) private readonly simulatedProvider: SimulatedTestPayoutProvider
  ) {
    this.productionProviders = new Map<PayoutProviderCode, PayoutProviderAdapter>([
      ['UNCONFIGURED', this.unconfiguredProvider],
      ['STRIPE_CONNECT_STUB', this.stripeStubProvider],
      ['RAZORPAY_ROUTE_STUB', this.razorpayStubProvider],
    ]);
  }

  getValidNextStates(status: PayoutRequestStatus): readonly PayoutRequestStatus[] {
    return VALID_TRANSITIONS[status] || [];
  }

  private resolveProductionProvider(providerCode: PayoutProviderCode): PayoutProviderAdapter {
    if (providerCode === 'SIMULATED_TEST_PAYOUT' || !PRODUCTION_ALLOWED_PROVIDERS.has(providerCode)) {
      throw new ForbiddenException(
        'Security Violation: Simulated or unknown payout provider cannot be selected for production payouts.'
      );
    }
    return this.productionProviders.get(providerCode) || this.unconfiguredProvider;
  }

  async getProviderOnboardingState(
    creatorId: string,
    providerCode: PayoutProviderCode = 'UNCONFIGURED'
  ): Promise<PayoutOnboardingState> {
    const adapter = this.resolveProductionProvider(providerCode);
    const defaultState = await adapter.getOnboardingState(creatorId);

    const db = this.databaseService.getAdminClient();
    const { data: row } = await db
      .from('creator_payout_provider_accounts')
      .select('*')
      .eq('creator_id', creatorId)
      .eq('provider_code', providerCode)
      .maybeSingle();

    if (!row) {
      return defaultState;
    }

    return {
      creatorId,
      providerCode: row.provider_code,
      onboardingStatus: row.onboarding_status,
      // Real payouts stay false until both DB record & adapter confirm live activation.
      payoutsEnabled: Boolean(row.payouts_enabled) && adapter.getCapabilities().liveDisbursementEnabled,
      isSimulation: false,
      requirementsPending: Array.isArray(row.requirements_pending)
        ? row.requirements_pending
        : defaultState.requirementsPending,
      externalAccountRef: row.external_account_ref || null,
    };
  }

  async assessEligibility(
    creatorId: string,
    options?: {
      currency?: string;
      amountMinorUnits?: number;
      providerCode?: PayoutProviderCode;
    }
  ): Promise<PayoutEligibilityAssessment> {
    const currency = this.creatorLedgerService.normalizeCurrency(options?.currency || 'USD');
    const limits = this.payoutPolicyService.getLimitsForCurrency(currency);
    const requestedAmount =
      options?.amountMinorUnits !== undefined ? options.amountMinorUnits : null;
    const providerCode = options?.providerCode || 'UNCONFIGURED';

    const [eligibility, summary, onboardingState] = await Promise.all([
      this.creatorEligibilityService.evaluateUserEligibility(creatorId),
      this.creatorLedgerService.getCreatorLedgerSummary(creatorId),
      this.getProviderOnboardingState(creatorId, providerCode),
    ]);

    const currencyBucket = (summary.balances_by_currency || []).find((b) => b.currency === currency);
    const available = currencyBucket ? currencyBucket.available_balance_minor_units : 0;
    const pendingSettlement = currencyBucket ? currencyBucket.pending_settlement_minor_units : 0;
    const held = currencyBucket ? currencyBucket.held_minor_units : 0;

    const blocking = new Set<string>(eligibility.restriction_codes);

    if (!eligibility.can_publish_paid_courses || !eligibility.can_access_monetization_earnings) {
      blocking.add('CREATOR_NOT_VERIFIED_ADULT');
    }

    if (available < 0) {
      blocking.add('NEGATIVE_LEDGER_BALANCE');
    } else if (available <= 0) {
      blocking.add('INSUFFICIENT_AVAILABLE_BALANCE');
    } else if (requestedAmount !== null && available < requestedAmount) {
      blocking.add('INSUFFICIENT_AVAILABLE_BALANCE');
    }

    if (requestedAmount !== null) {
      if (!Number.isInteger(requestedAmount) || requestedAmount <= 0) {
        blocking.add('INVALID_PAYOUT_AMOUNT');
      } else if (requestedAmount < limits.min_minor_units) {
        blocking.add('BELOW_CURRENCY_MINIMUM_POLICY');
      } else if (requestedAmount > limits.max_minor_units) {
        blocking.add('EXCEEDS_CURRENCY_MAXIMUM_POLICY');
      }
    } else if (available > 0 && available < limits.min_minor_units) {
      blocking.add('BELOW_CURRENCY_MINIMUM_POLICY');
    }

    const canReserve =
      eligibility.can_publish_paid_courses &&
      available > 0 &&
      (requestedAmount !== null
        ? Number.isInteger(requestedAmount) &&
          requestedAmount >= limits.min_minor_units &&
          requestedAmount <= limits.max_minor_units &&
          available >= requestedAmount
        : available >= limits.min_minor_units);

    if (!onboardingState.payoutsEnabled || onboardingState.onboardingStatus !== 'ACTIVE') {
      blocking.add('PAYOUT_PROVIDER_NOT_ONBOARDED');
    }

    return {
      creator_id: creatorId,
      currency,
      requested_amount_minor_units: requestedAmount,
      eligible_to_reserve: canReserve,
      // Strict invariant: real payouts stay locked until onboarding and external approvals are active.
      can_receive_payouts: Boolean(
        eligibility.can_receive_payouts && onboardingState.payoutsEnabled && canReserve
      ),
      available_balance_minor_units: available,
      pending_settlement_minor_units: pendingSettlement,
      held_minor_units: held,
      policy_limits: limits,
      onboarding_state: onboardingState,
      blocking_reasons: Array.from(blocking),
    };
  }

  async createDraftRequest(
    creatorId: string,
    input: {
      currency: string;
      amount_minor_units: number;
      idempotency_key: string;
      provider_code?: PayoutProviderCode;
    }
  ): Promise<CreatorPayoutRequestRecord> {
    const providerCode: PayoutProviderCode = input.provider_code || 'UNCONFIGURED';
    this.resolveProductionProvider(providerCode);

    const currency = this.creatorLedgerService.normalizeCurrency(input.currency);
    const limits = this.payoutPolicyService.validateAmountWithinPolicy(
      currency,
      input.amount_minor_units
    );

    const idempotencyKey = (input.idempotency_key || '').trim();
    if (idempotencyKey.length < 3 || idempotencyKey.length > 120) {
      throw new BadRequestException('idempotency_key must be between 3 and 120 characters.');
    }

    const db = this.databaseService.getAdminClient();
    const { data: existingByKey } = await db
      .from('creator_payout_requests')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingByKey) {
      if (
        existingByKey.creator_id !== creatorId ||
        existingByKey.currency !== currency ||
        existingByKey.amount_minor_units !== input.amount_minor_units
      ) {
        throw new ConflictException(
          'Idempotency key already bound to different payout creator, currency, or amount.'
        );
      }
      return existingByKey as CreatorPayoutRequestRecord;
    }

    const assessment = await this.assessEligibility(creatorId, {
      currency,
      amountMinorUnits: input.amount_minor_units,
      providerCode,
    });

    const baselineBlocked =
      assessment.blocking_reasons.includes('CREATOR_NOT_VERIFIED_ADULT') ||
      assessment.blocking_reasons.includes('MINOR_AGE_RESTRICTED') ||
      assessment.blocking_reasons.includes('AGE_UNKNOWN') ||
      assessment.blocking_reasons.includes('ACCOUNT_BANNED') ||
      assessment.blocking_reasons.includes('ACCOUNT_TOMBSTONED');

    const initialStatus: PayoutRequestStatus = baselineBlocked ? 'INELIGIBLE' : 'DRAFT';
    const reconciliationReference = `recon_payout_${currency}_${idempotencyKey}`;

    const { data: created, error } = await db
      .from('creator_payout_requests')
      .insert({
        creator_id: creatorId,
        currency,
        amount_minor_units: input.amount_minor_units,
        status: initialStatus,
        idempotency_key: idempotencyKey,
        provider_code: providerCode,
        execution_mode: 'PRODUCTION',
        is_simulation: false,
        reconciliation_reference: reconciliationReference,
        eligibility_snapshot: {
          available_balance_minor_units: assessment.available_balance_minor_units,
          pending_settlement_minor_units: assessment.pending_settlement_minor_units,
          held_minor_units: assessment.held_minor_units,
          blocking_reasons: assessment.blocking_reasons,
          can_receive_payouts: assessment.can_receive_payouts,
        },
        policy_snapshot: limits,
      })
      .select('*')
      .single();

    if (error || !created) {
      if (error?.code === '23505') {
        const { data: raced } = await db
          .from('creator_payout_requests')
          .select('*')
          .eq('idempotency_key', idempotencyKey)
          .single();
        return raced as CreatorPayoutRequestRecord;
      }
      this.logger.error(`Failed creating payout draft: ${error?.message}`);
      throw new InternalServerErrorException('Failed to create payout request draft.');
    }

    await db.from('creator_payout_audit_events').insert({
      payout_request_id: created.id,
      creator_id: creatorId,
      from_status: null,
      to_status: initialStatus,
      actor_id: creatorId,
      actor_type: 'CREATOR',
      is_simulation: false,
      reason:
        initialStatus === 'INELIGIBLE'
          ? 'Payout request recorded as INELIGIBLE due to account verification/age gate'
          : 'Payout request draft initialized (funds not yet reserved)',
      metadata: {
        currency,
        amount_minor_units: input.amount_minor_units,
        provider_code: providerCode,
      },
    });

    return created as CreatorPayoutRequestRecord;
  }

  /**
   * Atomically validates creator eligibility + settled balance under a PostgreSQL
   * per-(creator, currency) advisory lock and reserves funds via PAYOUT_RESERVE.
   */
  async submitForReview(creatorId: string, requestId: string): Promise<CreatorPayoutRequestRecord> {
    await this.creatorEligibilityService.assertCanAccessMonetization(creatorId);

    const existing = await this.getRequestById(requestId);
    if (existing.creator_id !== creatorId) {
      throw new ForbiddenException('Access Denied: Cannot submit another creator payout request.');
    }
    if (existing.is_simulation) {
      throw new ForbiddenException('Simulated payout requests cannot use production submission.');
    }

    const db = this.databaseService.getAdminClient() as any;
    this.assertRpcAvailable(db, 'reserve_creator_payout_request');

    const { error } = await db.rpc('reserve_creator_payout_request', {
      p_request_id: requestId,
      p_actor_id: creatorId,
      p_now: new Date().toISOString(),
    });

    if (error) {
      this.mapRpcError(error, 'Payout reservation failed');
    }

    return this.getRequestById(requestId);
  }

  async approveRequest(
    adminUserId: string,
    requestId: string,
    reason?: string
  ): Promise<CreatorPayoutRequestRecord> {
    await this.creatorEligibilityService.assertIsActiveAdmin(adminUserId);

    const existing = await this.getRequestById(requestId);
    if (existing.creator_id === adminUserId) {
      throw new ForbiddenException(
        'Security Violation: Administrators cannot approve their own creator payout requests.'
      );
    }

    if (existing.status !== 'PENDING_REVIEW') {
      throw new BadRequestException(
        `Invalid state transition: cannot approve payout in status ${existing.status}.`
      );
    }

    const db = this.databaseService.getAdminClient() as any;
    this.assertRpcAvailable(db, 'transition_creator_payout_request');

    const { error } = await db.rpc('transition_creator_payout_request', {
      p_request_id: requestId,
      p_target_status: 'APPROVED',
      p_actor_id: adminUserId,
      p_actor_type: 'ADMIN',
      p_reason: reason?.trim() || 'Administrative payout review approved',
      p_provider_payout_reference: null,
      p_failure_code: null,
      p_now: new Date().toISOString(),
    });

    if (error) {
      this.mapRpcError(error, 'Payout approval failed');
    }

    return this.getRequestById(requestId);
  }

  async cancelRequest(
    actorUserId: string,
    requestId: string,
    options?: { asAdmin?: boolean; reason?: string }
  ): Promise<CreatorPayoutRequestRecord> {
    if (options?.asAdmin) {
      await this.creatorEligibilityService.assertIsActiveAdmin(actorUserId);
    }

    const existing = await this.getRequestById(requestId);
    if (!options?.asAdmin && existing.creator_id !== actorUserId) {
      throw new ForbiddenException('Access Denied: Cannot cancel another creator payout request.');
    }

    if (!VALID_TRANSITIONS[existing.status]?.includes('CANCELLED')) {
      throw new BadRequestException(
        `Cannot cancel payout request from status ${existing.status}.`
      );
    }

    const db = this.databaseService.getAdminClient() as any;
    this.assertRpcAvailable(db, 'transition_creator_payout_request');

    const { error } = await db.rpc('transition_creator_payout_request', {
      p_request_id: requestId,
      p_target_status: 'CANCELLED',
      p_actor_id: actorUserId,
      p_actor_type: options?.asAdmin ? 'ADMIN' : 'CREATOR',
      p_reason: options?.reason?.trim() || 'Payout request cancelled; reserved ledger balance released',
      p_provider_payout_reference: null,
      p_failure_code: null,
      p_now: new Date().toISOString(),
    });

    if (error) {
      this.mapRpcError(error, 'Payout cancellation failed');
    }

    return this.getRequestById(requestId);
  }

  /**
   * Attempts production provider dispatch after admin approval.
   * Fail-closed in P2.4: verifies onboarding & live capability, blocks real transfer,
   * transitions request to FAILED with PAYOUT_PROVIDER_NOT_ONBOARDED, and releases reserved funds.
   */
  async dispatchToProvider(
    adminUserId: string,
    requestId: string
  ): Promise<{ request: CreatorPayoutRequestRecord; dispatch: PayoutDispatchResult }> {
    await this.creatorEligibilityService.assertIsActiveAdmin(adminUserId);

    const existing = await this.getRequestById(requestId);
    if (existing.is_simulation || existing.provider_code === 'SIMULATED_TEST_PAYOUT') {
      throw new ForbiddenException(
        'Security Violation: Production dispatcher cannot execute simulation payout requests.'
      );
    }

    if (existing.status !== 'APPROVED') {
      throw new BadRequestException(
        `Payout request must be APPROVED before provider dispatch (current: ${existing.status}).`
      );
    }

    const adapter = this.resolveProductionProvider(existing.provider_code);
    const onboarding = await this.getProviderOnboardingState(existing.creator_id, existing.provider_code);

    const db = this.databaseService.getAdminClient() as any;
    this.assertRpcAvailable(db, 'transition_creator_payout_request');

    if (
      !onboarding.payoutsEnabled ||
      onboarding.onboardingStatus !== 'ACTIVE' ||
      !adapter.getCapabilities().liveDisbursementEnabled
    ) {
      const blockedDispatch: PayoutDispatchResult = {
        accepted: false,
        providerCode: existing.provider_code,
        providerPayoutReference: null,
        providerStatus: 'BLOCKED',
        isSimulation: false,
        moneyTransferred: false,
        failureCode: 'PAYOUT_PROVIDER_NOT_ONBOARDED',
        failureMessage:
          'Real payout transfers remain locked until PSP underwriting and creator onboarding are completed.',
        reconciliationReference: existing.reconciliation_reference,
      };

      const { error } = await db.rpc('transition_creator_payout_request', {
        p_request_id: requestId,
        p_target_status: 'FAILED',
        p_actor_id: adminUserId,
        p_actor_type: 'SYSTEM',
        p_reason: blockedDispatch.failureMessage,
        p_provider_payout_reference: null,
        p_failure_code: blockedDispatch.failureCode,
        p_now: new Date().toISOString(),
      });

      if (error) {
        this.mapRpcError(error, 'Fail-closed dispatch transition error');
      }

      return {
        request: await this.getRequestById(requestId),
        dispatch: blockedDispatch,
      };
    }

    const dispatch = await adapter.initiatePayout({
      payoutRequestId: existing.id,
      creatorId: existing.creator_id,
      currency: existing.currency,
      amountMinorUnits: existing.amount_minor_units,
      idempotencyKey: existing.idempotency_key,
      reconciliationReference: existing.reconciliation_reference,
      executionMode: 'PRODUCTION',
      isSimulation: false,
    });

    if (!dispatch.accepted) {
      const { error } = await db.rpc('transition_creator_payout_request', {
        p_request_id: requestId,
        p_target_status: 'FAILED',
        p_actor_id: adminUserId,
        p_actor_type: 'SYSTEM',
        p_reason: dispatch.failureMessage || 'Provider rejected payout dispatch',
        p_provider_payout_reference: dispatch.providerPayoutReference,
        p_failure_code: dispatch.failureCode || 'PROVIDER_REJECTED',
        p_now: new Date().toISOString(),
      });
      if (error) this.mapRpcError(error, 'Provider rejection transition failed');
      return { request: await this.getRequestById(requestId), dispatch };
    }

    const { error } = await db.rpc('transition_creator_payout_request', {
      p_request_id: requestId,
      p_target_status: 'PROVIDER_PENDING',
      p_actor_id: adminUserId,
      p_actor_type: 'SYSTEM',
      p_reason: 'Dispatched to onboarded payout provider',
      p_provider_payout_reference: dispatch.providerPayoutReference,
      p_failure_code: null,
      p_now: new Date().toISOString(),
    });
    if (error) this.mapRpcError(error, 'Dispatch transition failed');

    return { request: await this.getRequestById(requestId), dispatch };
  }

  /**
   * Authoritative provider webhook status reconciliation (duplicate-safe).
   * Clients/creators can NEVER call this path directly.
   */
  async handleProviderWebhookUpdate(
    update: PayoutProviderWebhookUpdate
  ): Promise<{ request: CreatorPayoutRequestRecord; duplicate: boolean }> {
    const db = this.databaseService.getAdminClient() as any;
    const { data: row, error: lookupErr } = await db
      .from('creator_payout_requests')
      .select('*')
      .eq('provider_code', update.providerCode)
      .eq('provider_payout_reference', update.providerPayoutReference)
      .maybeSingle();

    if (lookupErr || !row) {
      throw new NotFoundException(
        `No payout request matched provider reference ${update.providerPayoutReference}`
      );
    }

    if (Boolean(row.is_simulation) !== Boolean(update.isSimulation)) {
      throw new ForbiddenException(
        'Security Violation: Simulated provider event cannot update a production payout request.'
      );
    }

    if (row.status === update.outcome || ['COMPLETED', 'FAILED', 'CANCELLED'].includes(row.status)) {
      return { request: row as CreatorPayoutRequestRecord, duplicate: true };
    }

    if (row.status !== 'PROVIDER_PENDING') {
      throw new BadRequestException(
        `Invalid webhook transition: request is in ${row.status}, expected PROVIDER_PENDING.`
      );
    }

    this.assertRpcAvailable(db, 'transition_creator_payout_request');

    const { data: txRes, error } = await db.rpc('transition_creator_payout_request', {
      p_request_id: row.id,
      p_target_status: update.outcome,
      p_actor_id: null,
      p_actor_type: update.isSimulation ? 'SIMULATOR' : 'PROVIDER_WEBHOOK',
      p_reason:
        update.failureMessage ||
        `Provider webhook ${update.providerEventId} reported ${update.outcome}`,
      p_provider_payout_reference: update.providerPayoutReference,
      p_failure_code: update.failureCode || null,
      p_now: new Date().toISOString(),
    });

    if (error) {
      this.mapRpcError(error, 'Webhook payout transition failed');
    }

    return {
      request: await this.getRequestById(row.id),
      duplicate: Boolean(txRes?.duplicate),
    };
  }

  /**
   * Strictly isolated non-production simulation runner.
   * Never reserves or mutates real creator ledger entries, never updates real provider onboarding,
   * and always marks output with is_simulation: true and moneyTransferred: false.
   */
  async runIsolatedSimulation(
    adminUserId: string,
    params: {
      creatorId: string;
      currency: string;
      amountMinorUnits: number;
      idempotencyKey: string;
      simulatedOutcome?: 'SUCCEED' | 'FAIL' | 'PENDING';
    }
  ): Promise<{
    is_simulation: true;
    money_transferred: false;
    simulation_notice: string;
    request: CreatorPayoutRequestRecord;
    dispatch: PayoutDispatchResult;
  }> {
    this.simulatedProvider.assertSimulationAllowed();
    await this.creatorEligibilityService.assertIsActiveAdmin(adminUserId);
    if (params.creatorId === adminUserId) {
      throw new ForbiddenException(
        'Security Violation: Administrators cannot approve simulations for their own creator account.'
      );
    }

    const currency = this.creatorLedgerService.normalizeCurrency(params.currency);
    const limits = this.payoutPolicyService.validateAmountWithinPolicy(
      currency,
      params.amountMinorUnits
    );

    const db = this.databaseService.getAdminClient() as any;
    this.assertRpcAvailable(db, 'reserve_creator_payout_request');
    this.assertRpcAvailable(db, 'transition_creator_payout_request');

    const simIdemKey = `sim:${params.idempotencyKey.trim()}`;
    const { data: created, error: insertErr } = await db
      .from('creator_payout_requests')
      .insert({
        creator_id: params.creatorId,
        currency,
        amount_minor_units: params.amountMinorUnits,
        status: 'DRAFT',
        idempotency_key: simIdemKey,
        provider_code: 'SIMULATED_TEST_PAYOUT',
        execution_mode: 'SIMULATION',
        is_simulation: true,
        reconciliation_reference: `sim_recon_${currency}_${params.idempotencyKey.trim()}`,
        eligibility_snapshot: { simulation: true, money_transferred: false },
        policy_snapshot: limits,
      })
      .select('*')
      .single();

    if (insertErr || !created) {
      if (insertErr?.code === '23505') {
        throw new ConflictException(`Simulation idempotency_key already used: ${simIdemKey}`);
      }
      throw new InternalServerErrorException('Failed to create isolated payout simulation record.');
    }

    const nowIso = new Date().toISOString();

    const { error: resErr } = await db.rpc('reserve_creator_payout_request', {
      p_request_id: created.id,
      p_actor_id: params.creatorId,
      p_now: nowIso,
    });
    if (resErr) this.mapRpcError(resErr, 'Simulation submission failed');

    const { error: appErr } = await db.rpc('transition_creator_payout_request', {
      p_request_id: created.id,
      p_target_status: 'APPROVED',
      p_actor_id: adminUserId,
      p_actor_type: 'ADMIN',
      p_reason: '[SIMULATION] Simulated admin review approved',
      p_provider_payout_reference: null,
      p_failure_code: null,
      p_now: nowIso,
    });
    if (appErr) this.mapRpcError(appErr, 'Simulation approval failed');

    const dispatch = await this.simulatedProvider.initiatePayout({
      payoutRequestId: created.id,
      creatorId: params.creatorId,
      currency,
      amountMinorUnits: params.amountMinorUnits,
      idempotencyKey: simIdemKey,
      reconciliationReference: created.reconciliation_reference,
      executionMode: 'SIMULATION',
      isSimulation: true,
      simulatedOutcome: params.simulatedOutcome || 'SUCCEED',
    });

    await db.rpc('transition_creator_payout_request', {
      p_request_id: created.id,
      p_target_status: 'PROVIDER_PENDING',
      p_actor_id: null,
      p_actor_type: 'SIMULATOR',
      p_reason: SIMULATION_DISCLAIMER,
      p_provider_payout_reference: dispatch.providerPayoutReference,
      p_failure_code: null,
      p_now: nowIso,
    });

    if (dispatch.providerStatus === 'COMPLETED' || dispatch.providerStatus === 'FAILED') {
      await db.rpc('transition_creator_payout_request', {
        p_request_id: created.id,
        p_target_status: dispatch.providerStatus,
        p_actor_id: null,
        p_actor_type: 'SIMULATOR',
        p_reason: dispatch.failureMessage || SIMULATION_DISCLAIMER,
        p_provider_payout_reference: dispatch.providerPayoutReference,
        p_failure_code: dispatch.failureCode || null,
        p_now: nowIso,
      });
    }

    return {
      is_simulation: true,
      money_transferred: false,
      simulation_notice: SIMULATION_DISCLAIMER,
      request: await this.getRequestById(created.id),
      dispatch,
    };
  }

  async listCreatorRequests(creatorId: string): Promise<{
    requests: CreatorPayoutRequestRecord[];
    audit_events: CreatorPayoutAuditEventRecord[];
  }> {
    const db = this.databaseService.getAdminClient();
    const [reqRes, auditRes] = await Promise.all([
      db
        .from('creator_payout_requests')
        .select('*')
        .eq('creator_id', creatorId)
        .order('created_at', { ascending: false }),
      db
        .from('creator_payout_audit_events')
        .select('*')
        .eq('creator_id', creatorId)
        .order('created_at', { ascending: false }),
    ]);

    if (reqRes.error || auditRes.error) {
      throw new InternalServerErrorException('Failed to load creator payout history.');
    }

    return {
      requests: (reqRes.data || []) as CreatorPayoutRequestRecord[],
      audit_events: (auditRes.data || []) as CreatorPayoutAuditEventRecord[],
    };
  }

  async listAllRequestsForAdmin(
    adminUserId: string,
    filters?: { creatorId?: string; status?: string; includeSimulations?: boolean }
  ): Promise<CreatorPayoutRequestRecord[]> {
    await this.creatorEligibilityService.assertIsActiveAdmin(adminUserId);
    const db = this.databaseService.getAdminClient();
    let q = db
      .from('creator_payout_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (filters?.creatorId) q = q.eq('creator_id', filters.creatorId);
    if (filters?.status) q = q.eq('status', filters.status);
    if (filters?.includeSimulations === false) q = q.eq('is_simulation', false);

    const { data, error } = await q;
    if (error) {
      throw new InternalServerErrorException('Failed to query payout requests.');
    }
    return (data || []) as CreatorPayoutRequestRecord[];
  }

  async getRequestById(requestId: string): Promise<CreatorPayoutRequestRecord> {
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db
      .from('creator_payout_requests')
      .select('*')
      .eq('id', requestId)
      .maybeSingle();

    if (error || !data) {
      throw new NotFoundException(`Payout request not found: ${requestId}`);
    }
    return data as CreatorPayoutRequestRecord;
  }

  private assertRpcAvailable(db: any, rpcName: string): void {
    if (typeof db?.rpc !== 'function') {
      throw new InternalServerErrorException(
        `Required atomic database RPC ${rpcName} is unavailable; failing closed.`
      );
    }
  }

  private mapRpcError(error: { code?: string; message?: string }, fallbackPrefix: string): never {
    const code = error.code || 'unknown';
    const message = error.message || fallbackPrefix;
    this.logger.warn(`${fallbackPrefix} (code=${code}): ${message}`);

    if (code === '42501') {
      throw new ForbiddenException(message);
    }
    if (code === '22000') {
      throw new BadRequestException(message);
    }
    throw new InternalServerErrorException(`${fallbackPrefix}: ${message}`);
  }
}
