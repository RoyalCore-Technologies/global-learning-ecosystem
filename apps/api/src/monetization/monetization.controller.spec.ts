import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MonetizationController } from './monetization.controller.js';
import { MonetizationService } from './monetization.service.js';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@platform/types';

describe('MonetizationController Endpoints & Security Tests', () => {
  let controller: MonetizationController;
  let service: MonetizationService;

  beforeEach(() => {
    service = {
      ingestWebhook: vi.fn(),
      handleWebhook: vi.fn(),
      getUserEntitlement: vi.fn(),
      createCheckoutSession: vi.fn(),
      getCreatorEarningsSummary: vi.fn(),
    } as any;

    controller = new MonetizationController(service);
  });

  it('routes stripe webhook safely and passes raw body context to ingestWebhook', async () => {
    const mockRequest: any = {
      rawBody: '{"id":"evt_123"}',
      body: { id: 'evt_123' },
    };
    const mockHeaders = { 'stripe-signature': 't=123,v1=abc' };

    vi.spyOn(service, 'ingestWebhook').mockResolvedValueOnce({
      eventId: 'evt_123',
      provider: 'STRIPE',
      status: 'RECEIVED',
      inboxId: 'inbox-uuid-123',
      eventType: 'payment_intent.succeeded',
      timestamp: new Date().toISOString(),
    });

    const response = await controller.handleProviderWebhook(
      'stripe',
      mockRequest,
      mockHeaders
    );

    expect(response.received).toBe(true);
    expect(response.provider).toBe('STRIPE');
    expect(response.status).toBe('RECEIVED');
    expect(service.ingestWebhook).toHaveBeenCalledWith('STRIPE', {
      rawBody: '{"id":"evt_123"}',
      headers: mockHeaders,
    });
  });

  it('routes lemon-squeezy webhook safely with slug mapping', async () => {
    const mockRequest: any = {
      rawBody: '{"data":{"id":"ls_1"}}',
      body: { data: { id: 'ls_1' } },
    };
    const mockHeaders = { 'x-signature': 'hex_sig' };

    vi.spyOn(service, 'ingestWebhook').mockResolvedValueOnce({
      eventId: 'ls_1',
      provider: 'LEMON_SQUEEZY',
      status: 'RECEIVED',
      inboxId: 'inbox-uuid-ls',
      eventType: 'subscription_created',
      timestamp: new Date().toISOString(),
    });

    const response = await controller.handleProviderWebhook(
      'lemon-squeezy',
      mockRequest,
      mockHeaders
    );

    expect(response.received).toBe(true);
    expect(response.provider).toBe('LEMON_SQUEEZY');
    expect(service.ingestWebhook).toHaveBeenCalledWith(
      'LEMON_SQUEEZY',
      expect.objectContaining({ headers: mockHeaders })
    );
  });

  it('routes razorpay webhook safely and preserves DUPLICATE acknowledgment', async () => {
    const mockRequest: any = {
      rawBody: Buffer.from('{"event":"payment.captured"}'),
    };
    const mockHeaders = { 'x-razorpay-signature': 'rzp_sig_123' };

    vi.spyOn(service, 'ingestWebhook').mockResolvedValueOnce({
      eventId: 'rzp_dup_999',
      provider: 'RAZORPAY',
      status: 'DUPLICATE',
      message: 'Duplicate event already registered in inbox.',
      timestamp: new Date().toISOString(),
    });

    const response = await controller.handleProviderWebhook(
      'razorpay',
      mockRequest,
      mockHeaders
    );

    expect(response.received).toBe(true);
    expect(response.provider).toBe('RAZORPAY');
    expect(response.status).toBe('DUPLICATE');
  });

  it('strictly rejects missing or empty raw body without JSON.stringify fallback', async () => {
    // Missing rawBody
    await expect(
      controller.handleProviderWebhook('stripe', {} as any, {})
    ).rejects.toThrow(BadRequestException);

    // Empty string rawBody
    await expect(
      controller.handleProviderWebhook('stripe', { rawBody: '   ' } as any, {})
    ).rejects.toThrow(BadRequestException);

    // Empty Buffer rawBody
    await expect(
      controller.handleProviderWebhook('stripe', { rawBody: Buffer.alloc(0) } as any, {})
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unsupported provider slugs with 400 Bad Request', async () => {
    const mockRequest: any = { body: {} };
    await expect(
      controller.handleProviderWebhook('unknown-gateway', mockRequest, {})
    ).rejects.toThrow(BadRequestException);
  });

  it('retrieves current authenticated user entitlements', async () => {
    const mockUser: any = {
      id: 'usr-999',
      role: UserRole.STUDENT,
    };

    vi.spyOn(service, 'getUserEntitlement').mockResolvedValueOnce({
      id: 'ent-1',
      user_id: 'usr-999',
      tier: 'PRO_LEARNER',
      features: ['pro_courses', 'ai_companion'],
      status: 'ACTIVE',
      updated_at: new Date().toISOString(),
    });

    const response = await controller.getMyEntitlements(mockUser);
    expect(response.success).toBe(true);
    expect(response.data.tier).toBe('PRO_LEARNER');
    expect(response.data.features).toContain('ai_companion');
    expect(service.getUserEntitlement).toHaveBeenCalledWith('usr-999');
  });

  it('creates checkout session through controller endpoint with authenticated user id', async () => {
    const mockUser: any = {
      id: 'usr-buyer-42',
      role: UserRole.STUDENT,
    };

    const mockRequest = {
      tier: 'PRO_LEARNER' as const,
      provider: 'STRIPE' as const,
      success_url: '/dashboard',
      cancel_url: '/explore',
    };

    vi.spyOn(service, 'createCheckoutSession').mockResolvedValueOnce({
      session_id: 'cs_test_mock_123',
      checkout_url: 'https://checkout.stripe.com/pay/cs_test_mock_123',
      provider: 'STRIPE',
      amount_cents: 2900,
      currency: 'USD',
      product_name: 'Learnova PRO LEARNER Subscription',
    });

    const response = await controller.createCheckoutSession(mockUser, mockRequest);
    expect(response.success).toBe(true);
    expect(response.data.session_id).toBe('cs_test_mock_123');
    expect(service.createCheckoutSession).toHaveBeenCalledWith('usr-buyer-42', mockRequest);
  });

  it('retrieves creator earnings summary through controller endpoint with creator authorization', async () => {
    const mockCreator: any = {
      id: 'creator-uuid-77',
      role: UserRole.CREATOR,
    };

    vi.spyOn(service, 'getCreatorEarningsSummary').mockResolvedValueOnce({
      creator_id: 'creator-uuid-77',
      currency: 'USD',
      total_gross_cents: 10000,
      total_platform_fee_cents: 1500,
      total_net_cents: 8500,
      available_balance_cents: 8500,
      pending_payout_cents: 0,
      lifetime_paid_cents: 0,
      payout_records: [],
    });

    const response = await controller.getMyCreatorEarnings(mockCreator);
    expect(response.success).toBe(true);
    expect(response.data.total_net_cents).toBe(8500);
    expect(service.getCreatorEarningsSummary).toHaveBeenCalledWith('creator-uuid-77');
  });

  it('rejects unprivileged student accounts with 403 Forbidden on creator earnings access', async () => {
    const mockStudent: any = {
      id: 'student-uuid-99',
      role: UserRole.STUDENT,
    };

    await expect(controller.getMyCreatorEarnings(mockStudent)).rejects.toThrow(ForbiddenException);
    expect(service.getCreatorEarningsSummary).not.toHaveBeenCalled();
  });

  it('enforces CreatorEligibilityService on creator earnings and fails closed on payout requests (P2.1)', async () => {
    const mockEligibility: any = {
      assertCanAccessMonetization: vi
        .fn()
        .mockRejectedValueOnce(new ForbiddenException('Minor accounts cannot access commercial earnings.')),
      assertCanReceivePayouts: vi
        .fn()
        .mockRejectedValue(new ForbiddenException('Payouts are not enabled until provider onboarding completes.')),
    };

    const guardedController = new MonetizationController(service, mockEligibility);
    const mockCreator: any = { id: 'creator-uuid-77', role: UserRole.CREATOR };

    await expect(guardedController.getMyCreatorEarnings(mockCreator)).rejects.toThrow(ForbiddenException);
    expect(service.getCreatorEarningsSummary).not.toHaveBeenCalled();

    await expect(guardedController.requestCreatorPayout(mockCreator)).rejects.toThrow(ForbiddenException);
    expect(mockEligibility.assertCanReceivePayouts).toHaveBeenCalledWith('creator-uuid-77');
  });

  it('gates GET monetization/admin/creators/:creatorId/earnings behind active DB admin verification (P2.2)', async () => {
    const mockEligibility: any = {
      assertIsActiveAdmin: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new ForbiddenException('Access Denied: Active administrator DB authority is required.')),
    };

    const guardedController = new MonetizationController(service, mockEligibility);
    const activeAdmin: any = { id: 'admin-1', role: UserRole.ADMIN };
    const demotedAdmin: any = { id: 'admin-demoted', role: UserRole.ADMIN };

    vi.spyOn(service, 'getCreatorEarningsSummary').mockResolvedValueOnce({
      creator_id: 'creator-target-1',
      currency: 'USD',
      total_gross_cents: 10000,
      total_platform_fee_cents: 1500,
      total_net_cents: 8500,
      available_balance_cents: 8500,
      pending_payout_cents: 0,
      lifetime_paid_cents: 0,
      can_receive_payouts: false,
      payout_records: [],
    });

    const allowed = await guardedController.getCreatorEarningsForAdmin(activeAdmin, 'creator-target-1');
    expect(allowed.success).toBe(true);
    expect(allowed.data.can_receive_payouts).toBe(false);

    await expect(
      guardedController.getCreatorEarningsForAdmin(demotedAdmin, 'creator-target-1')
    ).rejects.toThrow(ForbiddenException);
  });

  it('forwards creator/admin P2.4 payout routes securely and blocks missing service fail-closed', async () => {
    const mockPayoutService: any = {
      assessEligibility: vi.fn().mockResolvedValue({ can_receive_payouts: false, eligible_to_reserve: true }),
      approveRequest: vi.fn().mockResolvedValue({ id: 'pr-1', status: 'APPROVED' }),
      runIsolatedSimulation: vi.fn().mockResolvedValue({ is_simulation: true, money_transferred: false }),
    };

    const payoutController = new MonetizationController(
      service,
      undefined,
      undefined,
      undefined,
      undefined,
      mockPayoutService
    );

    const elig = await payoutController.getMyPayoutEligibility(
      { id: 'creator-1', role: UserRole.CREATOR } as any,
      'USD',
      '5000'
    );
    expect(elig.data.can_receive_payouts).toBe(false);

    const approved = await payoutController.approvePayoutRequest(
      { id: 'admin-1', role: UserRole.ADMIN } as any,
      'pr-1',
      { reason: 'Verified' }
    );
    expect(approved.data.status).toBe('APPROVED');

    const sim = await payoutController.runPayoutSimulation(
      { id: 'admin-1', role: UserRole.ADMIN } as any,
      { creator_id: 'creator-1', currency: 'USD', amount_minor_units: 2500, idempotency_key: 'sim-1' }
    );
    expect(sim.data.is_simulation).toBe(true);
    expect(sim.data.money_transferred).toBe(false);

    // Controller without payoutService fails closed
    await expect(
      controller.getMyPayoutEligibility({ id: 'creator-1', role: UserRole.CREATOR } as any)
    ).rejects.toThrow(ForbiddenException);
  });
});
