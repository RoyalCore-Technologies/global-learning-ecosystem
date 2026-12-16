/**
 * @platform/db
 * Database migration definitions, Supabase contracts, and RLS metadata for Learnova.
 */
export const DB_MODULE_VERSION = '0.7.0';

/**
 * Platform Core Master Tables (from migration 002)
 */
export const TABLES = {
  PROFILES: 'profiles',
  FOLLOWS: 'follows',
  CREATOR_CHANNELS: 'creator_channels',
  CHANNEL_SUBSCRIBERS: 'channel_subscribers',
  COMMUNITIES: 'communities',
  COMMUNITY_MEMBERS: 'community_members',
  POSTS: 'posts',
  TAGS: 'tags',
  POST_TAGS: 'post_tags',
  COMMENTS: 'comments',
  INTERACTIONS: 'interactions',
  BOOKMARKS: 'bookmarks',
  COURSES: 'courses',
  COURSE_MODULES: 'course_modules',
  LESSONS: 'lessons',
  COURSE_ENROLLMENTS: 'course_enrollments',
  LESSON_PROGRESS: 'lesson_progress',
  CONVERSATIONS: 'conversations',
  CONVERSATION_PARTICIPANTS: 'conversation_participants',
  MESSAGES: 'messages',
  NOTIFICATIONS: 'notifications',
  REPORTS: 'reports',
  SUBSCRIPTIONS: 'subscriptions',
  CREATOR_PAYOUT_RECORDS: 'creator_payout_records',
  ROLE_AUDIT_LOGS: 'role_audit_logs',
  SYSTEM_AUDIT_LOGS: 'system_audit_logs',
} as const;

/**
 * Monetization & Webhook Ingestion Tables (from migration 010 & 013)
 */
export const MONETIZATION_TABLES = {
  PAYMENT_WEBHOOK_EVENTS: 'payment_webhook_events',
  USER_ENTITLEMENTS: 'user_entitlements',
  PAYMENT_TRANSACTIONS: 'payment_transactions',
} as const;

export const CREATOR_VERIFICATION_TABLES = {
  CREATOR_VERIFICATION_REQUESTS: 'creator_verification_requests',
} as const;

export const CREATOR_LEDGER_TABLES = {
  CREATOR_LEDGER_ENTRIES: 'creator_ledger_entries',
  CREATOR_LEDGER_ADJUSTMENT_REQUESTS: 'creator_ledger_adjustment_requests',
} as const;

export const CREATOR_PAYOUT_TABLES = {
  CREATOR_PAYOUT_PROVIDER_ACCOUNTS: 'creator_payout_provider_accounts',
  CREATOR_PAYOUT_REQUESTS: 'creator_payout_requests',
  CREATOR_PAYOUT_AUDIT_EVENTS: 'creator_payout_audit_events',
} as const;

export const MONETIZATION_COLUMNS = {
  PAYMENT_WEBHOOKS_RETRY_COUNT: 'retry_count',
  PAYMENT_WEBHOOKS_NEXT_RETRY_AT: 'next_retry_at',
  PAYMENT_WEBHOOKS_LAST_ATTEMPTED_AT: 'last_attempted_at',
} as const;

export const MONETIZATION_FUNCTIONS = {
  PROCESS_MONETIZATION_WEBHOOK: 'process_monetization_webhook',
  RECORD_CREATOR_LEDGER_ENTRY: 'record_creator_ledger_entry',
  GET_CREATOR_LEDGER_BALANCES: 'get_creator_ledger_balances',
  CLAIM_PENDING_WEBHOOK_EVENTS: 'claim_pending_webhook_events',
  APPROVE_CREATOR_LEDGER_ADJUSTMENT: 'approve_creator_ledger_adjustment',
  RESERVE_CREATOR_PAYOUT_REQUEST: 'reserve_creator_payout_request',
  TRANSITION_CREATOR_PAYOUT_REQUEST: 'transition_creator_payout_request',
} as const;

export const AI_TABLES = {
  AI_LEARNING_SESSIONS: 'ai_learning_sessions',
  AI_LEARNING_MESSAGES: 'ai_learning_messages',
  AI_ASSESSMENTS: 'ai_assessments',
  LEARNER_CONCEPT_MASTERY: 'learner_concept_mastery',
  AI_SAFETY_EVENTS: 'ai_safety_events',
} as const;

export const STORAGE_BUCKETS = {
  AVATARS: 'avatars',
  CONTENT_MEDIA: 'content-media',
  COURSE_MATERIALS: 'course-materials',
  PROJECT_ARTIFACTS: 'project-artifacts'
} as const;

export const SECURITY_FUNCTIONS = {
  PREVENT_UNAUTHORIZED_ROLE_ASSIGNMENT: 'prevent_unauthorized_role_assignment',
  HANDLE_NEW_USER: 'handle_new_user',
  IS_PLATFORM_ADMIN: 'is_platform_admin',
  IS_CONVERSATION_MEMBER: 'is_conversation_member',
  IS_COMMUNITY_MEMBER: 'is_community_member',
  PREVENT_AUDIT_LOG_TAMPERING: 'prevent_audit_log_tampering',
  BOOTSTRAP_INITIAL_ADMIN: 'bootstrap_initial_admin'
} as const;

export const SOCIAL_FUNCTIONS = {
  SYNC_POST_STATS: 'sync_post_stats',
  CREATE_SOCIAL_NOTIFICATION: 'create_social_notification'
} as const;

export const LEARNING_FUNCTIONS = {
  SYNC_COURSE_PROGRESS: 'sync_course_progress',
  SYNC_COURSE_ENROLLMENT_COUNT: 'sync_course_enrollment_count'
} as const;

export const CREATOR_COMMUNITY_FUNCTIONS = {
  SYNC_COMMUNITY_MEMBER_COUNT: 'sync_community_member_count',
  SYNC_CHANNEL_SUBSCRIBER_COUNT: 'sync_channel_subscriber_count'
} as const;

/**
 * Child Safety, Age-Appropriate Design & Privacy Tables (from migration 011)
 */
export const CHILD_SAFETY_TABLES = {
  PROFILE_SAFETY_SETTINGS: 'profile_safety_settings',
  GUARDIAN_CONSENTS: 'guardian_consents',
  GUARDIAN_APPROVED_CONTACTS: 'guardian_approved_contacts',
  USER_BLOCKS: 'user_blocks',
  USER_PRIVACY_REQUESTS: 'user_privacy_requests',
} as const;

export const CHILD_SAFETY_FUNCTIONS = {
  CALCULATE_CONSERVATIVE_AGE: 'calculate_conservative_age',
  ENFORCE_MINOR_PRIVACY_DEFAULTS: 'enforce_minor_privacy_defaults',
  PREVENT_CHILD_SAFETY_TAMPERING: 'prevent_child_safety_tampering',
  PREVENT_SAFETY_SETTINGS_TAMPERING: 'prevent_safety_settings_tampering',
  HAS_ACTIVE_EDUCATIONAL_NEXUS: 'has_active_educational_nexus',
  CAN_SEND_DIRECT_MESSAGE: 'can_send_direct_message',
  CAN_POST_IN_CONVERSATION: 'can_post_in_conversation',
  REDEEM_GUARDIAN_CONSENT_TOKEN: 'redeem_guardian_consent_token',
  REVOKE_GUARDIAN_CONSENT: 'revoke_guardian_consent',
  EXECUTE_USER_PRIVACY_TOMBSTONE: 'execute_user_privacy_tombstone',
  IS_ACTIVE_CHILD_SAFETY_OFFICER: 'is_active_child_safety_officer',
} as const;

/**
 * Global Localization & Multilingual Metadata (from migration 012)
 */
export const LOCALIZATION_COLUMNS = {
  PROFILES_PREFERRED_LANGUAGE: 'preferred_language',
  COURSES_LANGUAGE: 'language',
  NOTIFICATIONS_TEMPLATE_KEY: 'template_key',
  NOTIFICATIONS_TEMPLATE_PARAMS: 'template_params',
} as const;

