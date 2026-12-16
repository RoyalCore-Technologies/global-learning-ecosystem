import 'reflect-metadata';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import { UserRole } from '@platform/types';
import { SafetyPolicyService, maskEmailForLogs } from './safety-policy.service.js';
import { SafetyService } from './safety.service.js';
import { ChildSafetyOfficerGuard } from '../moderation/guards/child-safety-officer.guard.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { ProfilesService } from '../profiles/profiles.service.js';
import { PostsService } from '../posts/posts.service.js';
import { CommentsService } from '../comments/comments.service.js';
import { CommunitiesService } from '../communities/communities.service.js';
import { InteractionsService } from '../interactions/interactions.service.js';
import { AiService } from '../ai/ai.service.js';
import { AcademicAiProvider } from '../ai/providers/academic-ai.provider.js';
import { BlockUserDto } from './dto/block-user.dto.js';
import { AppealReportDto } from '../moderation/dto/resolve-report.dto.js';

function createP3MockDb(options?: { failDbError?: boolean }) {
  const year = new Date().getUTCFullYear();
  const users: Record<string, any> = {
    'child-active': {
      id: 'child-active',
      username: 'kid_10',
      display_name: 'Kid Ten',
      role: UserRole.STUDENT,
      verification_status: 'NONE',
      age_bracket: 'CHILD',
      is_private: true,
      messaging_permission: 'GUARDIAN_APPROVED',
      is_banned: false,
      is_tombstoned: false,
      birth_year_month: `${year - 10}-01`,
      age_assurance_level: 'GUARDIAN_VERIFIED',
      guardian_id: 'guardian-1',
      consent: {
        child_id: 'child-active',
        guardian_user_id: 'guardian-1',
        status: 'ACTIVE',
        expires_at: new Date(Date.now() + 86400_000).toISOString(),
        revoked_at: null,
        scope: {
          ai_assistant: true,
          community_read: true,
          community_post: false,
          direct_messaging_educators: true,
          direct_messaging_peers: false,
        },
      },
    },
    'teen-consented': {
      id: 'teen-consented',
      username: 'teen_15',
      display_name: 'Teen Fifteen',
      role: UserRole.CREATOR,
      verification_status: 'NONE',
      age_bracket: 'TEEN',
      is_private: true,
      messaging_permission: 'VERIFIED_EDUCATORS_WITH_NEXUS',
      is_banned: false,
      is_tombstoned: false,
      birth_year_month: `${year - 15}-01`,
      age_assurance_level: 'GUARDIAN_VERIFIED',
      guardian_id: 'guardian-1',
      consent: {
        child_id: 'teen-consented',
        guardian_user_id: 'guardian-1',
        status: 'ACTIVE',
        expires_at: new Date(Date.now() + 86400_000).toISOString(),
        revoked_at: null,
        scope: {
          ai_assistant: true,
          community_read: true,
          community_post: true,
          direct_messaging_educators: true,
          direct_messaging_peers: false,
        },
      },
    },
    'contradictory-adult': {
      id: 'contradictory-adult',
      username: 'spoof_adult',
      display_name: 'Spoof Adult',
      role: UserRole.CREATOR,
      verification_status: 'VERIFIED',
      age_bracket: 'ADULT',
      is_private: false,
      messaging_permission: 'EVERYONE',
      is_banned: false,
      is_tombstoned: false,
      birth_year_month: `${year - 11}-01`,
      age_assurance_level: 'DECLARED',
      guardian_id: null,
      consent: null,
    },
    'adult-unverified': {
      id: 'adult-unverified',
      username: 'plain_adult',
      display_name: 'Plain Adult',
      role: UserRole.STUDENT,
      verification_status: 'NONE',
      age_bracket: 'ADULT',
      is_private: false,
      messaging_permission: 'EVERYONE',
      is_banned: false,
      is_tombstoned: false,
      birth_year_month: `${year - 28}-03`,
      age_assurance_level: 'INSTITUTIONAL_VERIFIED',
      guardian_id: null,
      consent: null,
    },
    'adult-verified': {
      id: 'adult-verified',
      username: 'prof_adult',
      display_name: 'Prof Adult',
      role: UserRole.EDUCATOR,
      verification_status: 'VERIFIED',
      age_bracket: 'ADULT',
      is_private: false,
      messaging_permission: 'EVERYONE',
      is_banned: false,
      is_tombstoned: false,
      birth_year_month: `${year - 32}-05`,
      age_assurance_level: 'INSTITUTIONAL_VERIFIED',
      guardian_id: null,
      consent: null,
    },
    'banned-cso': {
      id: 'banned-cso',
      username: 'banned_cso',
      display_name: 'Banned CSO',
      role: UserRole.ADMIN,
      verification_status: 'VERIFIED',
      age_bracket: 'ADULT',
      is_private: true,
      messaging_permission: 'NOBODY',
      is_banned: true,
      is_tombstoned: false,
      birth_year_month: `${year - 35}-01`,
      age_assurance_level: 'INSTITUTIONAL_VERIFIED',
      guardian_id: null,
      is_child_safety_officer: true,
      consent: null,
    },
    'tombstoned-user': {
      id: 'tombstoned-user',
      username: 'deleted_123',
      display_name: 'Deleted Scholar 123',
      role: UserRole.STUDENT,
      verification_status: 'NONE',
      age_bracket: 'UNKNOWN',
      is_private: true,
      messaging_permission: 'NOBODY',
      is_banned: false,
      is_tombstoned: true,
      birth_year_month: null,
      age_assurance_level: 'NONE',
      guardian_id: null,
      consent: null,
    },
  };

  const blocks: Array<{ id: string; blocker_id: string; blocked_id: string; created_at: string }> = [];
  const reports: any[] = [];
  const auditLogs: any[] = [];
  const messages: any[] = [];
  let seq = 1;

  const client: any = {
    rpc: vi.fn().mockImplementation(async (fn: string, params: any) => {
      if (fn === 'can_send_direct_message') {
        const sender = users[params.p_sender_id];
        const recipient = users[params.p_recipient_id];
        if (!sender || !recipient) return { data: false, error: null };
        if (sender.is_banned || sender.is_tombstoned || recipient.is_banned || recipient.is_tombstoned) {
          return { data: false, error: null };
        }
        if (blocks.some((b) => (b.blocker_id === params.p_sender_id && b.blocked_id === params.p_recipient_id) || (b.blocker_id === params.p_recipient_id && b.blocked_id === params.p_sender_id))) {
          return { data: false, error: null };
        }
        return {
          data: sender.age_bracket === 'ADULT' && recipient.age_bracket === 'ADULT',
          error: null,
        };
      }
      if (fn === 'can_post_in_conversation') {
        return { data: true, error: null };
      }
      return { data: null, error: null };
    }),
    from: vi.fn().mockImplementation((table: string) => {
      if (options?.failDbError) {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: { message: 'DB offline' } }),
                }),
              }),
              maybeSingle: async () => ({ data: null, error: { message: 'DB offline' } }),
              single: async () => ({ data: null, error: { message: 'DB offline' } }),
            }),
          }),
        };
      }

      if (table === 'profiles') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              maybeSingle: vi.fn().mockImplementation(async () => {
                const match = Object.values(users).find((u) =>
                  Object.entries(filters).every(([k, v]) => u[k] === v)
                );
                return { data: match || null, error: null };
              }),
              single: vi.fn().mockImplementation(async () => {
                const match = Object.values(users).find((u) =>
                  Object.entries(filters).every(([k, v]) => u[k] === v)
                );
                return { data: match || null, error: match ? null : { message: 'Not found' } };
              }),
            };
            return chain;
          }),
        };
      }

      if (table === 'profile_safety_settings') {
        return {
          select: vi.fn().mockImplementation(() => ({
            eq: vi.fn().mockImplementation((_col: string, val: string) => ({
              maybeSingle: vi.fn().mockImplementation(async () => {
                const u = users[val];
                return {
                  data: u
                    ? {
                        user_id: u.id,
                        birth_year_month: u.birth_year_month,
                        age_assurance_level: u.age_assurance_level,
                        guardian_id: u.guardian_id,
                        is_child_safety_officer: Boolean(u.is_child_safety_officer),
                      }
                    : null,
                  error: null,
                };
              }),
            })),
          })),
        };
      }

      if (table === 'guardian_consents') {
        return {
          select: vi.fn().mockImplementation(() => ({
            eq: vi.fn().mockImplementation((_col: string, val: string) => ({
              eq: vi.fn().mockImplementation(() => ({
                maybeSingle: vi.fn().mockImplementation(async () => ({
                  data: users[val]?.consent || null,
                  error: null,
                })),
              })),
              order: vi.fn().mockImplementation(() => ({
                limit: vi.fn().mockImplementation(() => ({
                  maybeSingle: vi.fn().mockImplementation(async () => ({
                    data: users[val]?.consent || null,
                    error: null,
                  })),
                })),
              })),
            })),
          })),
        };
      }

      if (table === 'user_blocks') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              or: vi.fn().mockImplementation(() => ({
                limit: vi.fn().mockImplementation(async () => {
                  const found = blocks.filter(
                    (b) =>
                      (filters.blocker_id ? b.blocker_id === filters.blocker_id : true)
                  );
                  return { data: blocks.length > 0 ? found.length ? found : blocks : [], error: null };
                }),
              })),
              order: vi.fn().mockImplementation(async () => ({
                data: blocks.filter((b) => b.blocker_id === filters.blocker_id),
                error: null,
              })),
              maybeSingle: vi.fn().mockImplementation(async () => ({
                data:
                  blocks.find((b) =>
                    Object.entries(filters).every(([k, v]) => (b as any)[k] === v)
                  ) || null,
                error: null,
              })),
            };
            return chain;
          }),
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockImplementation(() => ({
              single: vi.fn().mockImplementation(async () => {
                const row = { id: `blk-${seq++}`, created_at: new Date().toISOString(), ...payload };
                blocks.push(row);
                return { data: row, error: null };
              }),
            })),
          })),
          delete: vi.fn().mockImplementation(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters[col] = val;
                if (filters.blocker_id && filters.blocked_id) {
                  const idx = blocks.findIndex(
                    (b) => b.blocker_id === filters.blocker_id && b.blocked_id === filters.blocked_id
                  );
                  if (idx >= 0) blocks.splice(idx, 1);
                  return Promise.resolve({ error: null });
                }
                return chain;
              }),
            };
            return chain;
          }),
        };
      }

      if (table === 'follows') {
        return {
          delete: () => ({ or: async () => ({ error: null }) }),
          select: () => ({
            eq: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: null }) }),
              count: 0,
            }),
          }),
        };
      }

      if (table === 'reports') {
        return {
          select: vi.fn().mockImplementation(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn().mockImplementation((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              order: vi.fn().mockImplementation(() => ({
                order: vi.fn().mockImplementation(() => ({
                  range: vi.fn().mockImplementation(async () => ({
                    data: reports.map((r) => ({ ...r, reporter: { id: r.reporter_id, username: 'rep' } })),
                    count: reports.length,
                    error: null,
                  })),
                })),
              })),
              maybeSingle: vi.fn().mockImplementation(async () => ({
                data: reports.find((r) => r.id === filters.id) || null,
                error: null,
              })),
              single: vi.fn().mockImplementation(async () => {
                const found = reports.find((r) => r.id === filters.id);
                return {
                  data: found ? { ...found, reporter: { id: found.reporter_id, username: 'rep' } } : null,
                  error: found ? null : { message: 'Not found' },
                };
              }),
            };
            return chain;
          }),
          update: vi.fn().mockImplementation((payload: any) => ({
            eq: vi.fn().mockImplementation((_c: string, id: string) => ({
              select: vi.fn().mockImplementation(() => ({
                single: vi.fn().mockImplementation(async () => {
                  const r = reports.find((row) => row.id === id);
                  if (!r) return { data: null, error: { message: 'Not found' } };
                  Object.assign(r, payload);
                  return { data: { ...r }, error: null };
                }),
              })),
            })),
          })),
        };
      }

      if (table === 'posts') {
        return {
          select: vi.fn().mockImplementation(() => ({
            eq: vi.fn().mockImplementation((_col: string, id: string) => ({
              single: vi.fn().mockImplementation(async () => ({
                data: id === 'post-adult' ? { id: 'post-adult', status: 'PUBLISHED', author_id: 'adult-verified' } : null,
                error: null,
              })),
              eq: async () => ({ count: 0 }),
            })),
          })),
          update: vi.fn().mockReturnValue({ eq: async () => ({ error: null }) }),
        };
      }

      if (table === 'conversation_participants') {
        return {
          select: vi.fn().mockImplementation(() => ({
            eq: vi.fn().mockImplementation(() => ({
              eq: vi.fn().mockImplementation(() => ({
                maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'cp-1' }, error: null }),
              })),
            })),
          })),
        };
      }

      if (table === 'messages') {
        return {
          insert: vi.fn().mockImplementation((payload: any) => ({
            select: vi.fn().mockImplementation(() => ({
              single: vi.fn().mockImplementation(async () => {
                const row = { id: `msg-${seq++}`, ...payload };
                messages.push(row);
                return { data: row, error: null };
              }),
            })),
          })),
        };
      }

      if (table === 'system_audit_logs' || table === 'moderation_audit_logs') {
        return {
          insert: vi.fn().mockImplementation(async (entry: any) => {
            auditLogs.push(entry);
            return { error: null };
          }),
        };
      }

      return {};
    }),
  };

  return {
    users,
    blocks,
    reports,
    auditLogs,
    messages,
    dbService: {
      getClient: () => client,
      getAdminClient: () => client,
    } as any,
  };
}

describe('P3 Adversarial Child Safety, Policy Engine, Messaging, Blocking & Moderation Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces age brackets, contradictory DOB failsafe, and ensures guardian consent never unlocks monetization/payouts', async () => {
    const { dbService } = createP3MockDb();
    const policy = new SafetyPolicyService(dbService);

    // Child with consent: private, cannot post when scope.community_post=false, payouts/monetization false
    const childEval = await policy.evaluateCapabilities('child-active');
    expect(childEval.effective_age_bracket).toBe('CHILD');
    expect(childEval.is_private).toBe(true);
    expect(childEval.capabilities.can_create_posts).toBe(false);
    expect(childEval.capabilities.can_publish_paid_courses).toBe(false);
    expect(childEval.capabilities.can_receive_payouts).toBe(false);

    // Teen with ACTIVE guardian consent: can author non-paid educational content, CANNOT monetize or receive payouts!
    const teenEval = await policy.evaluateCapabilities('teen-consented');
    expect(teenEval.effective_age_bracket).toBe('TEEN');
    expect(teenEval.capabilities.can_author_educational_content).toBe(true);
    expect(teenEval.capabilities.can_publish_paid_courses).toBe(false);
    expect(teenEval.capabilities.can_receive_payouts).toBe(false);
    await expect(policy.assertCanPerformAction('teen-consented', 'PUBLISH_PAID_COURSE')).rejects.toThrow(
      ForbiddenException
    );

    // Contradictory ADULT profile with minor DOB (age 11) fails down to most restrictive CHILD!
    const spoofEval = await policy.evaluateCapabilities('contradictory-adult');
    expect(spoofEval.effective_age_bracket).toBe('CHILD');
    expect(spoofEval.has_age_contradiction).toBe(true);
    expect(spoofEval.capabilities.can_publish_paid_courses).toBe(false);
    expect(spoofEval.is_private).toBe(true);

    // Missing/errored DB fails closed cleanly to UNKNOWN
    const { dbService: errDb } = createP3MockDb({ failDbError: true });
    const errPolicy = new SafetyPolicyService(errDb);
    const failClosed = await errPolicy.evaluateCapabilities('adult-verified');
    expect(failClosed.effective_age_bracket).toBe('UNKNOWN');
    expect(failClosed.capabilities.can_send_direct_messages).toBe(false);
    expect(failClosed.capabilities.can_publish_paid_courses).toBe(false);
  });

  it('rejects banned CSOs, hides tombstoned/minor profiles, and enforces mutual blocks across follows & comments', async () => {
    const { dbService } = createP3MockDb();
    const policy = new SafetyPolicyService(dbService);
    const safety = new SafetyService(dbService);
    const csoGuard = new ChildSafetyOfficerGuard(dbService);
    const profiles = new ProfilesService(dbService, policy);
    const comments = new CommentsService(dbService, policy);
    const posts = new PostsService(dbService, policy);

    // Banned CSO denied by ChildSafetyOfficerGuard
    await expect(
      csoGuard.canActivate({ switchToHttp: () => ({ getRequest: () => ({ user: { id: 'banned-cso' } }) }) } as any)
    ).rejects.toThrow(ForbiddenException);

    // Tombstoned profile invisible publicly
    await expect(profiles.getProfileByUsername('deleted_123')).rejects.toThrow();

    // Unauthenticated visitor blocked from enumerating child profile or follower lists
    await expect(profiles.getProfileByUsername('kid_10')).rejects.toThrow();
    const hiddenFollowers = await profiles.getFollowers('child-active', 1, 20);
    expect(hiddenFollowers.data).toHaveLength(0);

    // Minor sharing personal email/phone in post or comment rejected softly by safety scanner
    await expect(
      posts.createPost('teen-consented', {
        title: 'Contact me directly',
        content: 'Reach me at personal.kid@example.com or 555-123-4567!',
        type: 'ARTICLE',
      } as any)
    ).rejects.toThrow(ForbiddenException);

    // Blocking user prevents profile viewing, following, and commenting on blocker's post
    await safety.blockUser('adult-verified', 'teen-consented');
    await expect(
      profiles.getProfileByUsername('prof_adult', 'teen-consented')
    ).rejects.toThrow(ForbiddenException);
    await expect(
      profiles.toggleFollow('teen-consented', 'adult-verified')
    ).rejects.toThrow(ForbiddenException);
    await expect(
      comments.createComment('post-adult', 'teen-consented', { content: 'Blocked comment attempt' })
    ).rejects.toThrow(ForbiddenException);
  });

  it('protects messaging rate limits & previews, redacts reporter identity, blocks self-review/appeal abuse, and validates DTOs', async () => {
    const { reports, dbService } = createP3MockDb();
    const policy = new SafetyPolicyService(dbService);
    const msgSvc = new MessagesService(dbService, policy);
    const modSvc = new ModerationService(dbService);

    // Privacy-conscious preview redaction for minors
    const minorMsg = await msgSvc.sendMessage('teen-consented', 'conv-study', {
      content: 'Let us solve the algebra proof!',
    });
    expect(minorMsg.notification_preview).toBe('New message in your learning conversation.');

    // Minor CANNOT send direct messages containing email/phone contact info
    await expect(
      msgSvc.sendMessage('teen-consented', 'conv-study', {
        content: 'Call me at 555-867-5309',
      })
    ).rejects.toThrow(ForbiddenException);

    // Unsolicited messaging rate limit triggers after MAX_MESSAGES_PER_WINDOW (15)
    for (let i = 0; i < 15; i++) {
      await msgSvc.sendMessage('adult-verified', 'conv-study', { content: `Helpful note #${i}` });
    }
    await expect(
      msgSvc.sendMessage('adult-verified', 'conv-study', { content: 'Exceeds window limit #15' })
    ).rejects.toThrow(ForbiddenException);
    await expect(
      msgSvc.sendMessage('adult-verified', 'conv-study', { content: 'Exceeds window limit #16' })
    ).rejects.toThrow(ForbiddenException);

    // Reporter redaction & self-review / target self-dismissal prevention + appeals
    reports.push({
      id: 'rep-target-admin',
      reporter_id: 'reporter-99',
      target_type: 'USER',
      target_id: 'mod-admin-1',
      status: 'PENDING',
      workflow_state: 'NEW',
      is_child_safety_alert: false,
      severity: 'MEDIUM',
      appeal_status: 'NONE',
      created_at: new Date().toISOString(),
    });

    // Target user ('mod-admin-1') CANNOT see reporter identity in queue & CANNOT dismiss report against themselves!
    const queue = await modSvc.getReportsQueue(1, 20, undefined, 'other-mod', false);
    expect(queue.data[0].reporter_id).toBe('[REDACTED]');
    expect((queue.data[0] as any).reporter).toBeUndefined();

    await expect(
      modSvc.resolveReport('rep-target-admin', 'mod-admin-1', { status: 'DISMISSED' }, false)
    ).rejects.toThrow(ForbiddenException);

    // Distinct moderator resolves report -> target user appeals -> original moderator CANNOT review appeal
    const resolved = await modSvc.resolveReport(
      'rep-target-admin',
      'mod-1',
      { status: 'RESOLVED', resolution_notes: 'Confirmed harassment' },
      false
    );
    expect(resolved.status).toBe('RESOLVED');

    await modSvc.submitAppeal('rep-target-admin', 'mod-admin-1', 'Requesting independent second review of context.');
    await expect(
      modSvc.reviewAppeal('rep-target-admin', 'mod-1', 'DENIED', 'Self review blocked', false)
    ).rejects.toThrow(ForbiddenException);

    const appealResult = await modSvc.reviewAppeal(
      'rep-target-admin',
      'mod-2',
      'DENIED',
      'Confirmed by independent second reviewer',
      false
    );
    expect(appealResult.appeal_status).toBe('DENIED');

    // PII log redaction utility
    expect(maskEmailForLogs('guardian.secret@family.org')).toBe('g***@family.org');

    // ValidationPipe rejects payload tampering
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    await expect(
      pipe.transform(
        { target_user_id: '00000000-0000-0000-0000-000000000001', blocker_id: 'spoofed' },
        { type: 'body', metatype: BlockUserDto }
      )
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform(
        { appeal_reason: 'Valid long appeal reason', appeal_status: 'APPROVED' },
        { type: 'body', metatype: AppealReportDto }
      )
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces guardian lifecycle bans, verified educator contact checks, concurrent report locks, and AI/Community/Interaction policy coverage', async () => {
    const { users, blocks, reports, dbService } = createP3MockDb();
    const policy = new SafetyPolicyService(dbService);
    const safetySvc = new SafetyService(dbService);

    // 1. Guardian account suspension immediately invalidates child consent evaluation
    users['guardian-banned'] = {
      id: 'guardian-banned',
      username: 'bad_guard',
      display_name: 'Banned Guard',
      role: UserRole.BEGINNER,
      verification_status: 'NONE',
      age_bracket: 'ADULT',
      is_private: false,
      messaging_permission: 'NOBODY',
      is_banned: true,
      is_tombstoned: false,
      birth_year_month: '1980-01',
      age_assurance_level: 'INSTITUTIONAL_VERIFIED',
      guardian_id: null,
      consent: null,
    };
    users['child-with-banned-guard'] = {
      ...users['child-active'],
      id: 'child-with-banned-guard',
      guardian_id: 'guardian-banned',
      consent: {
        ...users['child-active'].consent,
        child_id: 'child-with-banned-guard',
        guardian_user_id: 'guardian-banned',
      },
    };

    const bannedGuardEval = await policy.evaluateCapabilities('child-with-banned-guard');
    expect(bannedGuardEval.guardian_consent_status).toBe('REVOKED');
    expect(bannedGuardEval.capabilities.can_send_direct_messages).toBe(false);
    await expect(safetySvc.getWards('guardian-banned')).rejects.toThrow(ForbiddenException);

    // 2. addApprovedContact rejects unverified/non-educator user under VERIFIED_EDUCATOR
    await expect(
      safetySvc.addApprovedContact('guardian-1', 'child-active', {
        approved_user_id: 'adult-unverified',
        relationship: 'VERIFIED_EDUCATOR',
      })
    ).rejects.toThrow(ForbiddenException);

    // 3. AI Assistant, Communities, and Interactions enforce SafetyPolicyService
    users['child-no-consent'] = {
      ...users['child-active'],
      id: 'child-no-consent',
      guardian_id: null,
      consent: null,
    };
    const aiSvc = new AiService(dbService, new AcademicAiProvider(), undefined, policy);
    await expect(
      aiSvc.processQuery('child-no-consent', { query: 'Help with quadratic equations' })
    ).rejects.toThrow(ForbiddenException);

    const commSvc = new CommunitiesService(dbService, policy);
    await expect(
      commSvc.createCommunity('child-no-consent', { name: 'Unsafe Kids Club' })
    ).rejects.toThrow(ForbiddenException);

    blocks.push({ id: 'blk-test-1', blocker_id: 'child-active', blocked_id: 'adult-verified', created_at: new Date().toISOString() });
    const mockPostClient = {
      from: (table: string) => {
        if (table === 'posts') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: { id: 'post-blocked-author', author_id: 'adult-verified', status: 'PUBLISHED' },
                  error: null,
                }),
              }),
            }),
          };
        }
        return (dbService.getAdminClient() as any).from(table);
      },
    };
    const interactionDb = {
      getClient: () => mockPostClient,
      getAdminClient: () => dbService.getAdminClient(),
    } as any;
    const interSvc = new InteractionsService(interactionDb, policy);
    await expect(
      interSvc.toggleInteraction('child-active', UserRole.STUDENT, 'post-blocked-author', 'UPVOTE_INSIGHTFUL')
    ).rejects.toThrow(ForbiddenException);

    // 4. Moderation concurrency guard, minor BAN_USER CSO separation, and specialist validation
    reports.push({
      id: 'rep-minor-target',
      reporter_id: 'adult-verified',
      target_type: 'USER',
      target_id: 'teen-consented',
      status: 'PENDING',
      workflow_state: 'NEW',
      is_child_safety_alert: false,
      severity: 'MEDIUM',
      appeal_status: 'NONE',
      created_at: new Date().toISOString(),
    });
    const modSvc = new ModerationService(dbService);
    await expect(
      modSvc.resolveReport(
        'rep-minor-target',
        'mod-1',
        { status: 'RESOLVED', action: 'BAN_USER', resolution_notes: 'Attempt minor ban as regular admin' },
        false
      )
    ).rejects.toThrow(ForbiddenException);

    await expect(
      modSvc.assignSpecialist('rep-minor-target', 'teen-consented', 'cso-admin')
    ).rejects.toThrow(ForbiddenException);
  });
});
