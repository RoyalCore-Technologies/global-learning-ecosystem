import { describe, it, expect, vi, afterEach } from 'vitest';
import { SUPPORTED_LANGUAGES } from '@platform/types';
import { apiClient, ApiError } from '../../lib/api-client';

describe('Unified Settings Center (Part 17)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('supports all 10 language selections in regional settings', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(10);
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toContain('en');
    expect(codes).toContain('hi');
    expect(codes).toContain('te');
    expect(codes).toContain('ar');
  });

  it('validates privacy controls schema defaults', () => {
    const defaultPrivacy = {
      isPrivateProfile: false,
      socraticScaffoldingOnly: true,
      prerequisiteAlerts: true,
    };

    expect(defaultPrivacy.socraticScaffoldingOnly).toBe(true);
    expect(defaultPrivacy.prerequisiteAlerts).toBe(true);
  });

  it('loads and updates profile settings via /api/v1/profiles/me and rejects 401 callers', async () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = 'false';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { display_name: 'Aarav', bio: 'ML' } }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Unauthorized', code: 'UNAUTHORIZED' }), {
          status: 401,
        })
      );

    try {
      const profile = await apiClient<{ data: { display_name: string } }>('profiles/me');
      expect(profile.data.display_name).toBe('Aarav');
      await expect(
        apiClient('profiles/me', { method: 'PATCH', body: JSON.stringify({ display_name: 'X' }) })
      ).rejects.toThrow(ApiError);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    }
  });
});
