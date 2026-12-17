import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  UserRole,
  type AgeAssuranceLevel,
  type AgeBracket,
  type ApplyCreatorVerificationDto,
  type ConsentStatus,
  type CreatorConsentSummaryStatus,
  type CreatorEligibilityEvaluation,
  type CreatorEligibilityRestrictionCode,
  type CreatorEligibilityStatus,
  type CreatorVerificationRequestRecord,
  type ReviewCreatorVerificationDto,
  type VerificationStatus,
} from '@platform/types';
import { DatabaseService } from '../database/database.service.js';
import { classifyAgeBracket } from '../safety/age-classification.util.js';

export const AUTHORIZED_CREATOR_ROLES: readonly UserRole[] = [
  UserRole.EDUCATOR,
  UserRole.CREATOR,
  UserRole.RESEARCHER,
  UserRole.ADMIN,
] as const;

const BRACKET_RESTRICTIVENESS: Record<AgeBracket, number> = {
  CHILD: 0,
  TEEN: 1,
  UNKNOWN: 2,
  ADULT: 3,
};

interface ProfileEligibilityRow {
  id: string;
  role: UserRole;
  verification_status: VerificationStatus;
  age_bracket: AgeBracket | null;
  is_banned: boolean | null;
  is_tombstoned: boolean | null;
}

interface SafetyEligibilityRow {
  birth_year_month: string | null;
  age_assurance_level: AgeAssuranceLevel | null;
  guardian_id: string | null;
}

interface ConsentEligibilityRow {
  child_id: string;
  guardian_user_id: string | null;
  status: ConsentStatus;
  expires_at: string | null;
  revoked_at: string | null;
}

const VALID_ADULT_ASSURANCE_LEVELS: readonly AgeAssuranceLevel[] = [
  'DECLARED',
  'INSTITUTIONAL_VERIFIED',
  'THIRD_PARTY_ATTESTED',
] as const;

function moreRestrictiveBracket(a: AgeBracket, b: AgeBracket): AgeBracket {
  return BRACKET_RESTRICTIVENESS[a] <= BRACKET_RESTRICTIVENESS[b] ? a : b;
}

@Injectable()
export class CreatorEligibilityService {
  private readonly logger = new Logger(CreatorEligibilityService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Server-authoritative evaluation of creator educational authoring,
   * academic verification, paid course monetization, and payout eligibility.
   * Never trusts JWT claims or client flags alone.
   */
  async evaluateUserEligibility(userId: string): Promise<CreatorEligibilityEvaluation> {
    if (!userId) {
      return this.buildIneligibleBaseline('', ['UNAUTHENTICATED'], 'Authentication is required.');
    }

    const db = this.databaseService.getAdminClient();

    const [profileRes, safetyRes, consentRes] = await Promise.all([
      db
        .from('profiles')
        .select('id, role, verification_status, age_bracket, is_banned, is_tombstoned')
        .eq('id', userId)
        .maybeSingle(),
      db
        .from('profile_safety_settings')
        .select('birth_year_month, age_assurance_level, guardian_id')
        .eq('user_id', userId)
        .maybeSingle(),
      db
        .from('guardian_consents')
        .select('child_id, guardian_user_id, status, expires_at, revoked_at')
        .eq('child_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (profileRes.error || !profileRes.data || safetyRes.error || consentRes.error) {
      this.logger.warn(
        `Fail-closed creator eligibility check: safety/profile records unavailable for user ${userId}`
      );
      return this.buildIneligibleBaseline(
        userId,
        ['AGE_UNKNOWN', 'MISSING_CREATOR_ROLE'],
        'Account safety and verification records could not be verified.'
      );
    }

    const profile = profileRes.data as ProfileEligibilityRow;
    const safety = (safetyRes.data || null) as SafetyEligibilityRow | null;
    const latestConsent = (consentRes.data || null) as ConsentEligibilityRow | null;

    const restrictionCodes = new Set<CreatorEligibilityRestrictionCode>();
    const role = profile.role || UserRole.STUDENT;
    const verificationStatus: VerificationStatus = profile.verification_status || 'NONE';
    const isBanned = Boolean(profile.is_banned);
    const isTombstoned = Boolean(profile.is_tombstoned);

    if (isBanned) restrictionCodes.add('ACCOUNT_BANNED');
    if (isTombstoned) restrictionCodes.add('ACCOUNT_TOMBSTONED');

    // Recompute age classification defensively and detect contradictory records
    const profileBracket: AgeBracket = profile.age_bracket || 'UNKNOWN';
    const assuranceLevel: AgeAssuranceLevel = safety?.age_assurance_level || 'NONE';

    let effectiveAgeBracket: AgeBracket = profileBracket;
    let hasContradictoryAge = false;

    if (safety?.birth_year_month) {
      const computed = classifyAgeBracket(safety.birth_year_month);
      if (computed === 'UNKNOWN') {
        hasContradictoryAge = true;
        effectiveAgeBracket = 'UNKNOWN';
      } else {
        if (computed !== profileBracket) {
          hasContradictoryAge = true;
        }
        effectiveAgeBracket = moreRestrictiveBracket(profileBracket, computed);
      }
    } else if (
      profileBracket === 'ADULT' &&
      assuranceLevel !== 'INSTITUTIONAL_VERIFIED' &&
      assuranceLevel !== 'THIRD_PARTY_ATTESTED'
    ) {
      hasContradictoryAge = true;
    }

    if (effectiveAgeBracket === 'ADULT' && !VALID_ADULT_ASSURANCE_LEVELS.includes(assuranceLevel)) {
      hasContradictoryAge = true;
    }

    const isAdultAssured =
      effectiveAgeBracket === 'ADULT' &&
      VALID_ADULT_ASSURANCE_LEVELS.includes(assuranceLevel) &&
      !hasContradictoryAge;

    if (effectiveAgeBracket === 'CHILD' || effectiveAgeBracket === 'TEEN') {
      restrictionCodes.add('MINOR_AGE_RESTRICTED');
    } else if (effectiveAgeBracket === 'UNKNOWN') {
      restrictionCodes.add('AGE_UNKNOWN');
    }

    if (hasContradictoryAge || (effectiveAgeBracket === 'ADULT' && !VALID_ADULT_ASSURANCE_LEVELS.includes(assuranceLevel))) {
      restrictionCodes.add('AGE_ASSURANCE_INSUFFICIENT');
    }

    // Evaluate guardian consent status with strict ownership & linkage validation (no PII leakage)
    let guardianConsentStatus: CreatorConsentSummaryStatus = 'NONE';
    if (effectiveAgeBracket === 'ADULT' && !hasContradictoryAge) {
      guardianConsentStatus = 'NOT_APPLICABLE';
    } else if (latestConsent && latestConsent.child_id === userId) {
      const expiresAtMs = latestConsent.expires_at ? Date.parse(latestConsent.expires_at) : NaN;
      const isExpired = Number.isNaN(expiresAtMs) || expiresAtMs <= Date.now();
      const hasValidGuardianLink =
        Boolean(latestConsent.guardian_user_id) &&
        latestConsent.guardian_user_id !== userId &&
        (!safety?.guardian_id || safety.guardian_id === latestConsent.guardian_user_id);

      if (latestConsent.revoked_at || latestConsent.status === 'REVOKED') {
        guardianConsentStatus = 'REVOKED';
      } else if (latestConsent.status === 'EXPIRED' || isExpired) {
        guardianConsentStatus = 'EXPIRED';
      } else if (latestConsent.status === 'ACTIVE' && hasValidGuardianLink) {
        guardianConsentStatus = 'ACTIVE';
      } else if (latestConsent.status === 'PENDING') {
        guardianConsentStatus = 'PENDING';
      }
    }

    if (effectiveAgeBracket === 'CHILD' || effectiveAgeBracket === 'TEEN') {
      if (guardianConsentStatus !== 'ACTIVE') {
        restrictionCodes.add('GUARDIAN_CONSENT_REQUIRED');
      }
      restrictionCodes.add('GUARDIAN_CANNOT_ENABLE_PAYOUTS');
    }

    const hasCreatorRole = AUTHORIZED_CREATOR_ROLES.includes(role);
    if (!hasCreatorRole) {
      restrictionCodes.add('MISSING_CREATOR_ROLE');
    }

    if (verificationStatus === 'NONE') {
      restrictionCodes.add('VERIFICATION_NONE');
    } else if (verificationStatus === 'PENDING') {
      restrictionCodes.add('VERIFICATION_PENDING');
    } else if (verificationStatus === 'REJECTED') {
      restrictionCodes.add('VERIFICATION_REJECTED');
    }

    // Policy separation:
    // 1. Non-monetized educational authoring remains available for authorized non-restricted creators
    //    (or consented TEEN creators with a creator role), never for CHILD, UNKNOWN, banned, or tombstoned.
    const canAuthorEducationalContent =
      !isBanned &&
      !isTombstoned &&
      hasCreatorRole &&
      (effectiveAgeBracket === 'ADULT' ||
        (effectiveAgeBracket === 'TEEN' && guardianConsentStatus === 'ACTIVE'));

    // 2. Paid monetization strictly requires verified adult assurance + verified creator role & status.
    const canMonetize =
      !isBanned &&
      !isTombstoned &&
      isAdultAssured &&
      hasCreatorRole &&
      verificationStatus === 'VERIFIED';

    // 3. P2.1: Live PSP payout onboarding & clearing ledger are not yet enabled.
    const canReceivePayouts = false;
    if (canMonetize) {
      restrictionCodes.add('PAYOUT_PROVIDER_NOT_ONBOARDED');
    }

    let overallStatus: CreatorEligibilityStatus;
    let summaryMessage: string;

    if (isBanned || isTombstoned) {
      overallStatus = 'ACCOUNT_RESTRICTED';
      summaryMessage = 'This account is suspended or deactivated and cannot author or monetize content.';
    } else if (effectiveAgeBracket === 'CHILD' || effectiveAgeBracket === 'TEEN') {
      overallStatus = 'RESTRICTED_AGE';
      summaryMessage =
        'Minor accounts cannot independently publish paid courses, access commercial earnings, or receive payouts. Guardian consent enables protected educational participation only.';
    } else if (effectiveAgeBracket === 'UNKNOWN' || !isAdultAssured) {
      overallStatus = 'RESTRICTED_AGE';
      summaryMessage =
        'Verified adult (18+) age assurance in Safety Settings is required before paid creator monetization or verification approval.';
    } else if (verificationStatus === 'REJECTED') {
      overallStatus = 'REJECTED_VERIFICATION';
      summaryMessage =
        'Creator verification was rejected. Review feedback, update your academic profile, and reapply when ready.';
    } else if (verificationStatus === 'PENDING') {
      overallStatus = 'PENDING_VERIFICATION';
      summaryMessage =
        'Creator verification is pending administrative review. Paid monetization remains locked until approval.';
    } else if (!hasCreatorRole) {
      overallStatus = 'INELIGIBLE';
      summaryMessage =
        'Creator monetization requires an approved CREATOR, EDUCATOR, or RESEARCHER role and academic verification.';
    } else if (verificationStatus !== 'VERIFIED') {
      overallStatus = 'INELIGIBLE';
      summaryMessage =
        'Submit your academic profile for creator verification to unlock paid course publishing and earnings analytics.';
    } else {
      overallStatus = 'ELIGIBLE';
      summaryMessage =
        'Verified adult creator eligible for paid course publishing and earnings analytics. Live payout disbursements remain locked until payment-provider onboarding is activated.';
    }

    return {
      user_id: profile.id,
      age_bracket: effectiveAgeBracket,
      age_assurance_level: assuranceLevel,
      role,
      verification_status: verificationStatus,
      guardian_consent_status: guardianConsentStatus,
      can_author_educational_content: canAuthorEducationalContent,
      can_publish_paid_courses: canMonetize,
      can_access_monetization_earnings: canMonetize,
      can_receive_payouts: canReceivePayouts,
      overall_status: overallStatus,
      restriction_codes: Array.from(restrictionCodes),
      summary_message: summaryMessage,
    };
  }

  async assertCanAuthorEducationalContent(userId: string): Promise<CreatorEligibilityEvaluation> {
    const eligibility = await this.evaluateUserEligibility(userId);
    if (!eligibility.can_author_educational_content) {
      throw new ForbiddenException({
        code: 'CREATOR_AUTHORING_INELIGIBLE',
        message: eligibility.summary_message,
        restriction_codes: eligibility.restriction_codes,
      });
    }
    return eligibility;
  }

  async assertCanAuthorPaidCourse(userId: string): Promise<CreatorEligibilityEvaluation> {
    const eligibility = await this.evaluateUserEligibility(userId);
    if (!eligibility.can_publish_paid_courses) {
      throw new ForbiddenException({
        code: 'PAID_COURSE_MONETIZATION_INELIGIBLE',
        message: eligibility.summary_message,
        restriction_codes: eligibility.restriction_codes,
      });
    }
    return eligibility;
  }

  async assertCanAccessMonetization(userId: string): Promise<CreatorEligibilityEvaluation> {
    const eligibility = await this.evaluateUserEligibility(userId);
    if (!eligibility.can_access_monetization_earnings) {
      throw new ForbiddenException({
        code: 'CREATOR_MONETIZATION_INELIGIBLE',
        message: eligibility.summary_message,
        restriction_codes: eligibility.restriction_codes,
      });
    }
    return eligibility;
  }

  async assertCanReceivePayouts(userId: string): Promise<CreatorEligibilityEvaluation> {
    const eligibility = await this.evaluateUserEligibility(userId);
    if (!eligibility.can_receive_payouts) {
      throw new ForbiddenException({
        code: 'CREATOR_PAYOUT_INELIGIBLE',
        message: eligibility.can_access_monetization_earnings
          ? 'Payouts are not enabled until payment-provider onboarding and settlement verification are completed.'
          : eligibility.summary_message,
        restriction_codes: eligibility.restriction_codes,
      });
    }
    return eligibility;
  }

  /**
   * Allows eligible adult users to request academic creator verification without collecting PII/KYC IDs.
   */
  async applyForCreatorVerification(
    userId: string,
    dto: ApplyCreatorVerificationDto
  ): Promise<CreatorEligibilityEvaluation> {
    const eligibility = await this.evaluateUserEligibility(userId);

    if (
      eligibility.restriction_codes.includes('ACCOUNT_BANNED') ||
      eligibility.restriction_codes.includes('ACCOUNT_TOMBSTONED')
    ) {
      throw new ForbiddenException('Suspended or deactivated accounts cannot apply for creator verification.');
    }

    if (
      eligibility.age_bracket !== 'ADULT' ||
      eligibility.restriction_codes.includes('AGE_ASSURANCE_INSUFFICIENT')
    ) {
      throw new ForbiddenException(
        'Verified adult (18+) age assurance is required before applying for creator verification.'
      );
    }

    if (eligibility.verification_status === 'VERIFIED') {
      throw new BadRequestException('Your account already holds VERIFIED status.');
    }

    if (eligibility.verification_status === 'PENDING') {
      throw new BadRequestException('A creator verification request is already pending review.');
    }

    const db = this.databaseService.getAdminClient();
    const nowIso = new Date().toISOString();

    const { error: requestErr } = await db.from('creator_verification_requests').insert({
      user_id: userId,
      requested_role: dto.requested_role || UserRole.CREATOR,
      affiliation: dto.affiliation?.trim() || null,
      portfolio_url: dto.portfolio_url?.trim() || null,
      status: 'PENDING',
      submitted_at: nowIso,
    });

    if (requestErr) {
      if (requestErr.code === '23505') {
        throw new BadRequestException('A creator verification request is already pending review.');
      }
      this.logger.error(`Failed to persist creator verification request: ${requestErr.message}`);
      throw new InternalServerErrorException('Failed to submit creator verification request.');
    }

    const { data: updatedRow, error: updateErr } = await db
      .from('profiles')
      .update({
        verification_status: 'PENDING',
        updated_at: nowIso,
      })
      .eq('id', userId)
      .eq('age_bracket', 'ADULT')
      .eq('is_banned', false)
      .eq('is_tombstoned', false)
      .neq('verification_status', 'VERIFIED')
      .select('id')
      .maybeSingle();

    if (updateErr) {
      await db
        .from('creator_verification_requests')
        .delete()
        .eq('user_id', userId)
        .eq('status', 'PENDING');
      this.logger.error(`Failed to submit creator verification request: ${updateErr.message}`);
      throw new InternalServerErrorException('Failed to submit creator verification request.');
    }

    if (!updatedRow) {
      await db
        .from('creator_verification_requests')
        .delete()
        .eq('user_id', userId)
        .eq('status', 'PENDING');
      throw new ForbiddenException(
        'Creator verification request could not be applied due to concurrent account state restrictions.'
      );
    }

    await db.from('system_audit_logs').insert({
      actor_id: userId,
      action: 'CREATOR_VERIFICATION_APPLIED',
      entity_type: 'PROFILE',
      entity_id: userId,
      metadata: {
        requested_role: dto.requested_role || UserRole.CREATOR,
        has_affiliation: Boolean(dto.affiliation?.trim()),
        has_portfolio: Boolean(dto.portfolio_url?.trim()),
      },
    });

    return this.evaluateUserEligibility(userId);
  }

  /**
   * Lists non-PII verification request history for a user.
   */
  async getMyVerificationRequests(userId: string): Promise<CreatorVerificationRequestRecord[]> {
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db
      .from('creator_verification_requests')
      .select(
        'id, user_id, requested_role, affiliation, portfolio_url, status, submitted_at, reviewed_at, reviewer_id, decision_notes, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false });

    if (error) {
      this.logger.error(`Failed to fetch verification requests: ${error.message}`);
      throw new InternalServerErrorException('Failed to retrieve verification request history.');
    }

    return (data || []) as CreatorVerificationRequestRecord[];
  }

  /**
   * Admin-only inspection of a target user's non-PII verification request history.
   */
  async getAdminVerificationRequests(
    adminUserId: string,
    targetUserId: string
  ): Promise<CreatorVerificationRequestRecord[]> {
    await this.assertIsActiveAdmin(adminUserId);
    return this.getMyVerificationRequests(targetUserId);
  }

  /**
   * Verifies that caller holds active ADMIN authority in PostgreSQL (not banned/tombstoned).
   */
  async assertIsActiveAdmin(adminUserId: string): Promise<void> {
    if (!adminUserId) {
      throw new ForbiddenException('Access Denied: Active administrator DB authority is required.');
    }

    const db = this.databaseService.getAdminClient();
    const { data: adminProfile, error: adminErr } = await db
      .from('profiles')
      .select('id, role, is_banned, is_tombstoned')
      .eq('id', adminUserId)
      .maybeSingle();

    if (
      adminErr ||
      !adminProfile ||
      adminProfile.role !== UserRole.ADMIN ||
      adminProfile.is_banned ||
      adminProfile.is_tombstoned
    ) {
      throw new ForbiddenException('Access Denied: Active administrator DB authority is required.');
    }
  }

  /**
   * Returns whether userId is an active, unbanned, untombstoned ADMIN in PostgreSQL.
   */
  async isActiveAdminInDb(userId: string): Promise<boolean> {
    if (!userId) return false;
    const db = this.databaseService.getAdminClient();
    const { data: profile, error } = await db
      .from('profiles')
      .select('role, is_banned, is_tombstoned')
      .eq('id', userId)
      .maybeSingle();

    return Boolean(
      !error &&
        profile &&
        profile.role === UserRole.ADMIN &&
        !profile.is_banned &&
        !profile.is_tombstoned
    );
  }

  /**
   * Admin-only eligibility inspection enforcing DB-authoritative admin verification.
   */
  async getAdminTargetEligibility(
    adminUserId: string,
    targetUserId: string
  ): Promise<CreatorEligibilityEvaluation> {
    await this.assertIsActiveAdmin(adminUserId);
    return this.evaluateUserEligibility(targetUserId);
  }

  /**
   * Audited administrative verification review. Prevents self-review, concurrent race downgrades,
   * and approving minor/unknown accounts.
   */
  async reviewCreatorVerification(
    adminUserId: string,
    targetUserId: string,
    dto: ReviewCreatorVerificationDto
  ): Promise<CreatorEligibilityEvaluation> {
    if (!targetUserId) {
      throw new BadRequestException('Target user ID is required.');
    }

    if (adminUserId === targetUserId) {
      throw new ForbiddenException('Administrators cannot review their own creator verification request.');
    }

    await this.assertIsActiveAdmin(adminUserId);
    const db = this.databaseService.getAdminClient();

    const targetEligibility = await this.evaluateUserEligibility(targetUserId);
    const { data: targetExists } = await db
      .from('profiles')
      .select('id, role, verification_status')
      .eq('id', targetUserId)
      .maybeSingle();

    if (!targetExists) {
      throw new NotFoundException('Target user profile not found.');
    }

    if (dto.verification_status === 'VERIFIED') {
      if (
        targetEligibility.restriction_codes.includes('ACCOUNT_BANNED') ||
        targetEligibility.restriction_codes.includes('ACCOUNT_TOMBSTONED')
      ) {
        throw new BadRequestException('Cannot verify a banned or tombstoned account.');
      }

      if (
        targetEligibility.age_bracket !== 'ADULT' ||
        targetEligibility.restriction_codes.includes('AGE_ASSURANCE_INSUFFICIENT')
      ) {
        throw new ForbiddenException(
          'Cannot approve creator verification for non-adult or age-unassured accounts.'
        );
      }
    }

    const updatePayload: Record<string, unknown> = {
      verification_status: dto.verification_status,
      updated_at: new Date().toISOString(),
    };

    const allowedPromotionRoles: UserRole[] = [
      UserRole.CREATOR,
      UserRole.EDUCATOR,
      UserRole.RESEARCHER,
    ];

    if (dto.promote_role) {
      if (dto.verification_status !== 'VERIFIED') {
        throw new BadRequestException('Role promotion is only permitted when approving VERIFIED status.');
      }
      if (!allowedPromotionRoles.includes(dto.promote_role)) {
        throw new BadRequestException('Unsupported creator role promotion target.');
      }
      updatePayload.role = dto.promote_role;
    }

    let updateQuery = db
      .from('profiles')
      .update(updatePayload)
      .eq('id', targetUserId);

    if (dto.verification_status === 'VERIFIED') {
      updateQuery = updateQuery
        .eq('age_bracket', 'ADULT')
        .eq('is_banned', false)
        .eq('is_tombstoned', false);
    }

    const { data: updatedRow, error: updateErr } = await updateQuery.select('id').maybeSingle();

    if (updateErr) {
      this.logger.error(`Failed to update creator verification status: ${updateErr.message}`);
      throw new InternalServerErrorException('Failed to update verification status.');
    }

    if (!updatedRow) {
      throw new ForbiddenException(
        'Verification approval aborted due to concurrent age, suspension, or profile state change.'
      );
    }

    // Synchronize persistent non-PII verification request history
    const nowIso = new Date().toISOString();
    if (dto.verification_status === 'VERIFIED' || dto.verification_status === 'REJECTED') {
      const requestOutcome = dto.verification_status === 'VERIFIED' ? 'APPROVED' : 'REJECTED';
      const { data: pendingReq } = await db
        .from('creator_verification_requests')
        .select('id')
        .eq('user_id', targetUserId)
        .eq('status', 'PENDING')
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (pendingReq) {
        const { error: reqUpdateErr } = await db
          .from('creator_verification_requests')
          .update({
            status: requestOutcome,
            reviewer_id: adminUserId,
            reviewed_at: nowIso,
            decision_notes: dto.decision_notes?.trim() || null,
            updated_at: nowIso,
          })
          .eq('id', pendingReq.id)
          .eq('status', 'PENDING');

        if (reqUpdateErr) {
          this.logger.error(`Failed to update pending verification request: ${reqUpdateErr.message}`);
          throw new InternalServerErrorException('Failed to persist verification review decision.');
        }
      } else {
        const fallbackRole = allowedPromotionRoles.includes(targetExists.role as UserRole)
          ? targetExists.role
          : dto.promote_role || UserRole.CREATOR;

        const { error: reqInsertErr } = await db.from('creator_verification_requests').insert({
          user_id: targetUserId,
          requested_role: dto.promote_role || fallbackRole,
          status: requestOutcome,
          submitted_at: nowIso,
          reviewed_at: nowIso,
          reviewer_id: adminUserId,
          decision_notes: dto.decision_notes?.trim() || null,
        });

        if (reqInsertErr) {
          this.logger.error(`Failed to insert verification review decision: ${reqInsertErr.message}`);
          throw new InternalServerErrorException('Failed to record verification review history.');
        }
      }
    }

    if (dto.promote_role && dto.promote_role !== targetExists.role) {
      await db.from('role_audit_logs').insert({
        target_user_id: targetUserId,
        performed_by: adminUserId,
        old_role: targetExists.role,
        new_role: dto.promote_role,
        reason: dto.decision_notes?.trim() || 'Administrative creator verification approval',
      });
    }

    await db.from('system_audit_logs').insert({
      actor_id: adminUserId,
      action: 'CREATOR_VERIFICATION_REVIEWED',
      entity_type: 'PROFILE',
      entity_id: targetUserId,
      metadata: {
        previous_status: targetExists.verification_status,
        new_status: dto.verification_status,
        promoted_role: dto.promote_role || null,
        notes: dto.decision_notes?.trim() || null,
      },
    });

    return this.evaluateUserEligibility(targetUserId);
  }

  private buildIneligibleBaseline(
    userId: string,
    restrictionCodes: CreatorEligibilityRestrictionCode[],
    summaryMessage: string
  ): CreatorEligibilityEvaluation {
    return {
      user_id: userId,
      age_bracket: 'UNKNOWN',
      age_assurance_level: 'NONE',
      role: UserRole.STUDENT,
      verification_status: 'NONE',
      guardian_consent_status: 'NONE',
      can_author_educational_content: false,
      can_publish_paid_courses: false,
      can_access_monetization_earnings: false,
      can_receive_payouts: false,
      overall_status: 'INELIGIBLE',
      restriction_codes: restrictionCodes,
      summary_message: summaryMessage,
    };
  }
}
