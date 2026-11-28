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
