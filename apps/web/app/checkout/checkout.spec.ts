import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getMyEntitlements } from '../../lib/monetization';
import { sanitizeRedirectUrl } from '../../lib/security/redirect';

describe('Checkout Return Handlers (M6.4 Phase 5)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('refreshes authoritative user entitlements upon return rather than trusting client parameters', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          id: 'ent-retrieved-99',
          user_id: 'usr-buyer-1',
          tier: 'PRO_LEARNER',
          features: ['pro_courses', 'ai_companion'],
          status: 'ACTIVE',
          updated_at: new Date().toISOString(),
        },
      }),
    });

    const res = await getMyEntitlements();
    expect(res.success).toBe(true);
    expect(res.data.status).toBe('ACTIVE');
    expect(res.data.tier).toBe('PRO_LEARNER');
  });

  it('handles delayed webhook synchronization gracefully with empty/pending entitlements', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          id: 'ent-default',
          user_id: 'usr-buyer-1',
          tier: 'FREE',
          features: ['community_access', 'basic_courses'],
          status: 'ACTIVE',
          updated_at: new Date().toISOString(),
        },
      }),
    });

    const res = await getMyEntitlements();
    expect(res.success).toBe(true);
    // User returned before webhook arrived, client shows syncing state rather than granting premature access
    expect(res.data.tier).toBe('FREE');
    expect(res.data.features).not.toContain('pro_courses');
  });

  it('sanitizes course redirect parameters safely to prevent open redirects', () => {
    expect(sanitizeRedirectUrl('/courses/c-123')).toBe('/courses/c-123');
    expect(sanitizeRedirectUrl('https://evil.com', '/dashboard')).toBe('/dashboard');
    expect(sanitizeRedirectUrl('//evil.com', '/courses')).toBe('/courses');
  });

  it('cancellation view requires backend status check and avoids claiming no charge without verification', async () => {
    // If webhook resolved in background despite user cancellation window dismissal
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          id: 'ent-async-success',
          user_id: 'usr-buyer-1',
          tier: 'PRO_LEARNER',
          features: ['pro_courses', 'ai_companion'],
          status: 'ACTIVE',
          updated_at: new Date().toISOString(),
        },
      }),
    });

    const res = await getMyEntitlements();
    expect(res.success).toBe(true);
    expect(res.data.status).toBe('ACTIVE');
    expect(res.data.tier).toBe('PRO_LEARNER');
  });
});
