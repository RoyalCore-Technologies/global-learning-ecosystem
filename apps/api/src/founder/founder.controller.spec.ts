import { describe, it, expect, vi } from 'vitest';
import { UserRole } from '@platform/types';
import { FounderController } from './founder.controller.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

describe('FounderController', () => {
  const founderUser: AuthenticatedUser = {
    id: 'founder-uuid-1',
    email: 'founder@example.com',
    dbRole: 'authenticated',
    role: UserRole.FOUNDER,
    app_metadata: {},
  };

  it('returns subscription-independent overview with payouts disabled and records audit log', async () => {
    const insertMock = vi.fn().mockResolvedValue({ error: null });
    const dbService = {
      getAdminClient: () => ({
        from: (table: string) => {
          expect(table).toBe('system_audit_logs');
          return { insert: insertMock };
        },
      }),
    } as any;

    const controller = new FounderController(dbService);
    const res = await controller.getOverview(founderUser);

    expect(res.success).toBe(true);
    expect(res.role).toBe('FOUNDER');
    expect(res.subscriptionRequired).toBe(false);
    expect(res.payoutsEnabled).toBe(false);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0]).toMatchObject({
      actor_id: 'founder-uuid-1',
      action: 'FOUNDER_OVERVIEW_ACCESSED',
      entity_type: 'FOUNDER_CONSOLE',
    });
  });

  it('clamps audit log limit to [1, 100] and handles DB errors gracefully', async () => {
    const limitMock = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 'log-1' }], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'db down' } });

    const dbService = {
      getAdminClient: () => ({
        from: () => ({
          select: () => ({
            order: () => ({
              limit: limitMock,
            }),
          }),
        }),
      }),
    } as any;

    const controller = new FounderController(dbService);
    const ok = await controller.getAuditLogs(500);
    expect(limitMock).toHaveBeenCalledWith(100);
    expect(ok).toEqual({ success: true, data: [{ id: 'log-1' }] });

    const err = await controller.getAuditLogs(0);
    expect(limitMock).toHaveBeenCalledWith(1);
    expect(err).toEqual({ success: false, data: [] });
  });
});
