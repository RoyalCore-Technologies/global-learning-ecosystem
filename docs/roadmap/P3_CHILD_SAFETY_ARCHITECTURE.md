# LEARNOVA — P3 CHILD SAFETY, PROTECTION, PRIVACY & TRUST ARCHITECTURE

**Milestone:** P3 (Local Implementation & Verification)  
**Important Scope Notice:** This architecture and its local PGlite/NestJS/Web tests do not constitute legal certification (COPPA, GDPR-K, UK AADC, KOSA, etc.), staffed emergency response operations, or external third-party identity/moderation provider activation.

---

## 1. Phase 1 Architecture Audit Summary

| Domain | Existing Capability (`002`, `011`, `P2.1–P2.5`) | Identified Gaps & Vulnerabilities Remediated in P3 |
|---|---|---|
| **Age Classification** | `calculate_conservative_age()` (`011`), `age-classification.util.ts` (`UNKNOWN` fail-closed), `enforce_minor_privacy_defaults()` trigger | Scattered consumption outside `SafetyService` & `CreatorEligibilityService`; contradictory DOB vs profile bracket not blocked uniformly across social/messaging modules. |
| **Safety Policy Engine** | Partial logic split across `SafetyService`, `CreatorEligibilityService`, and SQL RPCs | Missing unified `SafetyPolicyService` with capability evaluation, restriction reason codes, and active DB ban/tombstone/admin checks. |
| **Safety Triggers & RLS (`011`)** | RLS on `profile_safety_settings`, `guardian_consents`, `user_blocks`, `reports` | `prevent_safety_settings_tampering()` was a no-op (`RETURN NEW;`); `011` RLS policies called `is_platform_admin()` instead of `is_unbanned_active_admin()`; `ChildSafetyOfficerGuard` did not verify unbanned/untombstoned profile status. |
| **Guardianship & Consent** | Tokenized SHA-256 invite (`72h` TTL), `redeem_guardian_consent_token()`, `revoke_guardian_consent()`, `guardian_approved_contacts` | `SafetyService.requestGuardianConsent` logged raw guardian email; circular guardianship and expired-yet-unrevoked consents lacked uniform audit + expiry checks; consent audit events needed dedicated immutable logging. |
| **Direct & Group Messaging** | `MessagesService`, `can_send_direct_message()`, `can_post_in_conversation()`, `conversation_participants_insert_safe` | `can_send_direct_message_internal()` did not check `is_banned`/`is_tombstoned` on both parties or restrict `CHILD`/`UNKNOWN` outbound DM initiation to `EVERYONE` adults; no DM initiation endpoint, sender rate limit, or privacy-conscious notification preview sanitization. |
| **Profiles, Discovery & Social** | `profiles_select_privacy_aware` RLS, `ProfilesService`, `PostsService`, `CommentsService`, `CommunitiesService` | `ProfilesService` missed `is_tombstoned` & `user_blocks` filters and leaked follower/following lists for private/minor profiles; `PostsService` and `CommentsService` lacked minor/block/consent enforcement & harmful-link/PII safety triage. |
| **Blocking, Reporting & Moderation** | `user_blocks` table, `reports` table, `ModerationService`, `ChildSafetyOfficerGuard` | No API routes to block/unblock/list blocked users; `reports` lacked structured categories, `NEW`/`TRIAGED`/`UNDER_REVIEW`/`ACTION_REQUIRED`/`ESCALATED` states, appeal workflow, reporter identity redaction, self-review exclusion, and financial-admin separation. |
| **Privacy & Frontend Controls** | `/api/user/export`, `/profile/safety`, `/guardian`, `ReportModal` | Needed block management UI, category + calm guidance in `ReportModal`, consent scope clarity, explicit privacy boundaries on ward messages, and unambiguous demo-mode notices. |

---

## 2. Age-Based Capability & Default Privacy Matrix

| Capability | `UNKNOWN` (Fail-Closed) | `CHILD` (<13) | `TEEN` (13–17) | `ADULT` (18+, Valid Assurance) |
|---|---|---|---|---|
| **Profile Visibility (`is_private`)** | Forced `true` (private) | Forced `true` (private) | Forced `true` (private) | Configurable (`true` default until lowered) |
| **Messaging Permission** | Forced `NOBODY` | `GUARDIAN_APPROVED` only (requires active non-expired consent + approved contact) | Max `VERIFIED_EDUCATORS_WITH_NEXUS` / `GUARDIAN_APPROVED` (`EVERYONE` forbidden) | User-configurable (`EVERYONE`, `MUTUAL_CONNECTIONS`, etc.) |
| **Follow / Discovery** | Hidden from public directory | Hidden; followers/following restricted | Hidden; followers/following restricted | Discoverable only when `is_private = false` and active |
| **Educational Content Reading / AI Tutor** | Restricted read (`ai_assistant` requires age calibration) | Allowed when `ai_assistant` / `community_read` permitted by consent scope | Allowed with age-safe AI & content filters | Full learning access |
| **Public Posts & Comments** | Denied (`AGE_UNKNOWN`) | Requires active guardian consent (`community_post = true`) | Allowed unless suspended/blocked (`MINOR` safety filters active) | Allowed unless banned/tombstoned/blocked |
| **Educational Authoring** | Denied | Denied (`MIN_AUTHOR_AGE_TEEN`) | Allowed **non-monetized** only with `ACTIVE` guardian consent & authorized role | Allowed |
| **Paid Monetization & Creator Payouts** | **Denied** (`false`) | **Denied** (`false`, guardian consent cannot unlock) | **Denied** (`false`, guardian consent cannot unlock) | Allowed only with `VERIFIED` status + adult assurance; real payouts stay locked (`can_receive_payouts = false` in P2/P3) |

*Rule of Conflict Resolution:* Whenever `profiles.age_bracket` conflicts with `profile_safety_settings.birth_year_month`, or `age_assurance_level` is `NONE` for a declared `ADULT`, `SafetyPolicyService` fails closed to the **most restrictive** effective bracket (`CHILD < TEEN < UNKNOWN < ADULT`).

---

## 3. Guardian Consent Lifecycle & Surveillance Boundaries

1. **Initiation:** Minor (`CHILD`/`TEEN`/`UNKNOWN`) submits guardian email (`guardian_email !== child_email`). Backend generates 32-byte random token, stores only SHA-256 `token_hash` (`72h` TTL), logs masked email audit event, and dispatches token out-of-band.
2. **Activation (`redeem_guardian_consent_token`):** Requires authenticated guardian with confirmed email matching `guardian_email`, forbids `guardian === child` or circular `child -> guardian -> child` loops, expires any prior active consent for that ward, sets `status = 'ACTIVE'`, and sets `age_assurance_level = 'GUARDIAN_VERIFIED'`.
3. **Revocation / Expiry (`revoke_guardian_consent`):** Immediately severs `guardian_id`, resets `age_assurance_level = 'NONE'`, sets `messaging_permission = 'NOBODY'`, sets `is_private = true`, purges `guardian_approved_contacts`, and records `GUARDIAN_CONSENT_REVOKED`.
4. **Strict Boundaries:** Guardians manage consent scope and approved contacts; they do **not** receive unrestricted read access to child direct messages, cannot impersonate their ward, and cannot unlock paid monetization or payouts.

---

## 4. Unified Reporting, Blocking, Moderation & Incident Workflow

- **Categories:** `HARASSMENT`, `INAPPROPRIATE_CONTACT`, `IMPERSONATION`, `UNSAFE_CONTENT`, `PRIVACY_VIOLATION`, `SPAM`, `SUSPICIOUS_ACTIVITY`, `OTHER`.
- **Report States:** `NEW` (compatibly mapped alongside legacy `PENDING`), `TRIAGED`, `UNDER_REVIEW` (alongside legacy `INVESTIGATING`), `ACTION_REQUIRED`, `RESOLVED`, `DISMISSED`, `ESCALATED`.
- **Privilege Segregation:**
  - Reporters never have their identity exposed to reported users or general moderation exports; moderation views return a redacted reporter token unless CSO-authorized for child-safety forensics.
  - `moderator_id` cannot match `reporter_id` OR `target_id` (self-review and target self-dismissal forbidden).
  - Financial administrators do **not** automatically obtain Child Safety Officer or content-moderation forensic privileges; CSO routes require active, unbanned, untombstoned `profiles` + `is_child_safety_officer = true`.
- **Incident Workflow:**
  1. `NEW`: Report submitted (deduplicated against open reports by same reporter on same target), optional auto-hide triage for confirmed severe flags without autonomous account termination.
  2. `TRIAGED` / `ESCALATED`: Multilingual keyword heuristics + minor target checks set `severity` (`LOW`–`CRITICAL`) and `is_child_safety_alert`.
  3. `UNDER_REVIEW` / `ACTION_REQUIRED`: Authorized human moderator or CSO inspects forensic evidence (logged in `system_audit_logs`).
  4. `RESOLVED` / `DISMISSED`: Reasoned decision recorded in append-only moderation audit log; confirmed `REMOVE_CONTENT` preserves pre-redaction snapshot and hides/removes violating content.
  5. `APPEAL`: Affected user can submit an appeal reviewed by a **distinct** authorized reviewer (`appeal_reviewer_id <> resolved_by`).

---

## 5. Privacy, Data Minimization & Retention Boundaries

- Public profile queries exclude `birth_year_month`, `guardian_id`, `guardian_email`, `is_child_safety_officer`, and private contact data.
- Account deletion follows a 30-day statutory cooling-off period (`user_privacy_requests`), followed by `execute_user_privacy_tombstone()`, anonymizing PII, zeroing `profile_safety_settings`, revoking active consents, purging conversation rosters, and preserving only immutable financial/safety forensic snapshots required by `ON DELETE RESTRICT` or active investigations.
- Notification previews sanitize/redact private message bodies so lock-screen or email previews never expose minor communications.
- Server logs redact guardian email addresses and secret tokens (`maskEmailForLogs()`).

---

## 6. Administrator Role Boundaries & Incident Response Playbook

- **Role Separation:**
  - General / financial administrators handle ledger reconciliation and payout reviews (`MONETIZATION_TABLES`, `creator_payout_requests`), but do **not** gain access to Child Safety Officer queues or forensic evidence unless explicitly authorized via `is_child_safety_officer = true` on an unbanned, untombstoned account.
  - `ChildSafetyOfficerGuard` and `AdminGuard` both verify active database profile status (`is_banned = false`, `is_tombstoned = false`) on every request to eliminate stale JWT risk.
- **Incident Workflow (Local Platform Support — No Claim of 24/7 Staffed Emergency Ops):**
  1. **Report Received (`NEW`):** User submits categorized report; duplicate open reports are rejected; reporter identity redacted from queue outputs.
  2. **Initial Triage (`TRIAGED` / `ESCALATED`):** Multilingual normalized keywords or minor-contact categories prioritize child-safety cases automatically without taking autonomous irreversible account bans.
  3. **Authorized Review (`UNDER_REVIEW` / `ACTION_REQUIRED`):** Assigned specialist or CSO reviews preserved forensic evidence (audited in `system_audit_logs` & `moderation_audit_logs`).
  4. **Protective Enforcement (`RESOLVED` / `DISMISSED`):** Confirmed violations execute content redaction/hiding or account ban only after pre-removal evidence snapshot succeeds.
  5. **Independent Appeal:** Affected user may appeal resolved decisions; `appeal_reviewed_by` must differ from reporter, target, and original moderator.

---

## 7. Threat Model, Local Test Evidence & Remaining External Blockers

- **Local Implementation & Verification Artifacts:**
  - Migration `017_p3_trust_safety_hardening.sql` + rollback (`017_p3_trust_safety_hardening_rollback.sql`) tested in isolated `@electric-sql/pglite` (`packages/db/src/p3-trust-safety.spec.ts` and `packages/db/src/child-safety.spec.ts`).
  - Central policy engine, guards, rate limiting, PII log redaction, blocking, and moderation appeals tested in NestJS/Vitest (`apps/api/src/safety/p3-comprehensive-security.spec.ts`).
  - Frontend safety, blocking, guardian privacy notice, and report category/guidance tested across `@platform/web`.
- **Remaining External / Legal Blockers:**
  1. Apply migrations `001`–`017` to hosted staging/production Supabase (`BLK-01`/`BLK-02`).
  2. External legal counsel sign-off on jurisdictional COPPA/DPDP/GDPR-K/AADC age-verification and retention schedules (`BLK-07`). Note: specific statutory log/forensic/tombstone retention durations are marked **UNRESOLVED POLICY DECISIONS** pending legal counsel sign-off rather than assumed permanent law.
  3. Provision production transactional email provider for out-of-band guardian consent delivery and configure third-party moderation/age-assurance providers if mandated by policy.

---

## 8. P3.1 Central Policy Engine Route-Coverage Inventory & Incident Operations Boundary

- **Route Coverage Summary:**
  - `ProfilesController` (`GET /profiles/:username`, `POST /profiles/:id/follow`, `GET /profiles/:id/followers`, `GET /profiles/:id/following`): Protected by `OptionalJwtAuthGuard` / `JwtAuthGuard`, `SafetyPolicyService` (`VIEW_PROFILE`, `FOLLOW_USER`), tombstone hiding, and `profiles_select_privacy_aware` + `is_mutually_blocked()` RLS.
  - `PostsController` & `CommentsController` (`GET/POST /posts`, `GET /posts/:slug`, `GET/POST /posts/:postId/comments`): Protected by `OptionalJwtAuthGuard` / `JwtAuthGuard`, `SafetyPolicyService` (`CREATE_POST`, `CREATE_COMMENT`, `scanContentSafety`), and block/author filtering.
  - `ChannelsController`, `CommunitiesController`, `InteractionsController`, `CoursesController`, `AiController`: Enforce `SafetyPolicyService` (`CREATE_CHANNEL`, `JOIN_COMMUNITY`, `FOLLOW_USER`, `ACCESS_AI_ASSISTANT`) and `CreatorEligibilityService` (`PUBLISH_PAID_COURSE`, `RECEIVE_PAYOUTS = false`).
  - `MessagesController` (`GET /messages/conversations`, `GET /messages/conversations/:id`, `POST /messages/conversations/direct`, `POST /messages/conversations/:id`): Protected by `JwtAuthGuard`, `SafetyPolicyService`, distributed + local sliding-window rate limits, symmetric bidirectional `can_send_direct_message` + `can_post_in_conversation`, and locked `conversation_participants_insert_safe` RLS.
  - `ModerationController` & `SafetyController`: Enforce `AdminGuard`, `ChildSafetyOfficerGuard` (`is_active_child_safety_officer()`), `assignSpecialist` UUID + active admin validation, optimistic concurrency resolution lock, minor ban CSO requirement, and reporter identity redaction.
  - **Storage / Uploads / Export:** Avatar uploads (`avatars` bucket, 5 MB image MIME whitelist) use user-scoped `{auth.uid()}/...` storage RLS; `course-materials` is private (`public = false`); `/api/user/export` excludes credentials, payment tokens, admin audit tables, and third-party safety internals.
  - **Accessibility & Incident Scope:** Safety Settings, Guardian Portal, and `ReportModal` provide accessible form labels, `role="status"`/`aria-live="polite"`/`role="alert"` announcements, responsive grid layouts, and demo disclaimers; WCAG audit & emergency operations staffing remain outside automated local code verification.
