import { describe, it, expect, vi } from 'vitest';
import { UserRole } from '@platform/types';
import { AuthController } from './auth.controller.js';
import type { AuthenticatedUser } from './jwt.strategy.js';

describe('AuthController', () => {
  const baseUser: AuthenticatedUser = {
    id: 'user-123',
    email: 'learner@example.com',
    dbRole: 'authenticated',
    role: UserRole.STUDENT,
    app_metadata: {},
  };

  it('resolves authoritative role and verification_status from profiles table', async () => {
    const dbService = {
      getAdminClient: () => ({
        from: (table: string) => {
          expect(table).toBe('profiles');
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { role: 'EDUCATOR', verification_status: 'VERIFIED' },
                }),
              }),
            }),
          };
        },
      }),
    } as any;

    const controller = new AuthController(dbService);
    const profile = await controller.getProfile(baseUser);
    expect(profile.id).toBe('user-123');
    expect(profile.role).toBe('EDUCATOR');
    expect(profile.verificationStatus).toBe('VERIFIED');
  });

  it('falls back safely when DatabaseService is optional or profile row is missing', async () => {
    const controller = new AuthController(undefined);
    const profile = await controller.getProfile({ ...baseUser, role: UserRole.ADMIN });
    expect(profile.role).toBe('ADMIN');
    expect(profile.verificationStatus).toBe('VERIFIED');
  });
});
