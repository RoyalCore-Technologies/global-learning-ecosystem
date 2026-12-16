import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@platform/types';
import { FounderGuard } from './guards/founder.guard.js';
import { RoleSecurityService } from './role-security.service.js';
import type { DatabaseService } from '../database/database.service.js';

function createContext(user?: { id: string; role?: string }): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

function createDbMock(profile: Record<string, unknown> | null, error: unknown = null): DatabaseService {
  return {
    getAdminClient: () => ({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: profile, error }),
          }),
        }),
      }),
    }),
  } as unknown as DatabaseService;
}

describe('FounderGuard & Exclusive FOUNDER Role Security', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.FOUNDER_USER_ID;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('denies unauthenticated requests', async () => {
    const guard = new FounderGuard(createDbMock(null));
    await expect(guard.canActivate(createContext(undefined))).rejects.toThrow(UnauthorizedException);
  });

  it('denies stale JWT claiming FOUNDER when live DB role is ADMIN or STUDENT', async () => {
    const guard = new FounderGuard(
      createDbMock({ id: 'u-admin', role: UserRole.ADMIN, is_banned: false, is_tombstoned: false })
    );
    await expect(
      guard.canActivate(createContext({ id: 'u-admin', role: UserRole.FOUNDER }))
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies banned or tombstoned FOUNDER profiles', async () => {
    const bannedGuard = new FounderGuard(
      createDbMock({ id: 'u-f', role: UserRole.FOUNDER, is_banned: true, is_tombstoned: false })
    );
    await expect(bannedGuard.canActivate(createContext({ id: 'u-f' }))).rejects.toThrow(
      ForbiddenException
    );

    const tombGuard = new FounderGuard(
      createDbMock({ id: 'u-f', role: UserRole.FOUNDER, is_banned: false, is_tombstoned: true })
    );
    await expect(tombGuard.canActivate(createContext({ id: 'u-f' }))).rejects.toThrow(
      ForbiddenException
    );
  });

  it('enforces FOUNDER_USER_ID environment pin when configured', async () => {
    process.env.FOUNDER_USER_ID = 'founder-official-uuid';
    const guard = new FounderGuard(
      createDbMock({ id: 'other-user', role: UserRole.FOUNDER, is_banned: false, is_tombstoned: false })
    );
    await expect(guard.canActivate(createContext({ id: 'other-user' }))).rejects.toThrow(
      ForbiddenException
    );
  });

  it('fails closed when DB lookup errors', async () => {
    const guard = new FounderGuard(createDbMock(null, { message: 'db unavailable' }));
    await expect(guard.canActivate(createContext({ id: 'u-f' }))).rejects.toThrow(
      ForbiddenException
    );
  });

  it('grants access to active DB-verified FOUNDER with no subscription check', async () => {
    process.env.FOUNDER_USER_ID = 'founder-official-uuid';
    const guard = new FounderGuard(
      createDbMock({
        id: 'founder-official-uuid',
        role: UserRole.FOUNDER,
        is_banned: false,
        is_tombstoned: false,
      })
    );
    await expect(
      guard.canActivate(createContext({ id: 'founder-official-uuid' }))
    ).resolves.toBe(true);
  });

  it('prevents both self-promotion and ordinary admin escalation to FOUNDER', () => {
    const roleSecurity = new RoleSecurityService();
    expect(() => roleSecurity.assertCanAssignRole(UserRole.FOUNDER, false)).toThrow(
      ForbiddenException
    );
    expect(() => roleSecurity.assertCanAssignRole(UserRole.FOUNDER, true)).toThrow(
      ForbiddenException
    );
  });
});
