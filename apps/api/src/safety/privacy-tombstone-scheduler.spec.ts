import { describe, it, expect, vi } from 'vitest';
import { PrivacyTombstoneSchedulerService } from './privacy-tombstone-scheduler.service.js';
import type { DatabaseService } from '../database/database.service.js';

function makeUpdateChain(maybeSingleImpl?: () => Promise<unknown>, onUpdate?: (payload: Record<string, unknown>) => void) {
  return (payload: Record<string, unknown>) => {
    onUpdate?.(payload);
    return {
      eq: () => ({
        eq: () => ({
          lte: vi.fn().mockResolvedValue({ data: [], error: null }),
          select: () => ({
            maybeSingle: maybeSingleImpl ?? vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
    };
  };
}

describe('PrivacyTombstoneSchedulerService', () => {
  it('skips early requests when no rows have scheduled_for <= now()', async () => {
    const rpcMock = vi.fn();
    const updateCalls: Array<Record<string, unknown>> = [];
    const admin = {
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              lte: () => ({
                order: () => ({
                  limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          }),
        }),
        update: makeUpdateChain(undefined, (p) => updateCalls.push(p)),
      })),
      rpc: rpcMock,
    };

    const svc = new PrivacyTombstoneSchedulerService({
      getAdminClient: () => admin,
    } as unknown as DatabaseService);

    const summary = await svc.processDueTombstones({ now: new Date('2026-01-01T00:00:00.000Z') });
    expect(summary).toEqual({ claimed: 0, completed: 0, failed: 0 });
    expect(rpcMock).not.toHaveBeenCalled();
    expect(updateCalls.some((p) => p.sanitized_failure_code === 'STALE_PROCESSING_RECOVERED')).toBe(true);
  });

  it('prevents duplicate execution when another worker already claimed the request', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: true, error: null });
    let claimCount = 0;

    const admin = {
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              lte: () => ({
                order: () => ({
                  limit: vi.fn().mockResolvedValue({
                    data: [{ id: 'req-1', user_id: 'user-1', scheduled_for: '2026-01-01T00:00:00Z' }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
        update: makeUpdateChain(async () => {
          claimCount++;
          return claimCount === 1
            ? { data: { id: 'req-1', user_id: 'user-1' }, error: null }
            : { data: null, error: null };
        }),
      })),
      rpc: rpcMock,
    };

    const svc = new PrivacyTombstoneSchedulerService({
      getAdminClient: () => admin,
    } as unknown as DatabaseService);

    const [run1, run2] = await Promise.all([svc.processDueTombstones(), svc.processDueTombstones()]);
    expect(run1.completed + run2.completed).toBe(1);
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith('execute_user_privacy_tombstone', {
      p_target_user_id: 'user-1',
    });
  });

  it('resets status to PENDING with sanitized_failure_code when tombstone RPC fails', async () => {
    const updateCalls: Array<Record<string, unknown>> = [];
    const admin = {
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              lte: () => ({
                order: () => ({
                  limit: vi.fn().mockResolvedValue({
                    data: [{ id: 'req-fail', user_id: 'user-2', scheduled_for: '2026-01-01T00:00:00Z' }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
        update: makeUpdateChain(
          async () => ({ data: { id: 'req-fail', user_id: 'user-2' }, error: null }),
          (p) => updateCalls.push(p)
        ),
      })),
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: '57014' } }),
    };

    const svc = new PrivacyTombstoneSchedulerService({
      getAdminClient: () => admin,
    } as unknown as DatabaseService);

    const summary = await svc.processDueTombstones();
    expect(summary).toEqual({ claimed: 1, completed: 0, failed: 1 });
    expect(updateCalls.some((p) => p.status === 'PENDING' && p.sanitized_failure_code === '57014')).toBe(true);
  });
});
