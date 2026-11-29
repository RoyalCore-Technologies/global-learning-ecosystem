import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TIER_PRICING_CENTS, TIER_ENTITLEMENT_FEATURES } from '@platform/types';
import { apiClient } from '../../lib/api-client';

describe('Pricing & Subscription Tiers (M6.4 Phase 4)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exports canonical platform tier pricing contracts', () => {
    expect(TIER_PRICING_CENTS.PRO_LEARNER).toBe(2900);
    expect(TIER_PRICING_CENTS.CREATOR_PRO).toBe(7900);
    expect(TIER_PRICING_CENTS.ENTERPRISE).toBe(29900);
  });

  it('maps correct entitlement features to tiers', () => {
    expect(TIER_ENTITLEMENT_FEATURES.PRO_LEARNER).toContain('pro_courses');
    expect(TIER_ENTITLEMENT_FEATURES.PRO_LEARNER).toContain('ai_companion');
    expect(TIER_ENTITLEMENT_FEATURES.CREATOR_PRO).toContain('course_creation');
    expect(TIER_ENTITLEMENT_FEATURES.CREATOR_PRO).toContain('creator_analytics');
    expect(TIER_ENTITLEMENT_FEATURES.ENTERPRISE).toContain('sso_saml');
  });

  it('creates subscription checkout session through backend without browser-supplied prices', async () => {
    const mockCheckoutResponse = {
      session_id: 'cs_stripe_sub_tier_123',
      checkout_url: 'https://checkout.stripe.com/c/pay/cs_stripe_sub_tier_123',
      provider: 'STRIPE',
      amount_cents: 2900,
      currency: 'USD',
      product_name: 'Learnova PRO LEARNER Subscription',
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        data: mockCheckoutResponse,
      }),
    });
    globalThis.fetch = fetchMock;

    // Client only specifies tier, provider, success_url, cancel_url (NO client-side prices)
    const res = await apiClient<{
      success: boolean;
      data: { amount_cents: number; checkout_url: string };
    }>('monetization/checkout/session', {
      method: 'POST',
      body: JSON.stringify({
        tier: 'PRO_LEARNER',
        provider: 'STRIPE',
        success_url: '/checkout/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: '/checkout/cancel',
      }),
    });

    expect(res.success).toBe(true);
    expect(res.data.amount_cents).toBe(2900);
    expect(res.data.checkout_url).toBe('https://checkout.stripe.com/c/pay/cs_stripe_sub_tier_123');

    // Verify request body had no price_cents sent from client
    const requestOptions = fetchMock.mock.calls[0][1] as RequestInit;
    const sentPayload = JSON.parse(String(requestOptions.body));
    expect(sentPayload.price_cents).toBeUndefined();
    expect(sentPayload.tier).toBe('PRO_LEARNER');
  });
});
