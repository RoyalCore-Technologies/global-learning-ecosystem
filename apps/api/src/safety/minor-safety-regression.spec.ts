import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SafetyService } from './safety.service.js';
import { DatabaseService } from '../database/database.service.js';
import { ChildSafetyOfficerGuard } from '../moderation/guards/child-safety-officer.guard.js';
import { BadRequestException, ForbiddenException, ExecutionContext } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import type { UserRole } from '@platform/types';

describe('Phase H.0 Preflight: Minor Safety & Under-18 Protection Regression Suite', () => {
  let safetyService: SafetyService;
  let mockDatabaseService: DatabaseService;
  let mockSupabaseClient: any;
  let mockAdminClient: any;

  beforeEach(() => {
    mockSupabaseClient = {
      from: vi.fn(),
      rpc: vi.fn(),
    };

    mockAdminClient = {
      from: vi.fn(),
      rpc: vi.fn(),
    };

    mockDatabaseService = {
      getClient: vi.fn().mockImplementation((_token?: string) => mockSupabaseClient),
      getAdminClient: vi.fn().mockReturnValue(mockAdminClient),
    } as unknown as DatabaseService;

    safetyService = new SafetyService(mockDatabaseService);
  });

  // ============================================================================
  // 1. Under-18 Protection Scope & Dual-Threshold Legal Harmonization
  // ============================================================================
  describe('Under-18 Protection Scope (DPDP Act 2023 Sec 9 & COPPA Harmonization)', () => {
    it('classifies both under-13 (CHILD) and 13-17 (TEEN) as protected minor cohorts under age 18', () => {
      const now = new Date();
      const currentYear = now.getUTCFullYear();

      // Under 13: COPPA child & DPDP child
      const childBirthMonth = `${currentYear - 11}-05`;
      expect(safetyService.classifyAgeBracket(childBirthMonth)).toBe('CHILD');

      // 13-17: DPDP minor / UK AADC teen cohort
      const teenBirthMonth = `${currentYear - 15}-08`;
      expect(safetyService.classifyAgeBracket(teenBirthMonth)).toBe('TEEN');

      // 18+: Full legal majority
      const adultBirthMonth = `${currentYear - 19}-02`;
      expect(safetyService.classifyAgeBracket(adultBirthMonth)).toBe('ADULT');
    });

    it('fails closed to UNKNOWN for undeclared, missing, or malformed age inputs', () => {
      expect(safetyService.classifyAgeBracket(null)).toBe('UNKNOWN');
      expect(safetyService.classifyAgeBracket(undefined)).toBe('UNKNOWN');
      expect(safetyService.classifyAgeBracket('')).toBe('UNKNOWN');
      expect(safetyService.classifyAgeBracket('invalid-format')).toBe('UNKNOWN');
      expect(safetyService.classifyAgeBracket('2008-13')).toBe('UNKNOWN');
      expect(safetyService.classifyAgeBracket('2008-00')).toBe('UNKNOWN');
    });

    it('applies mandatory private profile default to ALL minors under 18 upon age declaration', async () => {
      const now = new Date();
      const childBirth = `${now.getUTCFullYear() - 10}-03`;
      const teenBirth = `${now.getUTCFullYear() - 16}-07`;

      // Test Child (< 13)
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { birth_year_month: null, age_assurance_level: 'NONE' },
                }),
              }),
            }),
            upsert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        if (table === 'profiles') {
          return {
            update: vi.fn().mockImplementation((payload) => {
              expect(payload.is_private).toBe(true);
              expect(payload.age_bracket).toBe('CHILD');
              expect(payload.messaging_permission).toBe('GUARDIAN_APPROVED');
              return { eq: vi.fn().mockResolvedValue({ error: null }) };
            }),
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { age_bracket: 'CHILD', messaging_permission: 'GUARDIAN_APPROVED', is_private: true },
                }),
              }),
            }),
          };
        }
        return {};
      });

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { age_bracket: 'CHILD', messaging_permission: 'GUARDIAN_APPROVED', is_private: true },
                }),
              }),
            }),
          };
        }
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { birth_year_month: childBirth, age_assurance_level: 'DECLARED', guardian_id: null, is_child_safety_officer: false },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const childRes = await safetyService.declareAge('minor-child-1', { birth_year_month: childBirth });
      expect(childRes.age_bracket).toBe('CHILD');
      expect(childRes.is_private).toBe(true);
      expect(childRes.messaging_permission).toBe('GUARDIAN_APPROVED');

      // Test Teen (13-17)
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { birth_year_month: null, age_assurance_level: 'NONE' },
                }),
              }),
            }),
            upsert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        if (table === 'profiles') {
          return {
            update: vi.fn().mockImplementation((payload) => {
              expect(payload.is_private).toBe(true);
              expect(payload.age_bracket).toBe('TEEN');
              expect(payload.messaging_permission).toBe('VERIFIED_EDUCATORS_WITH_NEXUS');
              return { eq: vi.fn().mockResolvedValue({ error: null }) };
            }),
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { age_bracket: 'TEEN', messaging_permission: 'VERIFIED_EDUCATORS_WITH_NEXUS', is_private: true },
                }),
              }),
            }),
          };
        }
        return {};
      });

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { age_bracket: 'TEEN', messaging_permission: 'VERIFIED_EDUCATORS_WITH_NEXUS', is_private: true },
                }),
              }),
            }),
          };
        }
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { birth_year_month: teenBirth, age_assurance_level: 'DECLARED', guardian_id: null, is_child_safety_officer: false },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const teenRes = await safetyService.declareAge('minor-teen-1', { birth_year_month: teenBirth });
      expect(teenRes.age_bracket).toBe('TEEN');
      expect(teenRes.is_private).toBe(true);
      expect(teenRes.messaging_permission).toBe('VERIFIED_EDUCATORS_WITH_NEXUS');
    });
  });

  // ============================================================================
  // 2. Unauthorized Adult-to-Minor Contact Rejection
  // ============================================================================
  describe('Unauthorized Adult-to-Minor Contact Boundaries', () => {
    it('rejects adding approved contact for child when caller is not the verified guardian', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { guardian_id: 'real-guardian-uuid' },
            }),
          }),
        }),
      });

      // Attempt by arbitrary adult
      await expect(
        safetyService.addApprovedContact('arbitrary-adult-uuid', 'child-uuid', {
          approved_user_id: 'arbitrary-adult-uuid',
          relationship: 'PEER_FAMILY_FRIEND',
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects contact addition if guardian consent scope specifically prohibits educator messaging', async () => {
      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { guardian_id: 'guardian-uuid' } }),
              }),
            }),
          };
        }
        if (table === 'guardian_consents') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      status: 'ACTIVE',
                      scope: { direct_messaging_educators: false, direct_messaging_peers: true },
                      expires_at: new Date(Date.now() + 86400000).toISOString(),
                    },
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      });

      await expect(
        safetyService.addApprovedContact('guardian-uuid', 'child-uuid', {
          approved_user_id: 'educator-uuid',
          relationship: 'VERIFIED_EDUCATOR',
        })
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ============================================================================
  // 3. Guardian Consent Token Expiry & Revocation
  // ============================================================================
  describe('Guardian Consent Token Expiration & Revocation Safety', () => {
    it('sets guardian consent token expiry to exactly 72 hours from issuance', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: { age_bracket: 'CHILD' } }),
          }),
        }),
      });

      let insertedPayload: any = null;
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'guardian_consents') {
          return {
            insert: vi.fn().mockImplementation((payload) => {
              insertedPayload = payload;
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: 'consent-72h-1', expires_at: payload.expires_at },
                    error: null,
                  }),
                }),
              };
            }),
          };
        }
        if (table === 'email_outbox_jobs') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        return {
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      });

      const beforeTime = Date.now();
      const res = await safetyService.requestGuardianConsent('child-user-1', {
        guardian_email: 'guardian@family.org',
      });

      expect(res.consent_id).toBe('consent-72h-1');
      expect(insertedPayload).toBeDefined();

      const expiresAt = new Date(insertedPayload.expires_at).getTime();
      const deltaHours = (expiresAt - beforeTime) / (1000 * 60 * 60);
      expect(deltaHours).toBeGreaterThanOrEqual(71.9);
      expect(deltaHours).toBeLessThanOrEqual(72.1);
    });

    it('rejects redeeming an expired guardian consent token via database RPC', async () => {
      mockSupabaseClient.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Invalid, expired, or previously redeemed consent token.' },
      });

      await expect(
        safetyService.redeemGuardianConsent(
          'guardian-user-1',
          { token: 'expired-or-invalid-token-value-12345' },
          'mock-bearer-jwt'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('clears guardian consent and propagates revocation through database RPC', async () => {
      mockSupabaseClient.rpc.mockResolvedValue({
        data: true,
        error: null,
      });

      const result = await safetyService.revokeGuardianConsent(
        'guardian-user-1',
        { consent_id: 'consent-active-1', reason: 'Guardian requested complete revocation' },
        'mock-bearer-jwt'
      );

      expect(result.success).toBe(true);
      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith('revoke_guardian_consent', {
        p_consent_id: 'consent-active-1',
        p_revoking_user_id: 'guardian-user-1',
        p_reason: 'Guardian requested complete revocation',
      });
    });
  });

  // ============================================================================
  // 4. Minor Profile Privacy Preservation & Self-Elevation Prevention
  // ============================================================================
  describe('Minor Profile Privacy Preservation & Anti-Tampering', () => {
    it('strictly forbids a declared minor from self-elevating their age to adult', async () => {
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    birth_year_month: '2012-04',
                    age_assurance_level: 'DECLARED',
                  },
                }),
              }),
            }),
          };
        }
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: { age_bracket: 'CHILD' } }),
              }),
            }),
          };
        }
        return {};
      });

      await expect(
        safetyService.declareAge('child-uuid', { birth_year_month: '1995-01' })
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ============================================================================
  // 5. Role Escalation Prevention: ChildSafetyOfficerGuard Separation of Duties
  // ============================================================================
  describe('ChildSafetyOfficerGuard Separation of Duties', () => {
    let guard: ChildSafetyOfficerGuard;

    beforeEach(() => {
      guard = new ChildSafetyOfficerGuard(mockDatabaseService);
    });

    it('rejects unauthenticated requests with HTTP 403 Forbidden', async () => {
      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ user: undefined }),
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(ForbiddenException);
    });

    it('rejects general administrator accounts lacking explicit is_child_safety_officer flag', async () => {
      const adminUser: AuthenticatedUser = {
        id: 'general-admin-uuid',
        email: 'admin@learnova.edu',
        role: 'ADMIN' as UserRole,
        dbRole: 'authenticated',
        app_metadata: {},
      };

      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ user: adminUser }),
        }),
      } as unknown as ExecutionContext;

      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { is_child_safety_officer: false },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { is_banned: false, is_tombstoned: false },
                error: null,
              }),
            }),
          }),
        };
      });

      await expect(guard.canActivate(mockContext)).rejects.toThrow(ForbiddenException);
    });

    it('permits authorized Child Safety Officers with is_child_safety_officer = true', async () => {
      const csoUser: AuthenticatedUser = {
        id: 'cso-officer-uuid',
        email: 'cso@learnova.edu',
        role: 'ADMIN' as UserRole,
        dbRole: 'authenticated',
        app_metadata: {},
      };

      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ user: csoUser }),
        }),
      } as unknown as ExecutionContext;

      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { is_child_safety_officer: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { is_banned: false, is_tombstoned: false },
                error: null,
              }),
            }),
          }),
        };
      });

      const allowed = await guard.canActivate(mockContext);
      expect(allowed).toBe(true);
    });
  });
});
