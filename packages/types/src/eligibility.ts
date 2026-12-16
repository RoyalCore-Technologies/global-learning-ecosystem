import type { UserRole } from './roles.js';
import type { VerificationStatus } from './social.js';
import type { AgeAssuranceLevel, AgeBracket, ConsentStatus } from './privacy.js';

export type CreatorEligibilityStatus =
  | 'ELIGIBLE'
  | 'INELIGIBLE'
  | 'RESTRICTED_AGE'
  | 'PENDING_VERIFICATION'
  | 'REJECTED_VERIFICATION'
  | 'ACCOUNT_RESTRICTED';

export type CreatorEligibilityRestrictionCode =
  | 'UNAUTHENTICATED'
  | 'ACCOUNT_BANNED'
  | 'ACCOUNT_TOMBSTONED'
  | 'AGE_UNKNOWN'
  | 'MINOR_AGE_RESTRICTED'
  | 'AGE_ASSURANCE_INSUFFICIENT'
  | 'GUARDIAN_CONSENT_REQUIRED'
  | 'GUARDIAN_CANNOT_ENABLE_PAYOUTS'
  | 'MISSING_CREATOR_ROLE'
  | 'VERIFICATION_NONE'
  | 'VERIFICATION_PENDING'
  | 'VERIFICATION_REJECTED'
  | 'PAYOUT_PROVIDER_NOT_ONBOARDED';

export type CreatorConsentSummaryStatus = ConsentStatus | 'NONE' | 'NOT_APPLICABLE';

export interface CreatorEligibilityEvaluation {
  user_id: string;
  age_bracket: AgeBracket;
  age_assurance_level: AgeAssuranceLevel;
  role: UserRole;
  verification_status: VerificationStatus;
  guardian_consent_status: CreatorConsentSummaryStatus;
  can_author_educational_content: boolean;
  can_publish_paid_courses: boolean;
  can_access_monetization_earnings: boolean;
  can_receive_payouts: boolean;
  overall_status: CreatorEligibilityStatus;
  restriction_codes: CreatorEligibilityRestrictionCode[];
  summary_message: string;
}

export interface ApplyCreatorVerificationDto {
  requested_role?: UserRole.CREATOR | UserRole.EDUCATOR | UserRole.RESEARCHER;
  affiliation?: string;
  portfolio_url?: string;
}

export interface ReviewCreatorVerificationDto {
  verification_status: Exclude<VerificationStatus, 'NONE'>;
  promote_role?: UserRole.CREATOR | UserRole.EDUCATOR | UserRole.RESEARCHER;
  decision_notes?: string;
}

export type CreatorVerificationRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface CreatorVerificationRequestRecord {
  id: string;
  user_id: string;
  requested_role: UserRole.CREATOR | UserRole.EDUCATOR | UserRole.RESEARCHER;
  affiliation: string | null;
  portfolio_url: string | null;
  status: CreatorVerificationRequestStatus;
  submitted_at: string;
  reviewed_at: string | null;
  reviewer_id: string | null;
  decision_notes: string | null;
  created_at: string;
  updated_at: string;
}
