import { ForbiddenException } from '@nestjs/common';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserRole } from '@platform/types';
import { SafetyService } from './safety.service.js';
import { SafetyController } from './safety.controller.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { AiService } from '../ai/ai.service.js';
import { AdminGuard } from '../moderation/guards/admin.guard.js';
import { CreatorEligibilityService } from '../creator-eligibility/creator-eligibility.service.js';
import { MonetizationService } from '../monetization/monetization.service.js';
import { ProfilesService } from '../profiles/profiles.service.js';

describe('Phase 10 Critical Pre-Staging Defect Closure', () => {
  beforeEach(() => {
    delete process.env.FOUNDER_USER_ID;
  });

  it('writes actor_id and metadata (not performed_by/payload) to system_audit_logs in SafetyService.officerVerifyAge', async () => {
    const auditInserts: any[] = [];
    const chain = (data: any) => {
      const obj: any = {
        select: () => obj,
        eq: () => obj,
        upsert: () => Promise.resolve({ data: null, error: null }),
        update: () => obj,
        insert: (row: any) => {
          auditInserts.push(row);
          return Promise.resolve({ data: null, error: null });
        },
        single: () => Promise.resolve({ data, error: null }),
        maybeSingle: () => Promise.resolve({ data, error: null }),
      };
      return obj;
    };

    const db: any = {
      getAdminClient: () => ({
        from: (table: string) => {
          if (table === 'profile_safety_settings') {
            return chain({ is_child_safety_officer: true, age_assurance_level: 'INSTITUTIONAL_VERIFIED' });
          }
          if (table === 'profiles') {
            return chain({ age_bracket: 'CHILD', messaging_permission: 'GUARDIAN_APPROVED', is_private: true });
          }
          return chain(null);
        },
      }),
      getClient: () => ({
        from: (table: string) => {
          if (table === 'profiles') {
            return chain({ age_bracket: 'CHILD', messaging_permission: 'GUARDIAN_APPROVED', is_private: true });
          }
          return chain({ birth_year_month: '2016-05', age_assurance_level: 'INSTITUTIONAL_VERIFIED', is_child_safety_officer: false });
        },
      }),
    };

    const service = new SafetyService(db);
    await service.officerVerifyAge('officer-1', 'child-1', '2016-05', 'INSTITUTIONAL_VERIFIED');

    expect(auditInserts).toHaveLength(1);
    expect(auditInserts[0].actor_id).toBe('officer-1');
    expect(auditInserts[0].metadata).toMatchObject({ age_bracket: 'CHILD', assurance_level: 'INSTITUTIONAL_VERIFIED' });
    expect(auditInserts[0].performed_by).toBeUndefined();
    expect(auditInserts[0].payload).toBeUndefined();
  });

  it('forwards caller bearer accessToken from SafetyController to SafetyService', async () => {
    const safetyService: any = {
      getMySafetySettings: vi.fn().mockResolvedValue({}),
      getMyPrivacyRequests: vi.fn().mockResolvedValue([]),
      submitPrivacyRequest: vi.fn().mockResolvedValue({ id: 'req-1' }),
      cancelPrivacyRequest: vi.fn().mockResolvedValue({ success: true }),
    };
    const controller = new SafetyController(safetyService);
    const req: any = { headers: { authorization: 'Bearer user-jwt-123' } };
    const user: any = { id: 'user-1', email: 'user@example.com' };

    await controller.getMySafetySettings(user, req);
    await controller.getMyPrivacyRequests(user, req);
    await controller.submitPrivacyRequest(user, req, { request_type: 'EXPORT' } as any);
    await controller.cancelPrivacyRequest(user, 'req-1', req);

    expect(safetyService.getMySafetySettings).toHaveBeenCalledWith('user-1', 'user-jwt-123');
    expect(safetyService.getMyPrivacyRequests).toHaveBeenCalledWith('user-1', 'user-jwt-123');
    expect(safetyService.submitPrivacyRequest).toHaveBeenCalledWith('user-1', { request_type: 'EXPORT' }, 'user-jwt-123');
    expect(safetyService.cancelPrivacyRequest).toHaveBeenCalledWith('user-1', 'req-1', 'user-jwt-123');
  });

  it('uses metadata/actor_id in ModerationService.getForensicEvidence and returns sanitized enforcement actions', async () => {
    const filters: Array<[string, unknown]> = [];
    const auditInserts: any[] = [];
    const clientMock: any = {
      from: (table: string) => {
        const q: any = {
          select: () => q,
          eq: () => q,
          neq: () => q,
          order: () => q,
          limit: () =>
            Promise.resolve({
              data: [
                {
                  id: 'rep-1',
                  target_type: 'USER',
                  target_id: 'target-user',
                  reporter_id: 'reporter-secret',
                  status: 'RESOLVED',
                  appeal_status: 'NONE',
                },
              ],
              error: null,
            }),
          filter: (col: string, _op: string, val: unknown) => {
            filters.push([col, val]);
            return q;
          },
          maybeSingle: () =>
            Promise.resolve({
              data: { id: 'log-1', metadata: { report_id: 'rep-1', original_content: 'archived' } },
              error: null,
            }),
          insert: (row: any) => {
            auditInserts.push(row);
            return Promise.resolve({ data: null, error: null });
          },
        };
        return q;
      },
    };
    const db: any = {
      getClient: vi.fn().mockReturnValue(clientMock),
      getAdminClient: vi.fn().mockReturnValue(clientMock),
    };

    const service = new ModerationService(db);
    const evidence = await service.getForensicEvidence('rep-1', 'cso-1', 'cso-jwt');
    expect(db.getClient).toHaveBeenCalledWith('cso-jwt');
    expect(filters).toContainEqual(['metadata->>report_id', 'rep-1']);
    expect(auditInserts[0].actor_id).toBe('cso-1');
    expect(auditInserts[0].performed_by).toBeUndefined();
    expect(evidence).toEqual({ report_id: 'rep-1', original_content: 'archived' });

    const enforcement = await service.getMyEnforcementActions('target-user', 'target-jwt');
    expect(enforcement).toHaveLength(1);
    expect((enforcement[0] as any).reporter_id).toBe('[REDACTED]');
  });

  it('enforces SafetyPolicyService.assertCanPerformAction in AiService.generateAssessment', async () => {
    const safetyPolicy: any = {
      assertCanPerformAction: vi.fn().mockRejectedValue(new ForbiddenException('Policy restricted')),
    };
    const aiService = new AiService(
      { getClient: vi.fn() } as any,
      { generateAssessment: vi.fn() } as any,
      { normalizeAgeGroup: vi.fn(), evaluateContent: vi.fn() } as any,
      safetyPolicy
    );

    await expect(
      aiService.generateAssessment('restricted-user', { topic: 'Algebra' } as any, 'jwt')
    ).rejects.toThrow(ForbiddenException);
    expect(safetyPolicy.assertCanPerformAction).toHaveBeenCalledWith(
      'restricted-user',
      'ACCESS_AI_ASSISTANT'
    );
  });

  it('enforces least-privilege FOUNDER separation, valid UUID pin, aal2 extraction, and Founder entitlement isolation', async () => {
    const founderUuid = '11111111-1111-4111-8111-111111111111';
    process.env.FOUNDER_USER_ID = founderUuid;
    const makeProfileDb = (role: string) => ({
      getAdminClient: () => ({
        from: (table: string) => {
          const q: any = {
            select: () => q,
            eq: () => q,
            maybeSingle: () =>
              Promise.resolve({
                data:
                  table === 'profiles'
                    ? { id: founderUuid, role, is_banned: false, is_tombstoned: false }
                    : null,
                error: null,
              }),
          };
          return q;
        },
      }),
      getClient: () => ({
        from: (table: string) => {
          const q: any = {
            select: () => q,
            eq: () => q,
            single: () =>
              Promise.resolve({
                data:
                  table === 'profiles'
                    ? { id: founderUuid, username: 'founder', role, is_banned: false, is_tombstoned: false, is_private: false }
                    : null,
                error: null,
              }),
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
          };
          return q;
        },
      }),
    });

    const founderDb: any = makeProfileDb('FOUNDER');

    // Without @AllowPinnedFounder metadata, AdminGuard denies FOUNDER (least-privilege separation)
    const noPermReflector: any = { getAllAndOverride: () => undefined };
    const strictGuard = new AdminGuard(founderDb, noPermReflector);
    expect(() =>
      strictGuard.canActivate({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user: { id: founderUuid, role: UserRole.FOUNDER } }) }),
      } as any)
    ).toThrow(ForbiddenException);

    // With explicit @AllowPinnedFounder metadata, pinned FOUNDER is allowed while unpinned FOUNDER is denied
    const modReflector: any = { getAllAndOverride: () => ['MODERATION_READ'] };
    const modGuard = new AdminGuard(founderDb, modReflector);
    await expect(
      modGuard.canActivate({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user: { id: founderUuid, role: UserRole.FOUNDER } }) }),
      } as any)
    ).resolves.toBe(true);
    expect(() =>
      modGuard.canActivate({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user: { id: '22222222-2222-4222-8222-222222222222', role: UserRole.FOUNDER } }) }),
      } as any)
    ).toThrow(ForbiddenException);

    // CreatorEligibilityService.assertIsActiveAdmin remains strictly ADMIN-only
    const creatorService = new CreatorEligibilityService(founderDb);
    await expect(creatorService.assertIsActiveAdmin(founderUuid)).rejects.toThrow(ForbiddenException);

    // Monetization entitlement requires valid matching FOUNDER_USER_ID pin + DB role
    const monetization = new MonetizationService(founderDb, {} as any, {} as any);
    await expect(monetization.verifyCourseAccessEntitlement(founderUuid, 'course-1')).resolves.toBe(true);
    const ent = await monetization.getUserEntitlement(founderUuid);
    expect(ent.tier).toBe('ENTERPRISE');

    delete process.env.FOUNDER_USER_ID;
    await expect(monetization.verifyCourseAccessEntitlement(founderUuid, 'course-1')).resolves.toBe(false);
    const unpinnedEnt = await monetization.getUserEntitlement(founderUuid);
    expect(unpinnedEnt.tier).toBe('FREE');

    const studentDb: any = makeProfileDb('STUDENT');
    const monetizationStudent = new MonetizationService(studentDb, {} as any, {} as any);
    const studentEnt = await monetizationStudent.getUserEntitlement('student-1');
    expect(studentEnt.tier).toBe('FREE');

    const profiles = new ProfilesService(founderDb);
    const founderProfile: any = await profiles.getProfileByUsername('founder', founderUuid);
    expect(founderProfile.is_founder).toBe(true);
    expect(founderProfile.founder_badge).toBe('FOUNDER');
  });
});
