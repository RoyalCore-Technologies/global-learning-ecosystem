import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@platform/types';
import { FounderGuard } from './guards/founder.guard.js';
import { RoleSecurityService } from './role-security.service.js';
import type { DatabaseService } from '../database/database.service.js';

const VALID_FOUNDER_UUID = '11111111-1111-4111-8111-111111111111';

function createContext(user?: { id: string; role?: string; aal?: string }): ExecutionContext {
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

  it('fails closed when FOUNDER_USER_ID pin is missing, malformed, or all-zero sentinel', async () => {
    const guard = new FounderGuard(
      createDbMock({
        id: VALID_FOUNDER_UUID,
        role: UserRole.FOUNDER,
        is_banned: false,
        is_tombstoned: false,
      })
    );

    delete process.env.FOUNDER_USER_ID;
    await expect(guard.canActivate(createContext({ id: VALID_FOUNDER_UUID }))).rejects.toThrow(
      ForbiddenException
    );

    process.env.FOUNDER_USER_ID = '00000000-0000-0000-0000-000000000000';
    await expect(
      guard.canActivate(createContext({ id: '00000000-0000-0000-0000-000000000000' }))
    ).rejects.toThrow(ForbiddenException);

    process.env.FOUNDER_USER_ID = 'not-a-valid-uuid';
    await expect(guard.canActivate(createContext({ id: 'not-a-valid-uuid' }))).rejects.toThrow(
      ForbiddenException
    );
  });

  it('denies stale JWT claiming FOUNDER when live DB role is ADMIN or STUDENT', async () => {
    process.env.FOUNDER_USER_ID = VALID_FOUNDER_UUID;
    const guard = new FounderGuard(
      createDbMock({
        id: VALID_FOUNDER_UUID,
        role: UserRole.ADMIN,
        is_banned: false,
        is_tombstoned: false,
      })
    );
    await expect(
      guard.canActivate(createContext({ id: VALID_FOUNDER_UUID, role: UserRole.FOUNDER }))
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies banned or tombstoned FOUNDER profiles', async () => {
    process.env.FOUNDER_USER_ID = VALID_FOUNDER_UUID;
    const bannedGuard = new FounderGuard(
      createDbMock({
        id: VALID_FOUNDER_UUID,
        role: UserRole.FOUNDER,
        is_banned: true,
        is_tombstoned: false,
      })
    );
    await expect(
      bannedGuard.canActivate(createContext({ id: VALID_FOUNDER_UUID }))
    ).rejects.toThrow(ForbiddenException);

    const tombGuard = new FounderGuard(
      createDbMock({
        id: VALID_FOUNDER_UUID,
        role: UserRole.FOUNDER,
        is_banned: false,
        is_tombstoned: true,
      })
    );
    await expect(
      tombGuard.canActivate(createContext({ id: VALID_FOUNDER_UUID }))
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces FOUNDER_USER_ID environment pin when configured', async () => {
    process.env.FOUNDER_USER_ID = VALID_FOUNDER_UUID;
    const guard = new FounderGuard(
      createDbMock({ id: 'other-user', role: UserRole.FOUNDER, is_banned: false, is_tombstoned: false })
    );
    await expect(guard.canActivate(createContext({ id: 'other-user' }))).rejects.toThrow(
      ForbiddenException
    );
  });

  it('fails closed when DB lookup errors', async () => {
    process.env.FOUNDER_USER_ID = VALID_FOUNDER_UUID;
    const guard = new FounderGuard(createDbMock(null, { message: 'db unavailable' }));
    await expect(guard.canActivate(createContext({ id: VALID_FOUNDER_UUID }))).rejects.toThrow(
      ForbiddenException
    );
  });

  it('enforces aal2 MFA assurance when FOUNDER_REQUIRE_MFA=true or NODE_ENV=production', async () => {
    process.env.FOUNDER_USER_ID = VALID_FOUNDER_UUID;
    process.env.FOUNDER_REQUIRE_MFA = 'true';
    const guard = new FounderGuard(
      createDbMock({
        id: VALID_FOUNDER_UUID,
        role: UserRole.FOUNDER,
        is_banned: false,
        is_tombstoned: false,
      })
    );

    await expect(
      guard.canActivate(createContext({ id: VALID_FOUNDER_UUID, aal: 'aal1' }))
    ).rejects.toThrow(ForbiddenException);

    await expect(
      guard.canActivate(createContext({ id: VALID_FOUNDER_UUID, aal: 'aal2' }))
    ).resolves.toBe(true);
  });

  it('grants access to active DB-verified pinned FOUNDER with no subscription check', async () => {
    process.env.FOUNDER_USER_ID = VALID_FOUNDER_UUID;
    const guard = new FounderGuard(
      createDbMock({
        id: VALID_FOUNDER_UUID,
        role: UserRole.FOUNDER,
        is_banned: false,
        is_tombstoned: false,
      })
    );
    await expect(
      guard.canActivate(createContext({ id: VALID_FOUNDER_UUID }))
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
