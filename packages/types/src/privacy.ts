/**
 * @platform/types - Child Safety, Age-Appropriate Design & Privacy
 * Milestone: P3 — Age-Appropriate Design & Child Safety
 */

export type AgeBracket = 'CHILD' | 'TEEN' | 'ADULT' | 'UNKNOWN';

export type AgeAssuranceLevel =
  | 'NONE'
  | 'DECLARED'
  | 'GUARDIAN_VERIFIED'
  | 'INSTITUTIONAL_VERIFIED'
  | 'THIRD_PARTY_ATTESTED';

export type MessagingPermission =
  | 'NOBODY'
  | 'GUARDIAN_APPROVED'
  | 'VERIFIED_EDUCATORS_WITH_NEXUS'
  | 'MUTUAL_CONNECTIONS'
  | 'EVERYONE';

export type ConsentStatus = 'PENDING' | 'ACTIVE' | 'REVOKED' | 'EXPIRED';

export type ConsentVerificationMethod =
  | 'EMAIL_PLUS_CONFIRMATION'
  | 'SCHOOL_DELEGATION'
  | 'THIRD_PARTY_ATTESTED';

export type PrivacyRequestType = 'EXPORT' | 'DELETE';
export type PrivacyRequestStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type SafetyReportSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface GuardianConsentScope {
  ai_assistant: boolean;
  community_read: boolean;
  community_post: boolean;
  direct_messaging_educators: boolean;
  direct_messaging_peers: boolean;
}

export interface GuardianConsentRecord {
  id: string;
  child_id: string;
  guardian_email: string;
  guardian_user_id?: string | null;
  token_hash: string;
  status: ConsentStatus;
  scope: GuardianConsentScope;
  verification_method: ConsentVerificationMethod;
  issued_at: string;
  expires_at: string;
  consented_at?: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
  audit_metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ProfileSafetySettings {
  user_id: string;
  birth_year_month?: string | null;
  age_assurance_level: AgeAssuranceLevel;
  guardian_id?: string | null;
  is_child_safety_officer: boolean;
  created_at: string;
  updated_at: string;
}

export interface GuardianApprovedContact {
  id: string;
  child_id: string;
  approved_user_id: string;
  approved_by: string;
  relationship: 'PARENT_GUARDIAN' | 'VERIFIED_EDUCATOR' | 'PEER_FAMILY_FRIEND';
  created_at: string;
}

export interface UserBlockRecord {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

export interface UserPrivacyRequest {
  id: string;
  user_id: string;
  request_type: PrivacyRequestType;
  status: PrivacyRequestStatus;
  export_artifact_path?: string | null;
  scheduled_for: string;
  completed_at?: string | null;
  sanitized_failure_code?: string | null;
  retained_records_summary?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ChildSafetyReportPayload {
  target_type: 'POST' | 'COMMENT' | 'USER' | 'COMMUNITY' | 'MESSAGE';
  target_id: string;
  reason: string;
  severity: SafetyReportSeverity;
  is_child_safety_alert: boolean;
}

export interface CreateGuardianConsentRequestDto {
  guardian_email: string;
  scope?: Partial<GuardianConsentScope>;
}

export interface RedeemConsentRequestDto {
  token: string;
}

export interface RevokeConsentRequestDto {
  consent_id: string;
  reason: string;
}

export interface CreateApprovedContactRequestDto {
  approved_user_id: string;
  relationship: 'PARENT_GUARDIAN' | 'VERIFIED_EDUCATOR' | 'PEER_FAMILY_FRIEND';
}

export interface InitiatePrivacyRequestDto {
  request_type: PrivacyRequestType;
}

export interface UserSafetySettingsResponse {
  user_id: string;
  age_bracket: AgeBracket;
  age_assurance_level: AgeAssuranceLevel;
  messaging_permission: MessagingPermission;
  is_private: boolean;
  birth_year_month?: string | null;
  guardian_id?: string | null;
  guardian_email?: string | null;
  is_child_safety_officer: boolean;
}

export interface WardDetails {
  child_id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  age_bracket: AgeBracket;
  messaging_permission: MessagingPermission;
  is_private: boolean;
  consent: {
    id: string;
    status: ConsentStatus;
    scope: GuardianConsentScope;
    issued_at: string;
    consented_at?: string | null;
  };
  approved_contacts: GuardianApprovedContact[];
}

// ==============================================================================
// P3 CENTRAL CHILD-SAFETY POLICY ENGINE & MODERATION AUDIT TYPES
// ==============================================================================

export type SafetyPolicyAction =
  | 'VIEW_PROFILE'
  | 'DISCOVER_PROFILE'
  | 'FOLLOW_USER'
  | 'SEND_DIRECT_MESSAGE'
  | 'CREATE_POST'
  | 'CREATE_COMMENT'
  | 'JOIN_COMMUNITY'
  | 'CREATE_CHANNEL'
  | 'PUBLISH_PAID_COURSE'
  | 'RECEIVE_PAYOUTS'
  | 'ACCESS_AI_ASSISTANT';

export type SafetyRestrictionReasonCode =
  | 'AGE_UNKNOWN'
  | 'MINOR_RESTRICTED'
  | 'GUARDIAN_CONSENT_REQUIRED'
  | 'GUARDIAN_SCOPE_DENIED'
  | 'GUARDIAN_CANNOT_ENABLE_PAYOUTS'
  | 'ACCOUNT_BANNED'
  | 'ACCOUNT_TOMBSTONED'
  | 'USER_BLOCKED'
  | 'TARGET_UNAVAILABLE'
  | 'PRIVATE_PROFILE'
  | 'ADULT_VERIFICATION_REQUIRED'
  | 'EDUCATIONAL_NEXUS_REQUIRED'
  | 'MONETIZATION_LOCKED_FOR_MINORS'
  | 'RATE_LIMIT_EXCEEDED';

export interface SafetyPolicyEvaluation {
  user_id: string;
  effective_age_bracket: AgeBracket;
  age_assurance_level: AgeAssuranceLevel;
  has_age_contradiction: boolean;
  is_banned: boolean;
  is_tombstoned: boolean;
  is_private: boolean;
  messaging_permission: MessagingPermission;
  guardian_consent_status: ConsentStatus | 'NONE' | 'NOT_APPLICABLE';
  guardian_scope: GuardianConsentScope | null;
  capabilities: {
    can_view_public_discovery: boolean;
    can_create_posts: boolean;
    can_create_comments: boolean;
    can_send_direct_messages: boolean;
    can_author_educational_content: boolean;
    can_publish_paid_courses: boolean;
    can_receive_payouts: boolean;
    can_access_ai_assistant: boolean;
  };
  restriction_codes: SafetyRestrictionReasonCode[];
  guidance_message: string;
}

export interface SafetyActionDecision {
  allowed: boolean;
  action: SafetyPolicyAction;
  reason_codes: SafetyRestrictionReasonCode[];
  user_message: string;
}

export interface ModerationAuditEventRecord {
  id: string;
  report_id: string;
  actor_id: string;
  from_state: string | null;
  to_state: string;
  action_taken: string;
  notes: string | null;
  is_automated_triage: boolean;
  created_at: string;
}
