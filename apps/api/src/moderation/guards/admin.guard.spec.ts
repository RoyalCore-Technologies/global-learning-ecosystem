import { describe, it, expect, vi } from 'vitest';
import { AdminGuard } from './admin.guard.js';
import { UserRole } from '@platform/types';
import { ForbiddenException, ExecutionContext } from '@nestjs/common';

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  function createMockContext(user?: { id?: string; role: UserRole }): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  it('allows access when user has ADMIN role', () => {
    const ctx = createMockContext({ id: 'admin-1', role: UserRole.ADMIN });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when user has STUDENT role', () => {
    const ctx = createMockContext({ id: 'student-1', role: UserRole.STUDENT });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when user has EDUCATOR role', () => {
    const ctx = createMockContext({ id: 'edu-1', role: UserRole.EDUCATOR });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when no user is present', () => {
    const ctx = createMockContext(undefined);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rejects demoted or banned ADMIN JWTs when DatabaseService confirms stale privileges', async () => {
    const maybeSingleMock = vi
      .fn()
      .mockResolvedValueOnce({ data: { role: UserRole.ADMIN, is_banned: false, is_tombstoned: false }, error: null })
      .mockResolvedValueOnce({ data: { role: UserRole.STUDENT, is_banned: false, is_tombstoned: false }, error: null })
      .mockResolvedValueOnce({ data: { role: UserRole.ADMIN, is_banned: true, is_tombstoned: false }, error: null });

    const mockDbService: any = {
      getAdminClient: () => ({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: maybeSingleMock,
            }),
          }),
        }),
      }),
    };

    const dbGuard = new AdminGuard(mockDbService);
    const ctx = createMockContext({ id: 'admin-uuid', role: UserRole.ADMIN });

    await expect(dbGuard.canActivate(ctx)).resolves.toBe(true);
    await expect(dbGuard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(dbGuard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});
