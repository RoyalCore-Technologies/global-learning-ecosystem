import 'reflect-metadata';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { UserRole } from '@platform/types';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard.js';
import { AdminGuard } from '../../moderation/guards/admin.guard.js';
import { DatabaseService } from '../../database/database.service.js';
import { CreatorEligibilityService } from '../../creator-eligibility/creator-eligibility.service.js';
import { MonetizationController } from '../monetization.controller.js';
import { MonetizationService } from '../monetization.service.js';
import { PaymentAdapterRegistry } from '../adapters/payment-adapter.registry.js';
import { StripeProviderAdapter } from '../adapters/stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from '../adapters/lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from '../adapters/razorpay.adapter.js';
import { CreatorLedgerService } from '../creator-ledger.service.js';
import { PayoutPolicyService } from './payout-policy.service.js';
import {
  RazorpayRouteStubPayoutProvider,
  StripeConnectStubPayoutProvider,
  UnconfiguredPayoutProvider,
} from './payout-provider.interface.js';
import { SimulatedTestPayoutProvider } from './simulated-payout.provider.js';
import { PayoutService } from './payout.service.js';
import { CreatePayoutDraftDto, RunPayoutSimulationDto } from './payout.dto.js';

describe('P2.5 NestJS Admin Guards, DTO Validation & Cross-Phase Safeguarding Acceptance', () => {
  const prevNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
    vi.restoreAllMocks();
  });

  it('wires JwtAuthGuard and DB-backed AdminGuard onto every /monetization/admin/payouts/* route', async () => {
    const profileMap: Record<string, any> = {
      'admin-active': { role: UserRole.ADMIN, is_banned: false, is_tombstoned: false },
      'admin-demoted': { role: UserRole.STUDENT, is_banned: false, is_tombstoned: false },
      'admin-banned': { role: UserRole.ADMIN, is_banned: true, is_tombstoned: false },
      'admin-tombstoned': { role: UserRole.ADMIN, is_banned: false, is_tombstoned: true },
    };

    const mockDbService: any = {
      getAdminClient: () => ({
        from: (table: string) => {
          if (table === 'profiles') {
            return {
              select: () => ({
                eq: (_col: string, val: string) => ({
                  maybeSingle: async () => ({ data: profileMap[val] ?? null, error: null }),
                }),
              }),
            };
          }
          return {
            select: () => ({
              order: async () => ({ data: [], error: null }),
              eq: () => ({ order: async () => ({ data: [], error: null }) }),
            }),
            insert: async () => ({ error: null }),
          };
        },
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [MonetizationController],
      providers: [
        AdminGuard,
        { provide: DatabaseService, useValue: mockDbService },
        { provide: CreatorEligibilityService, useValue: { assertIsActiveAdmin: vi.fn(), evaluateUserEligibility: vi.fn() } },
        { provide: MonetizationService, useValue: {} },
        { provide: CreatorLedgerService, useValue: new CreatorLedgerService(mockDbService) },
        PayoutPolicyService,
        UnconfiguredPayoutProvider,
        StripeConnectStubPayoutProvider,
        RazorpayRouteStubPayoutProvider,
        SimulatedTestPayoutProvider,
        PayoutService,
      ],
    }).compile();

    const controller = moduleRef.get(MonetizationController);
    const guard = moduleRef.get(AdminGuard);

    const adminHandlers: Array<keyof MonetizationController> = [
      'listPayoutRequestsForAdmin',
      'approvePayoutRequest',
      'cancelPayoutRequestForAdmin',
      'dispatchPayoutRequest',
      'runPayoutSimulation',
    ];

    for (const handlerName of adminHandlers) {
      const guards = Reflect.getMetadata('__guards__', controller[handlerName]);
      expect(guards).toContain(JwtAuthGuard);
      expect(guards).toContain(AdminGuard);
    }

    const mkCtx = (user: any): any => ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    });

    // Active DB admin passes
    await expect(guard.canActivate(mkCtx({ id: 'admin-active', role: UserRole.ADMIN }))).resolves.toBe(true);

    // End-to-end DI check: MonetizationController resolved PayoutService & lists empty payouts for active admin
    const adminList = await controller.listPayoutRequestsForAdmin(
      { id: 'admin-active', role: UserRole.ADMIN } as any
    );
    expect(adminList).toEqual({ success: true, data: [] });

    // Stale JWT claims with demoted, banned, or tombstoned DB state are rejected
    await expect(guard.canActivate(mkCtx({ id: 'admin-demoted', role: UserRole.ADMIN }))).rejects.toThrow(
      ForbiddenException
    );
    await expect(guard.canActivate(mkCtx({ id: 'admin-banned', role: UserRole.ADMIN }))).rejects.toThrow(
      ForbiddenException
    );
    await expect(guard.canActivate(mkCtx({ id: 'admin-tombstoned', role: UserRole.ADMIN }))).rejects.toThrow(
      ForbiddenException
    );

    // Production fail-closed guard check when DatabaseService is absent
    process.env.NODE_ENV = 'production';
    const noDbGuard = new AdminGuard();
    expect(() => noDbGuard.canActivate(mkCtx({ id: 'admin-active', role: UserRole.ADMIN }))).toThrow(
      ForbiddenException
    );
  });

  it('rejects untrusted client fields via ValidationPipe and malformed query params', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    await expect(
      pipe.transform(
        {
          currency: 'USD',
          amount_minor_units: 5000,
          idempotency_key: 'payout-attempt-1',
          isAdmin: true,
          status: 'COMPLETED',
        },
        { type: 'body', metatype: CreatePayoutDraftDto }
      )
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        {
          creator_id: '00000000-0000-0000-0000-000000000001',
          currency: 'USD',
          amount_minor_units: 5000,
          idempotency_key: 'sim-attempt-1',
          provider_payout_reference: 'fake_live_ref',
        },
        { type: 'body', metatype: RunPayoutSimulationDto }
      )
    ).rejects.toThrow(BadRequestException);

    const mockController = new MonetizationController(
      {} as any,
      undefined,
      undefined,
      undefined,
      undefined,
      { assessEligibility: vi.fn() } as any
    );

    await expect(
      mockController.getMyPayoutEligibility(
        { id: 'creator-1', role: UserRole.CREATOR } as any,
        'USD',
        '12.5'
      )
    ).rejects.toThrow(BadRequestException);

    await expect(
      mockController.getMyPayoutEligibility(
        { id: 'creator-1', role: UserRole.CREATOR } as any,
        'USD',
        'NaN'
      )
    ).rejects.toThrow(BadRequestException);
  });

  it('closes legacy payout.processed webhook inserts and guarantees teen + guardian consent never unlocks payouts', async () => {
    const payoutRecords: any[] = [];
    const mockDb: any = {
      getAdminClient: () => ({
        from: (table: string) => {
          if (table === 'creator_payout_records') {
            return {
              insert: vi.fn().mockImplementation(async (row: any) => {
                payoutRecords.push(row);
                return { error: null };
              }),
              select: () => ({
                eq: () => ({ order: async () => ({ data: payoutRecords, error: null }) }),
              }),
            };
          }
          if (table === 'payment_transactions') {
            return {
              select: () => ({ order: async () => ({ data: [], error: null }) }),
            };
          }
          return {};
        },
      }),
    };

    const registry = new PaymentAdapterRegistry(
      new StripeProviderAdapter(),
      new LemonSqueezyProviderAdapter(),
      new RazorpayProviderAdapter()
    );
    const monService = new MonetizationService(mockDb, registry);

    // Legacy payout.processed webhook must NOT insert arbitrary creator_payout_records rows
    await monService.processNormalizedEvent({
      event: 'payout.processed',
      provider: 'STRIPE',
      creator_id: 'creator-1',
      amount_cents: 5000,
      currency: 'USD',
      timestamp: new Date().toISOString(),
    });
    expect(payoutRecords).toHaveLength(0);

    // Standalone legacy earnings summary stays fail-closed for payouts in dev, and refuses production fallback without CreatorLedgerService
    const summary = await monService.getCreatorEarningsSummary('creator-1');
    expect(summary.can_receive_payouts).toBe(false);

    process.env.NODE_ENV = 'production';
    await expect(monService.getCreatorEarningsSummary('creator-1')).rejects.toThrow();
    process.env.NODE_ENV = 'test';

    // Cross-phase safeguarding: Teen with active guardian consent still cannot publish paid courses, access earnings, or receive payouts
    const mockEligibility: any = {
      evaluateUserEligibility: vi.fn().mockResolvedValue({
        user_id: 'teen-with-consent',
        age_bracket: 'TEEN',
        age_assurance_level: 'DECLARED',
        role: UserRole.CREATOR,
        verification_status: 'NONE',
        guardian_consent_status: 'ACTIVE',
        can_author_educational_content: true,
        can_publish_paid_courses: false,
        can_access_monetization_earnings: false,
        can_receive_payouts: false,
        overall_status: 'RESTRICTED_AGE',
        restriction_codes: ['MINOR_AGE_RESTRICTED', 'GUARDIAN_CANNOT_ENABLE_PAYOUTS'],
        summary_message: 'Protected educational participation only',
      }),
    };

    const ledgerDb: any = {
      getAdminClient: () => ({
        from: (table: string) => {
          if (table === 'creator_payout_provider_accounts') {
            return {
              select: () => ({
                eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
              }),
            };
          }
          if (table === 'creator_ledger_entries' || table === 'creator_payout_records') {
            return {
              select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
            };
          }
          return {};
        },
      }),
    };

    const payoutSvc = new PayoutService(
      ledgerDb,
      mockEligibility,
      new CreatorLedgerService(ledgerDb),
      new PayoutPolicyService(),
      new UnconfiguredPayoutProvider(),
      new StripeConnectStubPayoutProvider(),
      new RazorpayRouteStubPayoutProvider(),
      new SimulatedTestPayoutProvider()
    );

    const teenCheck = await payoutSvc.assessEligibility('teen-with-consent', {
      currency: 'USD',
      amountMinorUnits: 2500,
    });
    expect(teenCheck.eligible_to_reserve).toBe(false);
    expect(teenCheck.can_receive_payouts).toBe(false);
    expect(teenCheck.blocking_reasons).toContain('CREATOR_NOT_VERIFIED_ADULT');
    expect(teenCheck.blocking_reasons).toContain('MINOR_AGE_RESTRICTED');
  });
});
