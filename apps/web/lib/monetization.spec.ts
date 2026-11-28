import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createCheckoutSession,
  getCreatorEarnings,
  getMyEntitlements,
} from './monetization';
import type {
  CheckoutSessionResponse,
  CreatorEarningsSummary,
  UserEntitlement,
} from '@platform/types';

describe('Monetization API Client Methods (Phase 1)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('createCheckoutSession', () => {
    it('sends POST /api/v1/monetization/checkout/session with params and returns session response', async () => {
      const mockSessionResponse: CheckoutSessionResponse = {
        session_id: 'cs_test_mock_123',
        checkout_url: 'https://checkout.stripe.com/pay/cs_test_mock_123',
        provider: 'STRIPE',
        amount_cents: 2900,
        currency: 'USD',
        product_name: 'Learnova PRO LEARNER Subscription',
      };

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({
          success: true,
          data: mockSessionResponse,
        }),
      });

      const res = await createCheckoutSession({
        tier: 'PRO_LEARNER',
        provider: 'STRIPE',
        success_url: '/checkout/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: '/checkout/cancel',
      });

      expect(res.success).toBe(true);
      expect(res.data.session_id).toBe('cs_test_mock_123');
      expect(res.data.checkout_url).toBe('https://checkout.stripe.com/pay/cs_test_mock_123');

      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/backend-api/api/v1/monetization/checkout/session'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            tier: 'PRO_LEARNER',
            provider: 'STRIPE',
            success_url: '/checkout/success?session_id={CHECKOUT_SESSION_ID}',
            cancel_url: '/checkout/cancel',
          }),
        })
      );
    });
  });

  describe('getCreatorEarnings', () => {
    it('sends GET /api/v1/monetization/creator/earnings and returns creator earnings summary', async () => {
      const mockEarnings: CreatorEarningsSummary = {
        creator_id: 'c-creator-1',
        currency: 'USD',
        total_gross_cents: 20000,
        total_platform_fee_cents: 3000,
        total_net_cents: 17000,
        available_balance_cents: 17000,
        pending_payout_cents: 0,
        lifetime_paid_cents: 0,
        payout_records: [],
      };

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: mockEarnings,
        }),
      });

      const res = await getCreatorEarnings();
      expect(res.success).toBe(true);
      expect(res.data.total_gross_cents).toBe(20000);
      expect(res.data.total_net_cents).toBe(17000);
      expect(res.data.total_platform_fee_cents).toBe(3000);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/backend-api/api/v1/monetization/creator/earnings'),
        expect.any(Object)
      );
    });
  });

  describe('getMyEntitlements', () => {
    it('sends GET /api/v1/monetization/entitlements/me and returns active entitlements', async () => {
      const mockEntitlement: UserEntitlement = {
        id: 'ent-1',
        user_id: 'u-1',
        tier: 'PRO_LEARNER',
        features: ['pro_courses', 'ai_companion'],
        status: 'ACTIVE',
        updated_at: '2026-11-14T00:00:00Z',
      };

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: mockEntitlement,
        }),
      });

      const res = await getMyEntitlements();
      expect(res.success).toBe(true);
      expect(res.data.tier).toBe('PRO_LEARNER');
      expect(res.data.features).toContain('pro_courses');
    });
  });
});
