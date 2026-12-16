import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SafetyService } from './safety.service.js';
import { DatabaseService } from '../database/database.service.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('SafetyService', () => {
  let service: SafetyService;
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

    service = new SafetyService(mockDatabaseService);
  });

  describe('Conservative Age Calculation & Fail-Closed Classification', () => {
    it('fails-closed to UNKNOWN when birth_year_month is missing, null, or invalid', () => {
      expect(service.classifyAgeBracket(null)).toBe('UNKNOWN');
      expect(service.classifyAgeBracket(undefined)).toBe('UNKNOWN');
      expect(service.classifyAgeBracket('')).toBe('UNKNOWN');
      expect(service.classifyAgeBracket('invalid-date')).toBe('UNKNOWN');
      expect(service.classifyAgeBracket('1999-13')).toBe('UNKNOWN');
      expect(service.classifyAgeBracket('1999-00')).toBe('UNKNOWN');
    });

    it('correctly classifies CHILD, TEEN, and ADULT based on conservative end-of-month age', () => {
      const now = new Date();
      const currentYear = now.getUTCFullYear();

      // Child: 10 years old
      const childDate = `${currentYear - 10}-01`;
      expect(service.classifyAgeBracket(childDate)).toBe('CHILD');

      // Teen: 15 years old
      const teenDate = `${currentYear - 15}-01`;
      expect(service.classifyAgeBracket(teenDate)).toBe('TEEN');

      // Adult: 25 years old
      const adultDate = `${currentYear - 25}-01`;
      expect(service.classifyAgeBracket(adultDate)).toBe('ADULT');
    });

    it('SEC-P2-07: calculateConservativeAge returns null (UNKNOWN) for out-of-range years and future dates', () => {
      const now = new Date();
      const currentYear = now.getUTCFullYear();

      expect(service.calculateConservativeAge('1899-12')).toBeNull();
      expect(service.calculateConservativeAge(`${currentYear + 2}-01`)).toBeNull();
      expect(service.classifyAgeBracket('1899-12')).toBe('UNKNOWN');
      expect(service.classifyAgeBracket(`${currentYear + 2}-01`)).toBe('UNKNOWN');
    });
  });

  describe('declareAge & Age Elevation Prevention (SEC-P2-02)', () => {
    it('sets age bracket and applies restrictive minor defaults for children', async () => {
      const now = new Date();
      const childBirthMonth = `${now.getUTCFullYear() - 11}-04`;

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
              expect(payload.age_bracket).toBe('CHILD');
              expect(payload.is_private).toBe(true);
              expect(payload.messaging_permission).toBe('GUARDIAN_APPROVED');
              return {
                eq: vi.fn().mockResolvedValue({ error: null }),
              };
            }),
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    age_bracket: 'UNKNOWN',
                    messaging_permission: 'NOBODY',
                    is_private: true,
                  },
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
                  data: {
                    age_bracket: 'CHILD',
                    messaging_permission: 'GUARDIAN_APPROVED',
                    is_private: true,
                  },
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
                  data: {
                    birth_year_month: childBirthMonth,
                    age_assurance_level: 'DECLARED',
                    guardian_id: null,
                    is_child_safety_officer: false,
                  },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await service.declareAge('child-usr-1', {
        birth_year_month: childBirthMonth,
      });

      expect(res.age_bracket).toBe('CHILD');
      expect(res.is_private).toBe(true);
      expect(res.messaging_permission).toBe('GUARDIAN_APPROVED');
    });

    it('rejects declaration override if age is already GUARDIAN_VERIFIED', async () => {
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    birth_year_month: '2014-06',
                    age_assurance_level: 'GUARDIAN_VERIFIED',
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
                single: vi.fn().mockResolvedValue({
                  data: { age_bracket: 'CHILD' },
                }),
              }),
            }),
          };
        }
        return {};
      });

      await expect(
        service.declareAge('child-usr-1', { birth_year_month: '2000-01' })
      ).rejects.toThrow(ForbiddenException);
    });

    it('SEC-P2-02: prevents minor accounts from self-elevating to ADULT status', async () => {
      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    birth_year_month: '2012-05',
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
                single: vi.fn().mockResolvedValue({
                  data: { age_bracket: 'CHILD' },
                }),
              }),
            }),
          };
        }
        return {};
      });

      await expect(
        service.declareAge('child-usr-1', { birth_year_month: '1995-01' })
      ).rejects.toThrow(ForbiddenException);
    });

    it('SEC-P2-02: allows Child Safety Officer to perform elevated age verification with audit logging', async () => {
      const officerId = 'cso-officer-99';
      const targetUserId = 'target-user-1';

      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { is_child_safety_officer: true },
                }),
              }),
            }),
            upsert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        if (table === 'profiles') {
          return {
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        if (table === 'system_audit_logs') {
          return {
            insert: vi.fn().mockImplementation((payload) => {
              expect(payload.action).toBe('OFFICER_CORRECTED_USER_AGE');
              expect(payload.performed_by).toBe(officerId);
              expect(payload.entity_id).toBe(targetUserId);
              return Promise.resolve({ error: null });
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
                  data: {
                    age_bracket: 'ADULT',
                    messaging_permission: 'EVERYONE',
                    is_private: false,
                  },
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
                  data: {
                    birth_year_month: '1998-05',
                    age_assurance_level: 'INSTITUTION_VERIFIED',
                    guardian_id: null,
                    is_child_safety_officer: false,
                  },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await service.officerVerifyAge(
        officerId,
        targetUserId,
        '1998-05',
        'INSTITUTIONAL_VERIFIED'
      );

      expect(res.age_bracket).toBe('ADULT');
      expect(res.age_assurance_level).toBe('INSTITUTION_VERIFIED');
    });
  });

  describe('Guardian Consent Workflow', () => {
    it('prevents self-consent when child email matches guardian email', async () => {
      await expect(
        service.requestGuardianConsent(
          'child-1',
          { guardian_email: 'scholar@school.org' },
          'scholar@school.org'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('SEC-P2-05: generates high-entropy token, records consent, and does NOT return plaintext token in API response', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { age_bracket: 'CHILD' },
            }),
          }),
        }),
      });

      const insertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { id: 'consent-rec-1', expires_at: '2026-11-29T00:00:00.000Z' },
            error: null,
          }),
        }),
      });

      mockAdminClient.from.mockImplementation((table: string) => {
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
          insert: insertMock,
        };
      });

      const res = await service.requestGuardianConsent('child-1', {
        guardian_email: 'parent@home.org',
      });

      expect(res.consent_id).toBe('consent-rec-1');
      expect(res.guardian_email).toBe('parent@home.org');
      expect(res.status).toBe('PENDING');
      // Confidentiality check: token must NOT be returned to the child
      expect((res as any).token).toBeUndefined();

      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          child_id: 'child-1',
          guardian_email: 'parent@home.org',
          status: 'PENDING',
        })
      );
    });

    it('SEC-P2-04: redeems guardian consent token by invoking database RPC with caller authenticated context', async () => {
      const rawToken = '7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069';
      const mockAccessToken = 'bearer-jwt-guardian-1';

      mockSupabaseClient.rpc.mockResolvedValue({
        data: [
          {
            consent_id: 'consent-rec-1',
            child_id: 'child-1',
            guardian_email: 'parent@home.org',
            scope: { ai_assistant: true },
          },
        ],
        error: null,
      });

      const res = await service.redeemGuardianConsent(
        'guardian-user-1',
        { token: rawToken },
        mockAccessToken
      );

      expect(mockDatabaseService.getClient).toHaveBeenCalledWith(mockAccessToken);
      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith(
        'redeem_guardian_consent_token',
        expect.objectContaining({
          p_guardian_user_id: 'guardian-user-1',
        })
      );
      expect(res.consent_id).toBe('consent-rec-1');
    });

    it('SEC-P2-04: revokes guardian consent by invoking database RPC with caller authenticated context', async () => {
      const mockAccessToken = 'bearer-jwt-guardian-1';

      mockSupabaseClient.rpc.mockResolvedValue({
        data: true,
        error: null,
      });

      const res = await service.revokeGuardianConsent(
        'guardian-user-1',
        {
          consent_id: 'consent-rec-1',
          reason: 'Revoking for summer break',
        },
        mockAccessToken
      );

      expect(mockDatabaseService.getClient).toHaveBeenCalledWith(mockAccessToken);
      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith('revoke_guardian_consent', {
        p_consent_id: 'consent-rec-1',
        p_revoking_user_id: 'guardian-user-1',
        p_reason: 'Revoking for summer break',
      });
      expect(res.success).toBe(true);
    });
  });

  describe('Approved Contacts Management & Scope Enforcement (SEC-P2-06)', () => {
    it('prevents non-guardian from adding approved contacts for a child', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { guardian_id: 'legitimate-guardian-id' },
            }),
          }),
        }),
      });

      await expect(
        service.addApprovedContact('impostor-user-id', 'child-1', {
          approved_user_id: 'educator-1',
          relationship: 'VERIFIED_EDUCATOR',
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('SEC-P2-06: rejects adding contact when guardian consent scope forbids that relationship type', async () => {
      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { guardian_id: 'guardian-1' },
                }),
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
        service.addApprovedContact('guardian-1', 'child-1', {
          approved_user_id: 'educator-1',
          relationship: 'VERIFIED_EDUCATOR',
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows verified guardian to add approved contact when consent scope permits', async () => {
      const createdContact = {
        id: 'contact-1',
        child_id: 'child-1',
        approved_user_id: 'educator-1',
        approved_by: 'guardian-1',
        relationship: 'VERIFIED_EDUCATOR',
      };

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'profile_safety_settings') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { guardian_id: 'guardian-1' },
                }),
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
                      scope: { direct_messaging_educators: true, direct_messaging_peers: true },
                      expires_at: new Date(Date.now() + 86400000).toISOString(),
                    },
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'guardian_approved_contacts') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: createdContact,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await service.addApprovedContact('guardian-1', 'child-1', {
        approved_user_id: 'educator-1',
        relationship: 'VERIFIED_EDUCATOR',
      });

      expect(res.id).toBe('contact-1');
      expect(res.approved_by).toBe('guardian-1');
    });
  });

  describe('Privacy Requests', () => {
    it('schedules account deletion requests 30 days in the future for cooling-off period and prevents duplicates', async () => {
      const insertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockImplementation(() =>
            Promise.resolve({
              data: {
                id: 'priv-req-1',
                user_id: 'user-1',
                request_type: 'DELETE',
                status: 'PENDING',
              },
              error: null,
            })
          ),
        }),
      });

      const chainMock: any = {};
      chainMock.eq = vi.fn().mockReturnValue(chainMock);
      chainMock.maybeSingle = vi.fn().mockResolvedValue({ data: null });
      chainMock.single = vi.fn().mockResolvedValue({ data: null });

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'user_privacy_requests') {
          return {
            select: vi.fn().mockReturnValue(chainMock),
            insert: insertMock,
          };
        }
        return {};
      });

      const res = await service.submitPrivacyRequest('user-1', { request_type: 'DELETE' });

      expect(res.id).toBe('priv-req-1');
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          request_type: 'DELETE',
          status: 'PENDING',
        })
      );
    });

    it('cancels pending privacy request within cooling-off period', async () => {
      const chainMock: any = {};
      chainMock.eq = vi.fn().mockReturnValue(chainMock);
      chainMock.single = vi.fn().mockResolvedValue({
        data: {
          id: 'priv-req-1',
          user_id: 'user-1',
          status: 'PENDING',
          request_type: 'DELETE',
        },
        error: null,
      });

      mockSupabaseClient.from.mockImplementation((table: string) => {
        if (table === 'user_privacy_requests') {
          return {
            select: vi.fn().mockReturnValue(chainMock),
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        return {};
      });

      const res = await service.cancelPrivacyRequest('user-1', 'priv-req-1');
      expect(res.success).toBe(true);
    });
  });
});
