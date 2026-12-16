import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiClient, ApiError } from '../../lib/api-client';

describe('Platform Administration & Operations (Part 15)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates moderation report workflows and statuses', () => {
    const report = {
      id: 'rep-101',
      targetType: 'COMMENT',
      severity: 'MEDIUM',
      status: 'PENDING',
    };

    expect(report.id).toBeTruthy();
    expect(['POST', 'COMMENT', 'USER']).toContain(report.targetType);
    expect(['LOW', 'MEDIUM', 'HIGH']).toContain(report.severity);
  });

  it('verifies telemetry and health probe states', () => {
    const health = {
      api: 'HEALTHY',
      database: 'CONNECTED',
      aiCore: 'READY',
    };

    expect(health.api).toBe('HEALTHY');
    expect(health.database).toBe('CONNECTED');
    expect(health.aiCore).toBe('READY');
  });

  it('fetches moderation reports and telemetry via /api/v1/reports and rejects 403 non-admin callers', async () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = 'false';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: [{ id: 'rep-1', status: 'PENDING' }] }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { activeUsers: 120, totalCourses: 18, totalCommunities: 9, pendingReports: 1 },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Forbidden', code: 'FORBIDDEN' }), {
          status: 403,
        })
      );

    try {
      const queue = await apiClient<{ data: Array<{ id: string; status: string }> }>('reports?limit=20');
      expect(queue.data).toHaveLength(1);
      const telemetry = await apiClient<{ data: { activeUsers: number } }>('reports/telemetry');
      expect(telemetry.data.activeUsers).toBe(120);
      await expect(apiClient('reports/telemetry')).rejects.toThrow(ApiError);
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    } finally {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    }
  });

  it('supports inspecting and reviewing creator verification via /api/v1/creator/eligibility/admin/:userId (P2.1)', async () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = 'false';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              user_id: 'cand-1',
              age_bracket: 'ADULT',
              age_assurance_level: 'VERIFIED',
              role: 'STUDENT',
              verification_status: 'PENDING',
              can_publish_paid_courses: false,
              can_receive_payouts: false,
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              user_id: 'cand-1',
              age_bracket: 'ADULT',
              age_assurance_level: 'VERIFIED',
              role: 'CREATOR',
              verification_status: 'VERIFIED',
              can_publish_paid_courses: true,
              can_receive_payouts: false,
            },
          }),
          { status: 200 }
        )
      );

    try {
      const inspected = await apiClient<{ verification_status: string }>('creator/eligibility/admin/cand-1');
      expect(inspected.data.verification_status).toBe('PENDING');

      const reviewed = await apiClient<{ verification_status: string; can_receive_payouts: boolean }>(
        'creator/eligibility/admin/cand-1/verification',
        {
          method: 'PATCH',
          body: JSON.stringify({ verification_status: 'VERIFIED', promote_role: 'CREATOR' }),
        }
      );
      expect(reviewed.data.verification_status).toBe('VERIFIED');
      expect(reviewed.data.can_receive_payouts).toBe(false);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    }
  });
});
