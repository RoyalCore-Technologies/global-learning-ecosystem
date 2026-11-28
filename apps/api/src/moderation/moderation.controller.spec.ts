import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@platform/types';
import { ModerationController } from './moderation.controller.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminGuard } from './guards/admin.guard.js';

describe('ModerationController telemetry', () => {
  it('enforces JwtAuthGuard and AdminGuard on getTelemetry and rejects non-admin users', () => {
    const guards = Reflect.getMetadata('__guards__', ModerationController.prototype.getTelemetry);
    expect(guards).toBeDefined();
    expect(guards).toContain(JwtAuthGuard);
    expect(guards).toContain(AdminGuard);

    const adminGuard = new AdminGuard();
    const makeCtx = (role?: string) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ user: role ? { id: 'u1', role } : undefined }),
        }),
      }) as any;

    expect(() => adminGuard.canActivate(makeCtx(UserRole.STUDENT))).toThrow(ForbiddenException);
    expect(() => adminGuard.canActivate(makeCtx(undefined))).toThrow(ForbiddenException);
    expect(adminGuard.canActivate(makeCtx(UserRole.ADMIN))).toBe(true);
  });

  it('distinguishes genuine zero counts from null database errors', async () => {
    const createCountBuilder = (count: number | null, error: any = null) => {
      const result = { count, error };
      const builder: any = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => Promise.resolve(result)),
        then: (resolve: (v: any) => void) => Promise.resolve(result).then(resolve),
      };
      return builder;
    };

    const mockClient = {
      from: vi.fn((table: string) => {
        if (table === 'profiles') return createCountBuilder(0);
        if (table === 'courses') return createCountBuilder(null, { message: 'db error' });
        if (table === 'communities') return createCountBuilder(0);
        if (table === 'reports') return createCountBuilder(0);
        return createCountBuilder(0);
      }),
    };

    const controller = new ModerationController({} as any, { getClient: () => mockClient } as any);
    const res = await controller.getTelemetry();

    expect(res.data.activeUsers).toBe(0);
    expect(res.data.totalCourses).toBeNull();
    expect(res.data.totalCommunities).toBe(0);
    expect(res.data.pendingReports).toBe(0);
  });
  it('returns exact counts from profiles, courses, communities, and pending reports', async () => {
    const createCountBuilder = (count: number, error: any = null) => {
      const result = { count, error };
      const builder: any = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => Promise.resolve(result)),
        then: (resolve: (v: any) => void) => Promise.resolve(result).then(resolve),
      };
      return builder;
    };

    const mockClient = {
      from: vi.fn((table: string) => {
        if (table === 'profiles') return createCountBuilder(42);
        if (table === 'courses') return createCountBuilder(15);
        if (table === 'communities') return createCountBuilder(8);
        if (table === 'reports') return createCountBuilder(3);
        return createCountBuilder(0);
      }),
    };

    const controller = new ModerationController(
      {} as any,
      { getClient: () => mockClient } as any
    );

    const res = await controller.getTelemetry();

    expect(res.success).toBe(true);
    expect(res.data.activeUsers).toBe(42);
    expect(res.data.totalCourses).toBe(15);
    expect(res.data.totalCommunities).toBe(8);
    expect(res.data.pendingReports).toBe(3);
    expect(typeof res.data.generatedAt).toBe('string');
  });

  it('returns null for any metric whose query errors rather than fabricating numbers', async () => {
    const createCountBuilder = (count: number | null, error: any = null) => {
      const result = { count, error };
      const builder: any = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => Promise.resolve(result)),
        then: (resolve: (v: any) => void) => Promise.resolve(result).then(resolve),
      };
      return builder;
    };

    const mockClient = {
      from: vi.fn((table: string) => {
        if (table === 'profiles') return createCountBuilder(null, { message: 'db timeout' });
        if (table === 'courses') return createCountBuilder(10);
        if (table === 'communities') return createCountBuilder(null, { message: 'rls error' });
        if (table === 'reports') return createCountBuilder(2);
        return createCountBuilder(0);
      }),
    };

    const controller = new ModerationController(
      {} as any,
      { getClient: () => mockClient } as any
    );

    const res = await controller.getTelemetry();

    expect(res.success).toBe(true);
    expect(res.data.activeUsers).toBeNull();
    expect(res.data.totalCourses).toBe(10);
    expect(res.data.totalCommunities).toBeNull();
    expect(res.data.pendingReports).toBe(2);
  });
});
