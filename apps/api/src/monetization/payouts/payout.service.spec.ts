import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { UserRole } from '@platform/types';
import { CreatorLedgerService } from '../creator-ledger.service.js';
import { PayoutPolicyService } from './payout-policy.service.js';
import {
  RazorpayRouteStubPayoutProvider,
  StripeConnectStubPayoutProvider,
  UnconfiguredPayoutProvider,
} from './payout-provider.interface.js';
import { SimulatedTestPayoutProvider } from './simulated-payout.provider.js';
import { PayoutService } from './payout.service.js';

function createPayoutTestHarness(options?: { omitRpc?: boolean }) {
  const store = {
    requests: [] as any[],
    auditEvents: [] as any[],
    providerAccounts: [] as any[],
    creator_ledger_entries: [] as any[],
    creator_payout_records: [] as any[],
    system_audit_logs: [] as any[],
  };
  let seq = 1;
  let reserveQueue: Promise<void> = Promise.resolve();

  const client: any = {
    rpc: options?.omitRpc
      ? undefined
      : vi.fn().mockImplementation(async (fnName: string, params: any) => {
          if (fnName === 'reserve_creator_payout_request') {
            // Serialize concurrent reservations cleanly just like PostgreSQL pg_advisory_xact_lock
            let release!: () => void;
            const prev = reserveQueue;
            reserveQueue = new Promise<void>((resolve) => {
              release = resolve;
            });
            await prev;
            try {
              const req = store.requests.find((r) => r.id === params.p_request_id);
              if (!req) return { data: null, error: { code: '22000', message: 'Payout request not found' } };
              if (req.status === 'PENDING_REVIEW') {
                return { data: { success: true, duplicate: true }, error: null };
              }
              if (req.status !== 'DRAFT') {
                return {
                  data: null,
                  error: { code: '22000', message: `State Violation: cannot reserve from ${req.status}` },
                };
              }
              if (!req.is_simulation) {
                const nowMs = Date.now();
                const settledAvail = store.creator_ledger_entries
                  .filter(
                    (e) =>
                      e.creator_id === req.creator_id &&
                      e.currency === req.currency &&
                      Date.parse(e.settlement_eligible_at) <= nowMs
                  )
                  .reduce((acc, e) => acc + Number(e.amount_minor_units), 0);

                if (settledAvail <= 0 || settledAvail < req.amount_minor_units) {
                  return {
                    data: null,
                    error: {
                      code: '22000',
                      message: `Insufficient available ${req.currency} ledger balance (${settledAvail} < ${req.amount_minor_units}).`,
                    },
                  };
                }

                const reserveEntry = {
                  id: `led-res-${seq++}`,
                  creator_id: req.creator_id,
                  currency: req.currency,
                  amount_minor_units: -req.amount_minor_units,
                  gross_amount_minor_units: 0,
                  platform_fee_minor_units: 0,
                  entry_type: 'PAYOUT_RESERVE',
                  source_transaction_id: null,
                  source_webhook_event_id: null,
                  original_entry_id: null,
                  idempotency_key: `payout_reserve:${req.id}`,
                  settlement_eligible_at: params.p_now,
                  created_at: params.p_now,
                  metadata: { payout_request_id: req.id },
                };
                store.creator_ledger_entries.push(reserveEntry);
                req.reserved_ledger_entry_id = reserveEntry.id;
              }
              req.status = 'PENDING_REVIEW';
              req.updated_at = params.p_now;
              store.auditEvents.push({
                id: `aud-${seq++}`,
                payout_request_id: req.id,
                creator_id: req.creator_id,
                from_status: 'DRAFT',
                to_status: 'PENDING_REVIEW',
                actor_id: params.p_actor_id,
                actor_type: req.is_simulation ? 'SIMULATOR' : 'CREATOR',
                is_simulation: req.is_simulation,
                created_at: params.p_now,
              });
              return { data: { success: true, duplicate: false }, error: null };
            } finally {
              release();
            }
          }

          if (fnName === 'transition_creator_payout_request') {
            const req = store.requests.find((r) => r.id === params.p_request_id);
            if (!req) return { data: null, error: { code: '22000', message: 'Not found' } };
            if (req.status === params.p_target_status) {
              return { data: { success: true, duplicate: true }, error: null };
            }
            if (
              ['FAILED', 'CANCELLED'].includes(params.p_target_status) &&
              !req.is_simulation &&
              req.reserved_ledger_entry_id &&
              !req.reversal_ledger_entry_id
            ) {
              const revEntry = {
                id: `led-rev-${seq++}`,
                creator_id: req.creator_id,
                currency: req.currency,
                amount_minor_units: req.amount_minor_units,
                gross_amount_minor_units: 0,
                platform_fee_minor_units: 0,
                entry_type: 'PAYOUT_REVERSAL',
                source_transaction_id: null,
                source_webhook_event_id: null,
                original_entry_id: req.reserved_ledger_entry_id,
                idempotency_key: `payout_reversal:${req.id}`,
                settlement_eligible_at: params.p_now,
                created_at: params.p_now,
                metadata: { payout_request_id: req.id },
              };
              store.creator_ledger_entries.push(revEntry);
              req.reversal_ledger_entry_id = revEntry.id;
            }
            const fromStatus = req.status;
            req.status = params.p_target_status;
            if (params.p_target_status === 'APPROVED') {
              req.reviewed_by = params.p_actor_id;
              req.reviewed_at = params.p_now;
            }
            if (params.p_provider_payout_reference) {
              req.provider_payout_reference = params.p_provider_payout_reference;
            }
            if (params.p_failure_code) req.failure_code = params.p_failure_code;
            if (params.p_target_status === 'FAILED') req.failure_message = params.p_reason;
            req.updated_at = params.p_now;
            store.auditEvents.push({
              id: `aud-${seq++}`,
              payout_request_id: req.id,
              creator_id: req.creator_id,
              from_status: fromStatus,
              to_status: params.p_target_status,
              actor_id: params.p_actor_id,
              actor_type: params.p_actor_type,
              is_simulation: req.is_simulation,
              reason: params.p_reason,
              created_at: params.p_now,
            });
            return { data: { success: true, duplicate: false }, error: null };
          }

          return { data: null, error: { code: '42883', message: 'Unknown RPC' } };
        }),
    from: vi.fn().mockImplementation((table: string) => {
      const makeSelectChain = (rowsSource: () => any[]) => {
        const filters: Array<{ col: string; val: any }> = [];
        const exec = () =>
          rowsSource().filter((row) => filters.every((f) => row[f.col] === f.val));
        const chain: any = {
          eq: vi.fn().mockImplementation((col: string, val: any) => {
            filters.push({ col, val });
            return chain;
          }),
          order: vi.fn().mockImplementation(async () => ({ data: exec(), error: null })),
          single: vi.fn().mockImplementation(async () => ({
            data: exec()[0] ? { ...exec()[0] } : null,
            error: exec()[0] ? null : { message: 'Not found' },
          })),
          maybeSingle: vi.fn().mockImplementation(async () => ({
            data: exec()[0] ? { ...exec()[0] } : null,
            error: null,
          })),
        };
        return chain;
      };

      if (table === 'creator_payout_requests') {
        return {
          select: vi.fn().mockImplementation(() => makeSelectChain(() => store.requests)),
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockImplementation(async () => {
                if (store.requests.some((r) => r.idempotency_key === payload.idempotency_key)) {
                  return { data: null, error: { code: '23505', message: 'duplicate key' } };
                }
                const nowIso = new Date().toISOString();
                const row = {
                  id: `pr-${seq++}`,
                  reserved_ledger_entry_id: null,
                  reversal_ledger_entry_id: null,
                  provider_payout_reference: null,
                  reviewed_by: null,
                  reviewed_at: null,
                  cancelled_by: null,
                  cancelled_at: null,
                  provider_dispatched_at: null,
                  completed_at: null,
                  failed_at: null,
                  failure_code: null,
                  failure_message: null,
                  created_at: nowIso,
                  updated_at: nowIso,
                  ...payload,
                };
                store.requests.push(row);
                return { data: { ...row }, error: null };
              }),
            }),
          })),
        };
      }

      if (table === 'creator_payout_audit_events') {
        return {
          select: vi.fn().mockImplementation(() => makeSelectChain(() => store.auditEvents)),
          insert: vi.fn().mockImplementation(async (entry: any) => {
            store.auditEvents.push({ id: `aud-${seq++}`, created_at: new Date().toISOString(), ...entry });
            return { error: null };
          }),
        };
      }

      if (table === 'creator_payout_provider_accounts') {
        return {
          select: vi.fn().mockImplementation(() => makeSelectChain(() => store.providerAccounts)),
        };
      }

      if (table === 'creator_ledger_entries') {
        return {
          select: vi.fn().mockImplementation(() => makeSelectChain(() => store.creator_ledger_entries)),
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockImplementation(async () => {
                const row = { id: `led-${seq++}`, created_at: new Date().toISOString(), ...payload };
                store.creator_ledger_entries.push(row);
                return { data: row, error: null };
              }),
            }),
          })),
        };
      }

      if (table === 'creator_payout_records') {
        return {
          select: vi.fn().mockImplementation(() => makeSelectChain(() => store.creator_payout_records)),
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

  const activeAdmins = new Set(['admin-1']);
  const adultEligibleUsers = new Set(['creator-1']);

  const mockEligibility: any = {
    evaluateUserEligibility: vi.fn().mockImplementation(async (uid: string) => {
      const ok = adultEligibleUsers.has(uid);
      return {
        user_id: uid,
        age_bracket: ok ? 'ADULT' : 'TEEN',
        age_assurance_level: ok ? 'DECLARED' : 'NONE',
        role: ok ? UserRole.CREATOR : UserRole.STUDENT,
        verification_status: ok ? 'VERIFIED' : 'NONE',
        guardian_consent_status: 'NOT_APPLICABLE',
        can_author_educational_content: ok,
        can_publish_paid_courses: ok,
        can_access_monetization_earnings: ok,
        can_receive_payouts: false,
        overall_status: ok ? 'ELIGIBLE' : 'RESTRICTED_AGE',
        restriction_codes: ok ? ['PAYOUT_PROVIDER_NOT_ONBOARDED'] : ['MINOR_AGE_RESTRICTED'],
        summary_message: ok ? 'Verified adult creator' : 'Minor restricted',
      };
    }),
    assertCanAccessMonetization: vi.fn().mockImplementation(async (uid: string) => {
      if (!adultEligibleUsers.has(uid)) {
        throw new ForbiddenException('Creator monetization requires verified adult credentials.');
      }
    }),
    assertIsActiveAdmin: vi.fn().mockImplementation(async (uid: string) => {
      if (!activeAdmins.has(uid)) {
        throw new ForbiddenException('Active DB administrator required.');
      }
    }),
  };

  const ledgerService = new CreatorLedgerService(databaseService);
  const policyService = new PayoutPolicyService();
  const payoutService = new PayoutService(
    databaseService,
    mockEligibility,
    ledgerService,
    policyService,
    new UnconfiguredPayoutProvider(),
    new StripeConnectStubPayoutProvider(),
    new RazorpayRouteStubPayoutProvider(),
    new SimulatedTestPayoutProvider()
  );

  return { store, activeAdmins, adultEligibleUsers, payoutService, ledgerService };
}

describe('PayoutService (P2.4 State Machine, Reservations & Safe Simulation Isolation)', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSimFlag = process.env.PAYOUT_SIMULATION_ENABLED;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    delete process.env.PAYOUT_SIMULATION_ENABLED;
  });

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevSimFlag === undefined) delete process.env.PAYOUT_SIMULATION_ENABLED;
    else process.env.PAYOUT_SIMULATION_ENABLED = prevSimFlag;
    vi.restoreAllMocks();
  });

  it('assesses pending/held/negative/cross-currency balances fail-closed with can_receive_payouts=false', async () => {
    const { store, payoutService } = createPayoutTestHarness();
    const pastIso = new Date(Date.now() - 86400_000).toISOString();
    const futureIso = new Date(Date.now() + 5 * 86400_000).toISOString();

    store.creator_ledger_entries.push(
      {
        id: 'led-settled-usd',
        creator_id: 'creator-1',
        currency: 'USD',
        amount_minor_units: 4000,
        gross_amount_minor_units: 4706,
        platform_fee_minor_units: 706,
        entry_type: 'EARNING_CREDIT',
        settlement_eligible_at: pastIso,
        created_at: pastIso,
      },
      {
        id: 'led-pending-usd',
        creator_id: 'creator-1',
        currency: 'USD',
        amount_minor_units: 10000,
        gross_amount_minor_units: 11765,
        platform_fee_minor_units: 1765,
        entry_type: 'EARNING_CREDIT',
        settlement_eligible_at: futureIso,
        created_at: pastIso,
      },
      {
        id: 'led-held-eur',
        creator_id: 'creator-1',
        currency: 'EUR',
        amount_minor_units: 5000,
        gross_amount_minor_units: 5882,
        platform_fee_minor_units: 882,
        entry_type: 'EARNING_CREDIT',
        settlement_eligible_at: pastIso,
        created_at: pastIso,
      },
      {
        id: 'led-dispute-eur',
        creator_id: 'creator-1',
        currency: 'EUR',
        amount_minor_units: -5000,
        gross_amount_minor_units: 0,
        platform_fee_minor_units: 0,
        entry_type: 'DISPUTE_HOLD',
        settlement_eligible_at: pastIso,
        created_at: pastIso,
      }
    );

    const usdCheck = await payoutService.assessEligibility('creator-1', {
      currency: 'USD',
      amountMinorUnits: 5000,
    });
    expect(usdCheck.can_receive_payouts).toBe(false);
    expect(usdCheck.available_balance_minor_units).toBe(4000);
    expect(usdCheck.pending_settlement_minor_units).toBe(10000);
    expect(usdCheck.eligible_to_reserve).toBe(false);
    expect(usdCheck.blocking_reasons).toContain('INSUFFICIENT_AVAILABLE_BALANCE');
    expect(usdCheck.blocking_reasons).toContain('PAYOUT_PROVIDER_NOT_ONBOARDED');

    const eurCheck = await payoutService.assessEligibility('creator-1', {
      currency: 'EUR',
      amountMinorUnits: 2000,
    });
    expect(eurCheck.available_balance_minor_units).toBe(0);
    expect(eurCheck.held_minor_units).toBe(5000);
    expect(eurCheck.eligible_to_reserve).toBe(false);
  });

  it('prevents concurrent double-reservation, duplicate conflicts, unauthorized/demoted approvals, and real dispatches', async () => {
    const { store, activeAdmins, payoutService } = createPayoutTestHarness();
    const pastIso = new Date(Date.now() - 86400_000).toISOString();

    store.creator_ledger_entries.push({
      id: 'led-usd-1',
      creator_id: 'creator-1',
      currency: 'USD',
      amount_minor_units: 8500,
      gross_amount_minor_units: 10000,
      platform_fee_minor_units: 1500,
      entry_type: 'EARNING_CREDIT',
      settlement_eligible_at: pastIso,
      created_at: pastIso,
    });

    // Draft creation enforces idempotency + rejects mismatched reuse
    const draftA = await payoutService.createDraftRequest('creator-1', {
      currency: 'USD',
      amount_minor_units: 6000,
      idempotency_key: 'idem-conc-a',
      provider_code: 'STRIPE_CONNECT_STUB',
    });
    const sameDraftA = await payoutService.createDraftRequest('creator-1', {
      currency: 'USD',
      amount_minor_units: 6000,
      idempotency_key: 'idem-conc-a',
    });
    expect(sameDraftA.id).toBe(draftA.id);

    await expect(
      payoutService.createDraftRequest('creator-1', {
        currency: 'USD',
        amount_minor_units: 2000,
        idempotency_key: 'idem-conc-a',
      })
    ).rejects.toThrow(ConflictException);

    const draftB = await payoutService.createDraftRequest('creator-1', {
      currency: 'USD',
      amount_minor_units: 6000,
      idempotency_key: 'idem-conc-b',
    });

    // Two concurrent reservations on 8500 available -> only 1 succeeds
    const race = await Promise.allSettled([
      payoutService.submitForReview('creator-1', draftA.id),
      payoutService.submitForReview('creator-1', draftB.id),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(race.filter((r) => r.status === 'rejected')).toHaveLength(1);

    const winnerId = race[0].status === 'fulfilled' ? draftA.id : draftB.id;

    // Self-approval and demoted admin blocked
    await expect(payoutService.approveRequest('creator-1', winnerId)).rejects.toThrow(
      ForbiddenException
    );
    activeAdmins.delete('admin-1');
    await expect(payoutService.approveRequest('admin-1', winnerId)).rejects.toThrow(
      ForbiddenException
    );
    activeAdmins.add('admin-1');

    const approved = await payoutService.approveRequest('admin-1', winnerId, 'Approved review');
    expect(approved.status).toBe('APPROVED');

    // Dispatch fails closed because PSP onboarding is NOT ACTIVE -> FAILED + ledger reversed
    const dispatched = await payoutService.dispatchToProvider('admin-1', winnerId);
    expect(dispatched.dispatch.accepted).toBe(false);
    expect(dispatched.dispatch.moneyTransferred).toBe(false);
    expect(dispatched.dispatch.failureCode).toBe('PAYOUT_PROVIDER_NOT_ONBOARDED');
    expect(dispatched.request.status).toBe('FAILED');
    expect(dispatched.request.reversal_ledger_entry_id).toBeTruthy();

    // Terminal FAILED rejects re-approval or cancellation
    await expect(
      payoutService.cancelRequest('creator-1', winnerId, { asAdmin: false })
    ).rejects.toThrow(BadRequestException);
  });

  it('strictly isolates simulation provider from production, webhook replay, and missing RPCs', async () => {
    const { store, payoutService } = createPayoutTestHarness();

    // Simulation disabled by default without PAYOUT_SIMULATION_ENABLED=true
    await expect(
      payoutService.runIsolatedSimulation('admin-1', {
        creatorId: 'creator-1',
        currency: 'USD',
        amountMinorUnits: 2500,
        idempotencyKey: 'sim-blocked-1',
      })
    ).rejects.toThrow(ForbiddenException);

    // Production env unconditionally blocks simulation even if flag is set
    process.env.NODE_ENV = 'production';
    process.env.PAYOUT_SIMULATION_ENABLED = 'true';
    await expect(
      payoutService.runIsolatedSimulation('admin-1', {
        creatorId: 'creator-1',
        currency: 'USD',
        amountMinorUnits: 2500,
        idempotencyKey: 'sim-prod-blocked',
      })
    ).rejects.toThrow(ForbiddenException);

    // Selecting SIMULATED_TEST_PAYOUT in production draft throws ForbiddenException
    await expect(
      payoutService.createDraftRequest('creator-1', {
        currency: 'USD',
        amount_minor_units: 2500,
        idempotency_key: 'prod-reject-sim',
        provider_code: 'SIMULATED_TEST_PAYOUT',
      })
    ).rejects.toThrow(ForbiddenException);

    // Non-production simulation run with explicit flag succeeds cleanly WITHOUT touching ledger entries or provider onboarding
    process.env.NODE_ENV = 'test';
    process.env.PAYOUT_SIMULATION_ENABLED = 'true';
    const simResult = await payoutService.runIsolatedSimulation('admin-1', {
      creatorId: 'creator-1',
      currency: 'USD',
      amountMinorUnits: 2500,
      idempotencyKey: 'sim-ok-1',
      simulatedOutcome: 'SUCCEED',
    });

    expect(simResult.is_simulation).toBe(true);
    expect(simResult.money_transferred).toBe(false);
    expect(simResult.simulation_notice).toContain('SIMULATION ONLY');
    expect(simResult.request.is_simulation).toBe(true);
    expect(simResult.request.status).toBe('COMPLETED');
    expect(store.creator_ledger_entries).toHaveLength(0);
    expect(store.creator_payout_records).toHaveLength(0);

    // Duplicate provider webhook is safely idempotent; mismatched simulation flag rejected
    const prodWebhook = await payoutService.handleProviderWebhookUpdate({
      providerCode: 'SIMULATED_TEST_PAYOUT',
      providerEventId: 'evt-sim-dup',
      providerPayoutReference: simResult.request.provider_payout_reference!,
      outcome: 'COMPLETED',
      isSimulation: true,
    });
    expect(prodWebhook.duplicate).toBe(true);

    await expect(
      payoutService.handleProviderWebhookUpdate({
        providerCode: 'SIMULATED_TEST_PAYOUT',
        providerEventId: 'evt-mismatch',
        providerPayoutReference: simResult.request.provider_payout_reference!,
        outcome: 'COMPLETED',
        isSimulation: false,
      })
    ).rejects.toThrow(ForbiddenException);

    // Missing RPC fails closed
    const noRpcHarness = createPayoutTestHarness({ omitRpc: true });
    const dNoRpc = await noRpcHarness.payoutService.createDraftRequest('creator-1', {
      currency: 'USD',
      amount_minor_units: 2000,
      idempotency_key: 'no-rpc-draft',
    });
    await expect(
      noRpcHarness.payoutService.submitForReview('creator-1', dNoRpc.id)
    ).rejects.toThrow(InternalServerErrorException);
  });
});
