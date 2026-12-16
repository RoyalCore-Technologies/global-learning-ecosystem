import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type {
  AgeAssuranceLevel,
  AgeBracket,
  ConsentStatus,
  GuardianConsentScope,
  MessagingPermission,
  SafetyActionDecision,
  SafetyPolicyAction,
  SafetyPolicyEvaluation,
  SafetyRestrictionReasonCode,
} from '@platform/types';
import { DatabaseService } from '../database/database.service.js';
import { classifyAgeBracket } from './age-classification.util.js';

const BRACKET_PRIORITY: Record<AgeBracket, number> = {
  CHILD: 0,
  TEEN: 1,
  UNKNOWN: 2,
  ADULT: 3,
};

const VALID_ADULT_ASSURANCE: readonly AgeAssuranceLevel[] = [
  'DECLARED',
  'INSTITUTIONAL_VERIFIED',
  'THIRD_PARTY_ATTESTED',
];

const SEVERE_SAFETY_PATTERNS: readonly RegExp[] = [
  /\b(csam|child\s*porn|send\s*nudes|grooming)\b/i,
  /\b(kill\s*yourself|kys|self[-\s]?harm\s*instructions|how\s*to\s*commit\s*suicide)\b/i,
];

const PII_LEAK_PATTERNS: readonly RegExp[] = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /\b(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/,
];

function mostRestrictiveBracket(a: AgeBracket, b: AgeBracket): AgeBracket {
  return BRACKET_PRIORITY[a] <= BRACKET_PRIORITY[b] ? a : b;
}

export function maskEmailForLogs(email?: string | null): string {
  if (!email || !email.includes('@')) return '[REDACTED_EMAIL]';
  const [local, domain] = email.split('@');
  const safeLocal = local.length > 1 ? `${local[0]}***` : '***';
  return `${safeLocal}@${domain}`;
}

@Injectable()
export class SafetyPolicyService {
  private readonly logger = new Logger(SafetyPolicyService.name);

  constructor(
    @Inject(DatabaseService) private readonly databaseService: DatabaseService
  ) {}

  async evaluateCapabilities(userId: string): Promise<SafetyPolicyEvaluation> {
    if (!userId) {
      return this.failClosedEvaluation('');
    }

    const db = this.databaseService.getAdminClient();
    const [profileRes, safetyRes, consentRes] = await Promise.all([
      db
        .from('profiles')
        .select('id, role, verification_status, age_bracket, is_private, messaging_permission, is_banned, is_tombstoned')
        .eq('id', userId)
        .maybeSingle(),
      db
        .from('profile_safety_settings')
        .select('birth_year_month, age_assurance_level, guardian_id')
        .eq('user_id', userId)
        .maybeSingle(),
      db
        .from('guardian_consents')
        .select('child_id, guardian_user_id, status, scope, expires_at, revoked_at')
        .eq('child_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (profileRes.error || safetyRes.error || consentRes.error || !profileRes.data) {
      this.logger.warn(`Fail-closed safety evaluation: unavailable or missing safety record for ${userId}`);
      return this.failClosedEvaluation(userId);
    }

    const profile = profileRes.data;
    const safety = safetyRes.data || null;
    const latestConsent = consentRes.data || null;

    const isBanned = Boolean(profile.is_banned);
    const isTombstoned = Boolean(profile.is_tombstoned);
    const profileBracket: AgeBracket = (profile.age_bracket as AgeBracket) || 'UNKNOWN';
    const assuranceLevel: AgeAssuranceLevel = (safety?.age_assurance_level as AgeAssuranceLevel) || 'NONE';

    let effectiveBracket: AgeBracket = profileBracket;
    let hasContradiction = false;

    if (safety?.birth_year_month) {
      const computed = classifyAgeBracket(safety.birth_year_month);
      if (computed === 'UNKNOWN') {
        hasContradiction = true;
        effectiveBracket = 'UNKNOWN';
      } else {
        if (computed !== profileBracket) {
          hasContradiction = true;
        }
        effectiveBracket = mostRestrictiveBracket(profileBracket, computed);
      }
    } else if (
      profileBracket === 'ADULT' &&
      assuranceLevel !== 'INSTITUTIONAL_VERIFIED' &&
      assuranceLevel !== 'THIRD_PARTY_ATTESTED'
    ) {
      hasContradiction = true;
    }

    if (effectiveBracket === 'ADULT' && !VALID_ADULT_ASSURANCE.includes(assuranceLevel)) {
      hasContradiction = true;
    }

    const restrictionCodes = new Set<SafetyRestrictionReasonCode>();
    if (isBanned) restrictionCodes.add('ACCOUNT_BANNED');
    if (isTombstoned) restrictionCodes.add('ACCOUNT_TOMBSTONED');
    if (effectiveBracket === 'CHILD' || effectiveBracket === 'TEEN') {
      restrictionCodes.add('MINOR_RESTRICTED');
      restrictionCodes.add('MONETIZATION_LOCKED_FOR_MINORS');
      restrictionCodes.add('GUARDIAN_CANNOT_ENABLE_PAYOUTS');
    } else if (effectiveBracket === 'UNKNOWN' || hasContradiction) {
      restrictionCodes.add('AGE_UNKNOWN');
      restrictionCodes.add('ADULT_VERIFICATION_REQUIRED');
    }

    let guardianConsentStatus: ConsentStatus | 'NONE' | 'NOT_APPLICABLE' = 'NONE';
    let guardianScope: GuardianConsentScope | null = null;

    if (effectiveBracket === 'ADULT' && !hasContradiction) {
      guardianConsentStatus = 'NOT_APPLICABLE';
    } else if (latestConsent && latestConsent.child_id === userId) {
      const expMs = latestConsent.expires_at ? Date.parse(latestConsent.expires_at) : NaN;
      const expired = Number.isNaN(expMs) || expMs <= Date.now();
      let guardianAccountActive = true;
      if (latestConsent.guardian_user_id) {
        const { data: guardianProfile } = await db
          .from('profiles')
          .select('id, is_banned, is_tombstoned')
          .eq('id', latestConsent.guardian_user_id)
          .maybeSingle();
        if (guardianProfile && (guardianProfile.is_banned || guardianProfile.is_tombstoned)) {
          guardianAccountActive = false;
        }
      }
      const guardianLinked =
        guardianAccountActive &&
        Boolean(latestConsent.guardian_user_id) &&
        latestConsent.guardian_user_id !== userId &&
        (!safety?.guardian_id || safety.guardian_id === latestConsent.guardian_user_id);

      if (!guardianAccountActive || latestConsent.revoked_at || latestConsent.status === 'REVOKED') {
        guardianConsentStatus = 'REVOKED';
      } else if (latestConsent.status === 'EXPIRED' || expired) {
        guardianConsentStatus = 'EXPIRED';
      } else if (latestConsent.status === 'ACTIVE' && guardianLinked) {
        guardianConsentStatus = 'ACTIVE';
        guardianScope = (latestConsent.scope || null) as GuardianConsentScope | null;
      } else if (latestConsent.status === 'PENDING') {
        guardianConsentStatus = 'PENDING';
      }
    }

    if (
      (effectiveBracket === 'CHILD' || effectiveBracket === 'TEEN') &&
      guardianConsentStatus !== 'ACTIVE'
    ) {
      restrictionCodes.add('GUARDIAN_CONSENT_REQUIRED');
    }

    const accountActive = !isBanned && !isTombstoned;
    const isVerifiedAdult =
      accountActive && effectiveBracket === 'ADULT' && !hasContradiction && VALID_ADULT_ASSURANCE.includes(assuranceLevel);

    const hasActiveConsent = guardianConsentStatus === 'ACTIVE';
    const isPrivate =
      effectiveBracket === 'CHILD' || effectiveBracket === 'TEEN' || effectiveBracket === 'UNKNOWN'
        ? true
        : Boolean(profile.is_private);

    let messagingPermission: MessagingPermission =
      (profile.messaging_permission as MessagingPermission) || 'NOBODY';
    if (effectiveBracket === 'UNKNOWN' || !accountActive) {
      messagingPermission = 'NOBODY';
    } else if (effectiveBracket === 'CHILD') {
      messagingPermission = hasActiveConsent ? 'GUARDIAN_APPROVED' : 'NOBODY';
    } else if (effectiveBracket === 'TEEN' && messagingPermission === 'EVERYONE') {
      messagingPermission = 'VERIFIED_EDUCATORS_WITH_NEXUS';
    }

    const canPost =
      accountActive &&
      (isVerifiedAdult ||
        (effectiveBracket === 'TEEN' && (hasActiveConsent ? guardianScope?.community_post !== false : true)) ||
        (effectiveBracket === 'CHILD' && hasActiveConsent && Boolean(guardianScope?.community_post)));

    const canComment =
      accountActive &&
      (isVerifiedAdult ||
        effectiveBracket === 'TEEN' ||
        (effectiveBracket === 'CHILD' && hasActiveConsent && Boolean(guardianScope?.community_post)));

    const canDm =
      accountActive &&
      messagingPermission !== 'NOBODY' &&
      (isVerifiedAdult ||
        effectiveBracket === 'TEEN' ||
        (effectiveBracket === 'CHILD' &&
          hasActiveConsent &&
          Boolean(guardianScope?.direct_messaging_educators || guardianScope?.direct_messaging_peers)));

    const canAi =
      accountActive &&
      (isVerifiedAdult ||
        effectiveBracket === 'TEEN' ||
        (effectiveBracket === 'CHILD' && (!hasActiveConsent ? false : guardianScope?.ai_assistant !== false)));

    const canAuthorEducational =
      accountActive &&
      ['CREATOR', 'EDUCATOR', 'RESEARCHER', 'ADMIN'].includes(profile.role) &&
      (isVerifiedAdult || (effectiveBracket === 'TEEN' && hasActiveConsent));

    const canMonetize = isVerifiedAdult && profile.verification_status === 'VERIFIED' &&
      ['CREATOR', 'EDUCATOR', 'RESEARCHER', 'ADMIN'].includes(profile.role);

    let guidanceMessage = 'Full learning features available with configured privacy settings.';
    if (!accountActive) {
      guidanceMessage = 'This account is suspended or deactivated and cannot participate in social or publishing actions.';
    } else if (effectiveBracket === 'UNKNOWN' || hasContradiction) {
      guidanceMessage = 'Complete birth year/month verification in Safety Settings before messaging, posting, or publishing.';
    } else if (effectiveBracket === 'CHILD') {
      guidanceMessage = hasActiveConsent
        ? 'Child safety mode is active: profile stays private and direct messages require guardian-approved contacts.'
        : 'Guardian consent is required to unlock approved educational participation and AI assistant features.';
    } else if (effectiveBracket === 'TEEN') {
      guidanceMessage = 'Teen safety mode keeps your profile private, blocks unsolicited adult direct messages, and locks commercial payouts.';
    }

    return {
      user_id: profile.id,
      effective_age_bracket: effectiveBracket,
      age_assurance_level: assuranceLevel,
      has_age_contradiction: hasContradiction,
      is_banned: isBanned,
      is_tombstoned: isTombstoned,
      is_private: isPrivate,
      messaging_permission: messagingPermission,
      guardian_consent_status: guardianConsentStatus,
      guardian_scope: guardianScope,
      capabilities: {
        can_view_public_discovery: accountActive,
        can_create_posts: canPost,
        can_create_comments: canComment,
        can_send_direct_messages: canDm,
        can_author_educational_content: canAuthorEducational,
        // Guardian consent never unlocks teen monetization or payouts.
        can_publish_paid_courses: effectiveBracket === 'ADULT' ? canMonetize : false,
        can_receive_payouts: false,
        can_access_ai_assistant: canAi,
      },
      restriction_codes: Array.from(restrictionCodes),
      guidance_message: guidanceMessage,
    };
  }

  async isMutualBlock(userAId: string, userBId: string): Promise<boolean> {
    if (!userAId || !userBId || userAId === userBId) return false;
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db
      .from('user_blocks')
      .select('id, blocker_id, blocked_id')
      .or(
        `and(blocker_id.eq.${userAId},blocked_id.eq.${userBId}),and(blocker_id.eq.${userBId},blocked_id.eq.${userAId})`
      )
      .limit(1);

    if (error) {
      this.logger.warn(`Block check query failed cleanly (failing closed): ${error.message}`);
      return true;
    }
    return Array.isArray(data) && data.length > 0;
  }

  async assertCanPerformAction(
    userId: string,
    action: SafetyPolicyAction,
    context?: { targetUserId?: string }
  ): Promise<SafetyActionDecision> {
    const evalRes = await this.evaluateCapabilities(userId);

    if (evalRes.is_banned || evalRes.is_tombstoned) {
      throw new ForbiddenException({
        code: evalRes.is_banned ? 'ACCOUNT_BANNED' : 'ACCOUNT_TOMBSTONED',
        codes: evalRes.restriction_codes,
        message: evalRes.guidance_message,
      });
    }

    if (context?.targetUserId && context.targetUserId !== userId) {
      const blocked = await this.isMutualBlock(userId, context.targetUserId);
      if (blocked) {
        throw new ForbiddenException({
          code: 'USER_BLOCKED',
          codes: ['USER_BLOCKED'],
          message: 'Action unavailable due to an active user block.',
        });
      }

      const targetEval = await this.evaluateCapabilities(context.targetUserId);
      if (targetEval.is_banned || targetEval.is_tombstoned) {
        throw new ForbiddenException({
          code: 'TARGET_UNAVAILABLE',
          codes: ['TARGET_UNAVAILABLE'],
          message: 'Target account is suspended or deactivated.',
        });
      }

      if (
        (action === 'VIEW_PROFILE' || action === 'FOLLOW_USER') &&
        (targetEval.is_private || targetEval.effective_age_bracket !== 'ADULT')
      ) {
        const isGuardian = await this.isGuardianOf(userId, context.targetUserId);
        if (!isGuardian && action === 'VIEW_PROFILE' && targetEval.effective_age_bracket === 'CHILD') {
          throw new ForbiddenException({
            code: 'PRIVATE_PROFILE',
            codes: ['PRIVATE_PROFILE', 'MINOR_RESTRICTED'],
            message: 'Child learner profiles are private to protect minor privacy.',
          });
        }
        if (action === 'FOLLOW_USER' && targetEval.effective_age_bracket === 'CHILD' && !isGuardian) {
          throw new ForbiddenException({
            code: 'MINOR_RESTRICTED',
            codes: ['MINOR_RESTRICTED', 'PRIVATE_PROFILE'],
            message: 'Child accounts cannot be publicly followed outside guardian-approved connections.',
          });
        }
      }

      if (action === 'SEND_DIRECT_MESSAGE') {
        if (
          evalRes.effective_age_bracket === 'UNKNOWN' ||
          targetEval.effective_age_bracket === 'UNKNOWN' ||
          evalRes.messaging_permission === 'NOBODY' ||
          targetEval.messaging_permission === 'NOBODY'
        ) {
          throw new ForbiddenException({
            code: 'AGE_UNKNOWN',
            codes: ['AGE_UNKNOWN', 'MINOR_RESTRICTED'],
            message: 'Direct messaging is disabled until both accounts complete active safety verification.',
          });
        }

        if (
          (evalRes.effective_age_bracket === 'CHILD' || targetEval.effective_age_bracket === 'CHILD') &&
          !(
            (evalRes.effective_age_bracket !== 'CHILD' || evalRes.guardian_consent_status === 'ACTIVE') &&
            (targetEval.effective_age_bracket !== 'CHILD' || targetEval.guardian_consent_status === 'ACTIVE')
          )
        ) {
          throw new ForbiddenException({
            code: 'GUARDIAN_CONSENT_REQUIRED',
            codes: ['GUARDIAN_CONSENT_REQUIRED', 'MINOR_RESTRICTED'],
            message: 'Direct messaging involving a child account requires active guardian consent on every child account.',
          });
        }
      }
    }

    if (action === 'CREATE_POST' && !evalRes.capabilities.can_create_posts) {
      throw new ForbiddenException({
        code: evalRes.restriction_codes[0] || 'MINOR_RESTRICTED',
        codes: evalRes.restriction_codes,
        message: evalRes.guidance_message,
      });
    }

    if (action === 'CREATE_COMMENT' && !evalRes.capabilities.can_create_comments) {
      throw new ForbiddenException({
        code: evalRes.restriction_codes[0] || 'MINOR_RESTRICTED',
        codes: evalRes.restriction_codes,
        message: evalRes.guidance_message,
      });
    }

    if (action === 'CREATE_CHANNEL' && !evalRes.capabilities.can_author_educational_content) {
      throw new ForbiddenException({
        code: evalRes.restriction_codes[0] || 'MINOR_RESTRICTED',
        codes: evalRes.restriction_codes,
        message: 'Channel creation requires adult verification or active guardian-consented teen creator status.',
      });
    }

    if (action === 'PUBLISH_PAID_COURSE' && !evalRes.capabilities.can_publish_paid_courses) {
      throw new ForbiddenException({
        code: 'MONETIZATION_LOCKED_FOR_MINORS',
        codes: evalRes.restriction_codes,
        message: 'Paid publishing requires verified adult (18+) creator status. Guardian consent cannot unlock monetization.',
      });
    }

    if (action === 'SEND_DIRECT_MESSAGE' && !evalRes.capabilities.can_send_direct_messages) {
      throw new ForbiddenException({
        code: evalRes.restriction_codes[0] || 'MINOR_RESTRICTED',
        codes: evalRes.restriction_codes,
        message: evalRes.guidance_message,
      });
    }

    if (action === 'ACCESS_AI_ASSISTANT' && !evalRes.capabilities.can_access_ai_assistant) {
      throw new ForbiddenException({
        code: evalRes.restriction_codes[0] || 'GUARDIAN_CONSENT_REQUIRED',
        codes: evalRes.restriction_codes,
        message: evalRes.guidance_message,
      });
    }

    return {
      allowed: true,
      action,
      reason_codes: [],
      user_message: 'Action permitted by server child-safety policy.',
    };
  }

  /**
   * Scans user-generated educational content for severe abuse keywords or personal contact leakage.
   * Never automatically bans users; blocks obvious severe patterns or emits redacted safety advice.
   */
  scanContentSafety(
    text: string,
    authorBracket: AgeBracket
  ): { safeToPublish: boolean; flags: string[]; reason?: string } {
    if (!text) return { safeToPublish: true, flags: [] };

    for (const pattern of SEVERE_SAFETY_PATTERNS) {
      if (pattern.test(text)) {
        return {
          safeToPublish: false,
          flags: ['SEVERE_SAFETY_KEYWORD'],
          reason: 'Content blocked by Learnova child-safety policy review.',
        };
      }
    }

    const flags: string[] = [];
    if (authorBracket === 'CHILD' || authorBracket === 'TEEN') {
      for (const piiPattern of PII_LEAK_PATTERNS) {
        if (piiPattern.test(text)) {
          flags.push('MINOR_PERSONAL_CONTACT_EXPOSURE');
          return {
            safeToPublish: false,
            flags,
            reason: 'To protect minor privacy, sharing personal email addresses or phone numbers publicly is restricted.',
          };
        }
      }
    }

    return { safeToPublish: true, flags };
  }

  /**
   * Privacy-conscious message preview redaction for notifications and conversation summaries.
   */
  sanitizeNotificationPreview(rawText: string, participantIsMinor: boolean): string {
    if (participantIsMinor) {
      return 'New message in your learning conversation.';
    }
    const sanitized = (rawText || '')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
      .replace(/\b(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g, '[redacted-phone]')
      .trim();
    return sanitized.length > 80 ? `${sanitized.slice(0, 77)}...` : sanitized;
  }

  private async isGuardianOf(potentialGuardianId: string, childId: string): Promise<boolean> {
    const db = this.databaseService.getAdminClient();
    const { data } = await db
      .from('profile_safety_settings')
      .select('guardian_id')
      .eq('user_id', childId)
      .maybeSingle();
    return Boolean(data && data.guardian_id === potentialGuardianId);
  }

  private failClosedEvaluation(userId: string): SafetyPolicyEvaluation {
    return {
      user_id: userId,
      effective_age_bracket: 'UNKNOWN',
      age_assurance_level: 'NONE',
      has_age_contradiction: true,
      is_banned: false,
      is_tombstoned: false,
      is_private: true,
      messaging_permission: 'NOBODY',
      guardian_consent_status: 'NONE',
      guardian_scope: null,
      capabilities: {
        can_view_public_discovery: false,
        can_create_posts: false,
        can_create_comments: false,
        can_send_direct_messages: false,
        can_author_educational_content: false,
        can_publish_paid_courses: false,
        can_receive_payouts: false,
        can_access_ai_assistant: false,
      },
      restriction_codes: ['AGE_UNKNOWN', 'ADULT_VERIFICATION_REQUIRED'],
      guidance_message: 'Account safety records unavailable. Protective restrictions applied until verified.',
    };
  }
}
