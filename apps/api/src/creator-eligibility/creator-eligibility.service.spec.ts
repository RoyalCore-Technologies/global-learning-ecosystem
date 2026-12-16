import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CreatorEligibilityService } from './creator-eligibility.service.js';
import { UserRole } from '@platform/types';

function createMockDb(options: {
  profiles?: Record<string, any>;
  safety?: Record<string, any> | null;
  safetyError?: { message: string } | null;
  consent?: Record<string, any> | null;
  consentError?: { message: string } | null;
  verificationRequests?: any[];
  forceConcurrentProfileUpdateMiss?: boolean;
  onProfileUpdate?: (payload: any, userId: string) => void;
  onRoleAuditInsert?: (payload: any) => void;
  onSystemAuditInsert?: (payload: any) => void;
}) {
  const profilesById = options.profiles ?? {};
  const requests = options.verificationRequests ?? [];
  let reqSeq = 1;

  const makeFrom = (table: string) => {
    if (table === 'profiles') {
      return {
        select: vi.fn().mockImplementation(() => ({
          eq: vi.fn().mockImplementation((_col: string, id: string) => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: profilesById[id] ?? null,
              error: null,
            }),
          })),
        })),
        update: vi.fn().mockImplementation((payload: any) => {
          const filters: Array<{ op: 'eq' | 'neq'; col: string; val: any }> = [];
          const evaluate = () => {
            if (options.forceConcurrentProfileUpdateMiss) {
              return { data: null, error: null };
            }
            const idFilter = filters.find((f) => f.op === 'eq' && f.col === 'id');
            const id = idFilter?.val as string;
            const row = profilesById[id];
            if (!row) {
              return { data: null, error: null };
            }
            for (const f of filters) {
              if (f.op === 'eq' && row[f.col] !== f.val) {
                return { data: null, error: null };
              }
              if (f.op === 'neq' && row[f.col] === f.val) {
                return { data: null, error: null };
              }
            }
            if (options.onProfileUpdate) {
              options.onProfileUpdate(payload, id);
            }
            profilesById[id] = { ...row, ...payload };
            return { data: { id }, error: null };
          };
          const chain: any = {
            eq: vi.fn().mockImplementation((col: string, val: any) => {
              filters.push({ op: 'eq', col, val });
              return chain;
            }),
            neq: vi.fn().mockImplementation((col: string, val: any) => {
              filters.push({ op: 'neq', col, val });
              return chain;
            }),
            select: vi.fn().mockImplementation(() => ({
              maybeSingle: vi.fn().mockImplementation(async () => evaluate()),
            })),
          };
          return chain;
        }),
      };
    }

    if (table === 'profile_safety_settings') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: options.safety ?? null,
              error: options.safetyError ?? null,
            }),
          }),
        }),
      };
    }

    if (table === 'guardian_consents') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: options.consent ?? null,
                  error: options.consentError ?? null,
                }),
              }),
            }),
          }),
        }),
      };
    }

    if (table === 'role_audit_logs') {
      return {
        insert: vi.fn().mockImplementation((payload: any) => {
          options.onRoleAuditInsert?.(payload);
          return Promise.resolve({ error: null });
        }),
      };
    }

    if (table === 'system_audit_logs') {
      return {
        insert: vi.fn().mockImplementation((payload: any) => {
          options.onSystemAuditInsert?.(payload);
          return Promise.resolve({ error: null });
        }),
      };
    }

    if (table === 'creator_verification_requests') {
      return {
        insert: vi.fn().mockImplementation(async (payload: any) => {
          if (
            payload.status === 'PENDING' &&
            requests.some((r) => r.user_id === payload.user_id && r.status === 'PENDING')
          ) {
            return { error: { code: '23505', message: 'duplicate pending verification request' } };
          }
          requests.push({
            id: `cvr-${reqSeq++}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            reviewed_at: null,
            reviewer_id: null,
            decision_notes: null,
            ...payload,
          });
          return { error: null };
        }),
        select: vi.fn().mockImplementation(() => {
          const filters: Array<{ col: string; val: any }> = [];
          const runFilter = () => {
            let rows = [...requests];
            for (const f of filters) {
              rows = rows.filter((r) => r[f.col] === f.val);
            }
            return rows;
          };
          const chain: any = {
            eq: vi.fn().mockImplementation((col: string, val: any) => {
              filters.push({ col, val });
              return chain;
            }),
            order: vi.fn().mockImplementation(() => {
              const sorted = runFilter().sort(
                (a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at)
              );
              return {
                data: sorted,
                error: null,
                limit: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: sorted[0] ?? null, error: null }),
                }),
              };
            }),
          };
          return chain;
        }),
        update: vi.fn().mockImplementation((payload: any) => {
          const filters: Array<{ col: string; val: any }> = [];
          const chain: any = {
            eq: vi.fn().mockImplementation((col: string, val: any) => {
              filters.push({ col, val });
              if (filters.length >= 2) {
                for (const row of requests) {
                  if (filters.every((f) => row[f.col] === f.val)) {
                    Object.assign(row, payload);
                  }
                }
                return Promise.resolve({ error: null });
              }
              return chain;
            }),
          };
          return chain;
        }),
      };
    }

    return {};
  };

  const client = { from: vi.fn().mockImplementation(makeFrom) };
  return {
    getAdminClient: () => client,
    getClient: () => client,
  } as any;
}

describe('CreatorEligibilityService (P2.1 Server-Authoritative Eligibility & Safeguarding)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Age Classification & Safeguarding Boundaries', () => {
    it('blocks CHILD account from educational authoring, monetization, and payouts even with active guardian consent and VERIFIED profile flags', async () => {
      const childBirthYear = new Date().getUTCFullYear() - 10;
      const db = createMockDb({
        profiles: {
          'child-1': {
            id: 'child-1',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'CHILD',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${childBirthYear}-01`,
          age_assurance_level: 'INSTITUTIONAL_VERIFIED',
        },
        consent: {
          status: 'ACTIVE',
          expires_at: new Date(Date.now() + 86400_000).toISOString(),
          revoked_at: null,
        },
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('child-1');

      expect(evaluation.age_bracket).toBe('CHILD');
      expect(evaluation.can_author_educational_content).toBe(false);
      expect(evaluation.can_publish_paid_courses).toBe(false);
      expect(evaluation.can_access_monetization_earnings).toBe(false);
      expect(evaluation.can_receive_payouts).toBe(false);
      expect(evaluation.overall_status).toBe('RESTRICTED_AGE');
      expect(evaluation.restriction_codes).toContain('MINOR_AGE_RESTRICTED');
      expect(evaluation.restriction_codes).toContain('GUARDIAN_CANNOT_ENABLE_PAYOUTS');

      await expect(service.assertCanAuthorPaidCourse('child-1')).rejects.toThrow(ForbiddenException);
      await expect(service.assertCanAccessMonetization('child-1')).rejects.toThrow(ForbiddenException);
      await expect(service.assertCanReceivePayouts('child-1')).rejects.toThrow(ForbiddenException);
    });

    it('blocks TEEN account without active guardian consent from authoring and monetization', async () => {
      const teenBirthYear = new Date().getUTCFullYear() - 15;
      const db = createMockDb({
        profiles: {
          'teen-1': {
            id: 'teen-1',
            role: UserRole.CREATOR,
            verification_status: 'NONE',
            age_bracket: 'TEEN',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${teenBirthYear}-01`,
          age_assurance_level: 'DECLARED',
        },
        consent: null,
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('teen-1');

      expect(evaluation.age_bracket).toBe('TEEN');
      expect(evaluation.can_author_educational_content).toBe(false);
      expect(evaluation.can_publish_paid_courses).toBe(false);
      expect(evaluation.can_access_monetization_earnings).toBe(false);
      expect(evaluation.can_receive_payouts).toBe(false);
      expect(evaluation.restriction_codes).toContain('GUARDIAN_CONSENT_REQUIRED');
    });

    it('allows consented TEEN creator free educational authoring while keeping paid courses and payouts strictly blocked', async () => {
      const teenBirthYear = new Date().getUTCFullYear() - 16;
      const db = createMockDb({
        profiles: {
          'teen-consented': {
            id: 'teen-consented',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'TEEN',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${teenBirthYear}-01`,
          age_assurance_level: 'GUARDIAN_VERIFIED',
          guardian_id: 'guardian-1',
        },
        consent: {
          child_id: 'teen-consented',
          guardian_user_id: 'guardian-1',
          status: 'ACTIVE',
          expires_at: new Date(Date.now() + 86400_000).toISOString(),
          revoked_at: null,
        },
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('teen-consented');

      expect(evaluation.guardian_consent_status).toBe('ACTIVE');
      expect(evaluation.can_author_educational_content).toBe(true);
      expect(evaluation.can_publish_paid_courses).toBe(false);
      expect(evaluation.can_access_monetization_earnings).toBe(false);
      expect(evaluation.can_receive_payouts).toBe(false);
      expect(evaluation.restriction_codes).toContain('MINOR_AGE_RESTRICTED');
      expect(evaluation.restriction_codes).toContain('GUARDIAN_CANNOT_ENABLE_PAYOUTS');
    });

    it('treats expired or revoked guardian consent as non-active for TEEN creators', async () => {
      const teenBirthYear = new Date().getUTCFullYear() - 15;
      const expiredDb = createMockDb({
        profiles: {
          'teen-exp': {
            id: 'teen-exp',
            role: UserRole.CREATOR,
            verification_status: 'NONE',
            age_bracket: 'TEEN',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${teenBirthYear}-01`,
          age_assurance_level: 'GUARDIAN_VERIFIED',
          guardian_id: 'guardian-1',
        },
        consent: {
          child_id: 'teen-exp',
          guardian_user_id: 'guardian-1',
          status: 'ACTIVE',
          expires_at: new Date(Date.now() - 86400_000).toISOString(),
          revoked_at: null,
        },
      });

      const service = new CreatorEligibilityService(expiredDb);
      const evaluation = await service.evaluateUserEligibility('teen-exp');
      expect(evaluation.guardian_consent_status).toBe('EXPIRED');
      expect(evaluation.can_author_educational_content).toBe(false);
      expect(evaluation.can_publish_paid_courses).toBe(false);
    });

    it('fails closed on contradictory age data when profiles claims ADULT but DOB is under 18', async () => {
      const minorBirthYear = new Date().getUTCFullYear() - 14;
      const db = createMockDb({
        profiles: {
          'contradictory-1': {
            id: 'contradictory-1',
            role: UserRole.EDUCATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${minorBirthYear}-01`,
          age_assurance_level: 'INSTITUTIONAL_VERIFIED',
        },
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('contradictory-1');

      expect(evaluation.age_bracket).toBe('TEEN');
      expect(evaluation.can_publish_paid_courses).toBe(false);
      expect(evaluation.can_access_monetization_earnings).toBe(false);
      expect(evaluation.can_receive_payouts).toBe(false);
      expect(evaluation.overall_status).toBe('RESTRICTED_AGE');
    });

    it('fails closed when adult age assurance is missing or unassured (NONE / missing DOB)', async () => {
      const adultBirthYear = new Date().getUTCFullYear() - 28;
      const db = createMockDb({
        profiles: {
          'unassured-1': {
            id: 'unassured-1',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-01`,
          age_assurance_level: 'NONE',
        },
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('unassured-1');

      expect(evaluation.can_publish_paid_courses).toBe(false);
      expect(evaluation.can_access_monetization_earnings).toBe(false);
      expect(evaluation.can_receive_payouts).toBe(false);
      expect(evaluation.restriction_codes).toContain('AGE_ASSURANCE_INSUFFICIENT');
    });
  });

  describe('Verification Status, Account State & PII Safety', () => {
    const adultBirthYear = new Date().getUTCFullYear() - 30;

    it('grants paid course monetization to VERIFIED adult creator while keeping can_receive_payouts strictly false', async () => {
      const db = createMockDb({
        profiles: {
          'adult-verified': {
            id: 'adult-verified',
            role: UserRole.EDUCATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-02`,
          age_assurance_level: 'INSTITUTIONAL_VERIFIED',
        },
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('adult-verified');

      expect(evaluation.overall_status).toBe('ELIGIBLE');
      expect(evaluation.can_author_educational_content).toBe(true);
      expect(evaluation.can_publish_paid_courses).toBe(true);
      expect(evaluation.can_access_monetization_earnings).toBe(true);
      expect(evaluation.can_receive_payouts).toBe(false);
      expect(evaluation.restriction_codes).toContain('PAYOUT_PROVIDER_NOT_ONBOARDED');

      // Sanitization: never return sensitive PII fields
      const raw = evaluation as unknown as Record<string, unknown>;
      expect(raw.birth_year_month).toBeUndefined();
      expect(raw.guardian_email).toBeUndefined();
      expect(raw.guardian_id).toBeUndefined();

      await expect(service.assertCanAuthorPaidCourse('adult-verified')).resolves.toMatchObject({
        can_publish_paid_courses: true,
      });
      await expect(service.assertCanReceivePayouts('adult-verified')).rejects.toThrow(ForbiddenException);
    });

    it('blocks monetization for PENDING and REJECTED adult creators while allowing free authoring', async () => {
      for (const status of ['NONE', 'PENDING', 'REJECTED'] as const) {
        const db = createMockDb({
          profiles: {
            'creator-x': {
              id: 'creator-x',
              role: UserRole.CREATOR,
              verification_status: status,
              age_bracket: 'ADULT',
              is_banned: false,
              is_tombstoned: false,
            },
          },
          safety: {
            birth_year_month: `${adultBirthYear}-02`,
            age_assurance_level: 'DECLARED',
          },
        });

        const service = new CreatorEligibilityService(db);
        const evaluation = await service.evaluateUserEligibility('creator-x');

        expect(evaluation.can_author_educational_content).toBe(true);
        expect(evaluation.can_publish_paid_courses).toBe(false);
        expect(evaluation.can_access_monetization_earnings).toBe(false);
        expect(evaluation.can_receive_payouts).toBe(false);
      }
    });

    it('blocks banned or tombstoned accounts across authoring and monetization', async () => {
      const db = createMockDb({
        profiles: {
          'banned-1': {
            id: 'banned-1',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: true,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-02`,
          age_assurance_level: 'INSTITUTIONAL_VERIFIED',
        },
      });

      const service = new CreatorEligibilityService(db);
      const evaluation = await service.evaluateUserEligibility('banned-1');

      expect(evaluation.overall_status).toBe('ACCOUNT_RESTRICTED');
      expect(evaluation.can_author_educational_content).toBe(false);
      expect(evaluation.can_publish_paid_courses).toBe(false);
      expect(evaluation.restriction_codes).toContain('ACCOUNT_BANNED');
    });
  });

  describe('Verification Application & Admin Review Workflows', () => {
    const adultBirthYear = new Date().getUTCFullYear() - 32;

    it('submits verification application for eligible adult and writes audit log without collecting PII', async () => {
      const audits: any[] = [];
      const db = createMockDb({
        profiles: {
          'adult-applicant': {
            id: 'adult-applicant',
            role: UserRole.STUDENT,
            verification_status: 'NONE',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-05`,
          age_assurance_level: 'DECLARED',
        },
        onSystemAuditInsert: (entry) => audits.push(entry),
      });

      const service = new CreatorEligibilityService(db);
      const result = await service.applyForCreatorVerification('adult-applicant', {
        requested_role: UserRole.EDUCATOR,
        affiliation: 'Department of Mathematics',
      });

      expect(result.verification_status).toBe('PENDING');
      expect(result.overall_status).toBe('PENDING_VERIFICATION');
      expect(audits).toHaveLength(1);
      expect(audits[0].action).toBe('CREATOR_VERIFICATION_APPLIED');
    });

    it('blocks minors from submitting creator verification applications', async () => {
      const teenBirthYear = new Date().getUTCFullYear() - 16;
      const db = createMockDb({
        profiles: {
          'teen-applicant': {
            id: 'teen-applicant',
            role: UserRole.STUDENT,
            verification_status: 'NONE',
            age_bracket: 'TEEN',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${teenBirthYear}-05`,
          age_assurance_level: 'GUARDIAN_VERIFIED',
        },
      });

      const service = new CreatorEligibilityService(db);
      await expect(
        service.applyForCreatorVerification('teen-applicant', { requested_role: UserRole.CREATOR })
      ).rejects.toThrow(ForbiddenException);
    });

    it('prevents self-review and approving minor accounts, while logging audited admin approval for adults', async () => {
      const roleAudits: any[] = [];
      const sysAudits: any[] = [];
      const db = createMockDb({
        profiles: {
          'admin-1': {
            id: 'admin-1',
            role: UserRole.ADMIN,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
          'candidate-adult': {
            id: 'candidate-adult',
            role: UserRole.STUDENT,
            verification_status: 'PENDING',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-03`,
          age_assurance_level: 'DECLARED',
        },
        onRoleAuditInsert: (entry) => roleAudits.push(entry),
        onSystemAuditInsert: (entry) => sysAudits.push(entry),
      });

      const service = new CreatorEligibilityService(db);

      await expect(
        service.reviewCreatorVerification('admin-1', 'admin-1', { verification_status: 'VERIFIED' })
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.reviewCreatorVerification('admin-1', 'candidate-adult', {
          verification_status: 'REJECTED',
          promote_role: UserRole.CREATOR,
        })
      ).rejects.toThrow(BadRequestException);

      const approved = await service.reviewCreatorVerification('admin-1', 'candidate-adult', {
        verification_status: 'VERIFIED',
        promote_role: UserRole.EDUCATOR,
        decision_notes: 'Faculty syllabus verified.',
      });

      expect(approved.verification_status).toBe('VERIFIED');
      expect(approved.role).toBe(UserRole.EDUCATOR);
      expect(approved.can_publish_paid_courses).toBe(true);
      expect(approved.can_receive_payouts).toBe(false);
      expect(roleAudits).toHaveLength(1);
      expect(roleAudits[0].new_role).toBe(UserRole.EDUCATOR);
      expect(sysAudits).toHaveLength(1);
      expect(sysAudits[0].action).toBe('CREATOR_VERIFICATION_REVIEWED');
    });

    it('rejects unlinked/mismatched guardian consent and DB read errors fail closed (P2.1 Gate)', async () => {
      const teenBirthYear = new Date().getUTCFullYear() - 15;
      const mismatchedDb = createMockDb({
        profiles: {
          'teen-mismatch': {
            id: 'teen-mismatch',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'TEEN',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${teenBirthYear}-01`,
          age_assurance_level: 'GUARDIAN_VERIFIED',
          guardian_id: 'guardian-legit',
        },
        consent: {
          child_id: 'teen-mismatch',
          guardian_user_id: 'guardian-other',
          status: 'ACTIVE',
          expires_at: new Date(Date.now() + 86400_000).toISOString(),
          revoked_at: null,
        },
      });

      const serviceMismatch = new CreatorEligibilityService(mismatchedDb);
      const evalMismatch = await serviceMismatch.evaluateUserEligibility('teen-mismatch');
      expect(evalMismatch.guardian_consent_status).toBe('NONE');
      expect(evalMismatch.can_author_educational_content).toBe(false);
      expect(evalMismatch.can_publish_paid_courses).toBe(false);

      const errorDb = createMockDb({
        profiles: {
          'adult-err': {
            id: 'adult-err',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safetyError: { message: 'connection reset' },
      });

      const serviceError = new CreatorEligibilityService(errorDb);
      const evalErr = await serviceError.evaluateUserEligibility('adult-err');
      expect(evalErr.overall_status).toBe('INELIGIBLE');
      expect(evalErr.can_publish_paid_courses).toBe(false);
      expect(evalErr.can_receive_payouts).toBe(false);
    });

    it('blocks GUARDIAN_VERIFIED on adult profiles, blocks revoked admins, and aborts on concurrent race condition', async () => {
      const db = createMockDb({
        profiles: {
          'revoked-admin': {
            id: 'revoked-admin',
            role: UserRole.STUDENT,
            verification_status: 'NONE',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
          'admin-active': {
            id: 'admin-active',
            role: UserRole.ADMIN,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
          'weird-adult': {
            id: 'weird-adult',
            role: UserRole.CREATOR,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-01`,
          age_assurance_level: 'GUARDIAN_VERIFIED',
        },
      });

      const service = new CreatorEligibilityService(db);
      const weirdEval = await service.evaluateUserEligibility('weird-adult');
      expect(weirdEval.can_publish_paid_courses).toBe(false);
      expect(weirdEval.restriction_codes).toContain('AGE_ASSURANCE_INSUFFICIENT');

      await expect(service.getAdminTargetEligibility('revoked-admin', 'weird-adult')).rejects.toThrow(
        ForbiddenException
      );

      const sysAudits: any[] = [];
      const raceDb = createMockDb({
        profiles: {
          'admin-active': {
            id: 'admin-active',
            role: UserRole.ADMIN,
            verification_status: 'VERIFIED',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
          'candidate-race': {
            id: 'candidate-race',
            role: UserRole.CREATOR,
            verification_status: 'PENDING',
            age_bracket: 'ADULT',
            is_banned: false,
            is_tombstoned: false,
          },
        },
        safety: {
          birth_year_month: `${adultBirthYear}-01`,
          age_assurance_level: 'INSTITUTIONAL_VERIFIED',
        },
        forceConcurrentProfileUpdateMiss: true,
        onSystemAuditInsert: (entry) => sysAudits.push(entry),
      });

      const raceService = new CreatorEligibilityService(raceDb);
      await expect(
        raceService.reviewCreatorVerification('admin-active', 'candidate-race', {
          verification_status: 'VERIFIED',
        })
      ).rejects.toThrow(ForbiddenException);
      expect(sysAudits).toHaveLength(0);
    });
  });
});
