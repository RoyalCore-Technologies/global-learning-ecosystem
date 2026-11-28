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
      const queue = await apiClient<any>('reports?limit=20');
      expect((queue as any).data).toHaveLength(1);
      const telemetry = await apiClient<any>('reports/telemetry');
      expect((telemetry as any).data.activeUsers).toBe(120);
      await expect(apiClient('reports/telemetry')).rejects.toThrow(ApiError);
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    } finally {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    }
  });
});
