# LEARNOVA — P2 Creator KYC & Payouts Architecture and Readiness Audit

**Date:** 2026-12-02  
**Mode:** Audit Only (No Source Code, Migrations, Credentials, or Cloud Changes)  
**Git Baseline:** `main` @ `04fd7517fb6e7556fd02fa5ded039da18b51fb10`  
**Roadmap Position Preserved:** Staging & Live Activation gates (`Stage 2`–`Stage 6`, `BLK-00`–`BLK-10`), `P1` Webhook Inbox / Gate 2 Payment SDK integration, and `P3` Child Safety & Privacy foundations (`011`) remain intact. P2 builds **on top of** P1 settlement readiness and P3 safeguarding controls without bypassing P1 Gate 2 or Stage 6 legal sign-off (`BLK-07`).

---

## 1. Current Architecture

### Identity, Roles & Verification
- **Database (`packages/db/migrations/001_role_security_policy.sql`, `002_learnova_master_schema.sql`):**
  - `public.profiles` stores `role public.user_role NOT NULL DEFAULT 'STUDENT'` (`STUDENT | BEGINNER | EDUCATOR | CREATOR | RESEARCHER | ADMIN`) and `verification_status public.verification_status NOT NULL DEFAULT 'NONE'` (`NONE | PENDING | VERIFIED | REJECTED`).
  - `prevent_unauthorized_role_assignment()` trigger blocks `authenticated` callers from self-assigning privileged roles on insert or mutating `role` on update; `RoleSecurityService` (`apps/api/src/auth/role-security.service.ts`) mirrors this at the API layer.
  - `bootstrap_initial_admin()` (`002`) is currently the only SQL routine that sets `verification_status = 'VERIFIED'`.
- **Backend Guards & Profiles:**
  - `InstructorGuard` (`apps/api/src/courses/guards/instructor.guard.ts`) checks `AUTHORIZED_COURSE_CREATOR_ROLES` (`EDUCATOR`, `CREATOR`, `RESEARCHER`, `ADMIN`) from JWT claims only.
  - `ProfilesService.updateMyProfile()` (`apps/api/src/profiles/profiles.service.ts`) whitelists profile fields so users cannot escalate `role` or `verification_status`.
  - `AuthController.getProfile()` (`apps/api/src/auth/auth.controller.ts`) currently derives `verificationStatus: user.role === 'ADMIN' ? 'VERIFIED' : 'NONE'` from the JWT rather than querying `public.profiles`.

### Monetization, Ledger & Webhooks
- **Constants & Contracts (`packages/types/src/monetization.ts`):**
  - `PLATFORM_REVENUE_SPLIT`: `CREATOR_PERCENTAGE = 0.85` (85%), `PLATFORM_FEE_PERCENTAGE = 0.15` (15%).
  - `CreatorEarningsSummary` & `CreatorPayoutRecord` (`PENDING | PROCESSING | PAID | FAILED`).
- **Database Tables (`002`, `010`, `013`):**
  - `public.payment_webhook_events`: Durable inbox with `(provider, provider_event_id)` uniqueness and 8 states (`RECEIVED | PROCESSING | SUCCESS | DUPLICATE | FAILED | RETRY_PENDING | DEAD_LETTER | IGNORED`). Admin-only `SELECT` RLS.
  - `public.payment_transactions`: Tracks `SUCCEEDED | PENDING | FAILED | REFUNDED` charges; creator attribution is embedded inside JSONB `metadata->>'creator_id'`. Owner/Admin `SELECT` RLS.
  - `public.creator_payout_records`: Tracks `creator_id` (`REFERENCES public.profiles(id) ON DELETE RESTRICT`), `amount_cents`, `currency`, `provider_transfer_id` (`UNIQUE`), `status`, `created_at`. Creator/Admin `SELECT` RLS.
  - `public.process_monetization_webhook(...)` (`013`): Atomic RPC syncing `subscriptions`, `payment_transactions`, and `user_entitlements` with webhook inbox status.
- **API & Web (`apps/api/src/monetization/`, `apps/web/app/creator/page.tsx`):**
  - `GET /api/v1/monetization/creator/earnings` guarded by `JwtAuthGuard` + `AUTHORIZED_COURSE_CREATOR_ROLES`.
  - `POST /api/v1/monetization/webhooks/:provider` performs cryptographic signature verification and durable inbox ingestion (`RECEIVED`).
  - `apps/web/app/creator/page.tsx` renders an 85/15 financial analytics section (`total_gross_cents`, `total_platform_fee_cents`, `available_balance_cents`, `pending_payout_cents`, `lifetime_paid_cents`, `payout_records`).

### Child Safety & Privacy (`011_child_safety_and_privacy.sql`, `apps/api/src/safety/`)
- Conservative end-of-month age classification (`CHILD | TEEN | ADULT | UNKNOWN` defaulting fail-closed to `UNKNOWN`), `profile_safety_settings`, `ChildSafetyOfficerGuard` segregation (`SEC-P2-01`), minor self-elevation lock (`SEC-P2-02`), out-of-band SHA-256 `guardian_consents`, `execute_user_privacy_tombstone()`, and `profiles_select_privacy_aware` RLS policy.

---

## 2. Implemented vs. Partial vs. Missing Functionality

| Capability | Current Codebase Status | Details & Evidence |
| :--- | :--- | :--- |
| Role elevation prevention trigger & service guard | **Implemented** | `001_role_security_policy.sql`, `RoleSecurityService` |
| Child safety age assurance & guardian consent | **Implemented (Offline Email/DB)** | `011_child_safety_and_privacy.sql`, `SafetyService`, `safety.controller.ts` |
| Revenue-split constant (85/15) | **Implemented** | `PLATFORM_REVENUE_SPLIT` in `packages/types/src/monetization.ts` |
| Creator earnings read endpoint | **Implemented (Prototype Read)** | `GET /api/v1/monetization/creator/earnings` |
| Webhook signature verification (Stripe, Razorpay, Lemon Squeezy) | **Implemented** | Raw-body HMAC verification & timestamp replay defense in `apps/api/src/monetization/adapters/*` |
| Durable webhook inbox (`013`) & atomic subscription/entitlement RPC | **Implemented (No Active Worker)** | `ingestWebhook()` + `process_monetization_webhook()`; async worker consumer queued per P1 Phase 5 |
| Payment collection (`createCheckoutSession`, `verifyPaymentStatus`, `requestRefund`) | **Simulated / Stubbed** | All 3 adapters return synthetic IDs/URLs pending P1 Gate 2 SDK integration |
| Creator `verification_status` lifecycle (apply, review, approve/reject) | **Missing** | Enum/column exist in `profiles`, but no submission/review API, admin UI, or verification table exists |
| Creator KYC / KYB & payout eligibility state | **Missing** | No KYC table, provider onboarding status, tax form status, sanctions/hold flags, or payout account link |
| Double-entry creator ledger, holds, disputes & payout initiation | **Missing** | `available_balance_cents` is a live SQL aggregation minus payouts; no settlement holds, clawbacks, or disbursement APIs |
| Payout provider adapter contract & webhooks | **Missing** | `PaymentProviderAdapter` has no recipient onboarding, transfer, or payout lifecycle methods |

---

## 3. Security & Privacy Risks

1. **Displayed Balance Overstates Withdrawable Cash (`available_balance_cents` Hazard):**
   - `MonetizationService.getCreatorEarningsSummary()` (`apps/api/src/monetization/monetization.service.ts:808-882`) scans **all rows** of `payment_transactions` in-memory filtering `tx.metadata?.creator_id === creatorId`, subtracts `REFUNDED` amounts, takes 85%, and subtracts `PAID` + `PENDING` + `PROCESSING` rows from `creator_payout_records`.
   - **Multi-Currency Mixing Bug:** Summing `amount_cents` without grouping by `currency` (e.g., INR paise + USD cents) and returning `currency: 'USD'` produces silent accounting corruption if Razorpay INR transactions exist alongside Stripe USD transactions.
   - **Zero Clearing Window & Refund Clawback Exposure:** Funds become `"Available Balance — Ready for scheduled payout"` (`creator/page.tsx:737-741`) immediately upon payment, with zero T+N clearing hold against chargebacks/disputes/refunds, and `if (totalGrossCents < 0) totalGrossCents = 0` erases negative creator debt balances if refunds occur post-payout.
2. **Role Check Without Verification / KYC / Fraud Gate:**
   - `InstructorGuard` and `MonetizationController.getMyCreatorEarnings` check `role` only. `verification_status` is not verified before publishing paid courses or viewing earnings, and `AuthController.getProfile()` hardcodes `'NONE'` for non-admin creators instead of reading DB status.
3. **Storage & PII Toxic-Data Exposure Risk:**
   - Of the 4 storage buckets in `003_storage_buckets.sql`, `avatars`, `content-media`, and `project-artifacts` are **public** (`course-materials` is private for lessons). Storing identity documents, selfies, PAN/SSN/TIN, or bank account numbers in Learnova DB columns or Supabase Storage would create severe GDPR/CCPA/PCI/KYC breach liability and complicate GDPR Art. 17 erasure vs. statutory financial record retention.
4. **Unconstrained Payout Table State & Duplicate/Race Risk:**
   - `creator_payout_records.status` has no SQL `CHECK` constraint; `processNormalizedEvent()` unconditionally inserts into `creator_payout_records` on `payout.processed`/`payout.failed` rather than performing idempotent row transitions under concurrency locks.
   - `process_monetization_webhook()` (`013`) does not create immutable per-transaction creator ledger entries or enforce subscription-vs-course payout attribution.
5. **Unverified Admin Elevation Gap:**
   - No audited admin API exists to promote `verification_status` or creator roles securely alongside `role_audit_logs` / `system_audit_logs`.

---

## 4. Guardian & Minor Safety Requirements

1. **Strict Adult Eligibility for Direct Payouts:**
   - Unverified (`age_bracket = 'UNKNOWN'`), child (`'CHILD'`, `< 13`), and teen (`'TEEN'`, `13–17`) accounts **must not** onboard directly for KYC, enter commercial contracts, or receive direct payouts.
2. **Separation of Account Age, Creator Status, and Payout Eligibility:**
   - Maintain independent axes: `profiles.age_bracket` (`011`), `profiles.verification_status` (academic/educator trust), and `creator_payout_profiles.payout_eligibility_status` (financial KYC/KYB compliance).
   - A verified educator credential never overrides `age_bracket`, and passing KYC must not allow minors to self-elevate `age_bracket` (`SEC-P2-02`).
3. **Guardian Involvement & Statutory Guardrails:**
   - If the business eventually permits supervised teen academic creators, payouts must be **blocked by default** until legal counsel (`BLK-07`) defines jurisdiction-specific custodian/guardian payee agreements, explicit active `guardian_consents` scope, and guardian KYC onboarding in the adult guardian's legal name—never collecting identity documents from minors directly.
4. **Data Privacy & Tombstoning Compatibility:**
   - Preserve `creator_payout_records.creator_id ON DELETE RESTRICT` and financial audit immutability while ensuring `execute_user_privacy_tombstone()` freezes active payout profiles and retains only statutory ledger metadata (never raw KYC documents inside Learnova).
   - Never expose `age_bracket`, `birth_year_month`, `guardian_id`, KYC status details, or payout records on public profile routes (`getProfileByUsername`, `channels`) or application logs.

---

## 5. Payout-Provider Limitations

| Provider | Current Support | Collection Model | Marketplace Payout Suitability | Key Limitations & Prerequisites |
| :--- | :--- | :--- | :--- | :--- |
| **Stripe** | Adapter contract + webhook verification (checkout/refund stubbed) | Merchant gateway / Connect | **Strong Fit (Stripe Connect Express/Custom)** | Requires Stripe Connect platform approval, hosted Connect onboarding (`account_links`), `account.updated` / `capability.updated` / `payout.*` / `charge.dispute.*` webhooks, KYC/tax handled off-platform by Stripe. |
| **Razorpay** | Adapter contract + webhook verification (checkout/refund stubbed) | Domestic & cross-border gateway | **Possible via Razorpay Route / RazorpayX (India)** | Standard Checkout does **not** split or disburse creator payouts; Route/Linked Accounts require RBI/KYC onboarding, linked bank verification, Indian entity approval, and INR settlement rules. |
| **Lemon Squeezy** | Adapter contract + webhook verification (checkout/refund stubbed) | Merchant of Record (MoR) | **Unsuitable for Creator Marketplace Payouts** | Lemon Squeezy acts as Merchant of Record settling to a single platform merchant entity (`payout.*` webhooks are not supported for sub-creators; no creator KYC or split-payout APIs). |

**Additional Cross-Cutting Constraint:** All three adapters currently return simulated IDs/URLs for checkout/refunds (`P1` Stage 3.3 SDK integration pending Gate 2 sign-off and live sandbox keys).

---

## 6. Proposed Architecture (Minimum Safe P2 Design)

### Principle: Hosted KYC Delegation + Immutable Double-Entry Settlement Ledger
1. **Zero Raw ID Storage Inside Learnova:**
   - Delegate identity document collection, selfie/liveness checks, PAN/TIN/W-9/W-8BEN collection, bank account verification, and sanctions screening to a regulated PSP (e.g., Stripe Connect Express / Razorpay Route linked accounts).
   - Learnova stores **only** non-sensitive references: `provider`, `provider_account_id`, `kyc_status`, `payouts_enabled`, `charges_enabled`, `tax_form_status`, `requirements_due` summary flags, `country_code`, and `verified_at`.
2. **Minimum Safe Database Schema Additions (Future P2 Migration):**
   - `public.creator_verification_requests`: Non-PII educator/creator credential & portfolio application metadata (`user_id`, `requested_role`, `affiliation`, `portfolio_url`, `status`, `reviewed_by`, `reviewed_at`, `decision_notes`, RLS restricted to owner + admins).
   - `public.creator_payout_profiles`: One-to-one with `profiles(id)` (`provider`, `provider_account_id`, `kyc_status`, `payouts_enabled`, `country_code`, `default_currency`, `age_eligibility_checked_at`, RLS restricted to owner + platform admins; zero bank/SSN/ID fields).
   - `public.creator_ledger_entries` (append-only, immutable trigger matching `system_audit_logs`): Per-currency, signed minor-unit entries (`EARNING_CREDIT`, `PLATFORM_FEE_DEBIT`, `REFUND_CLAWBACK`, `DISPUTE_HOLD`, `DISPUTE_RELEASE`, `PAYOUT_RESERVE`, `PAYOUT_SETTLED`, `PAYOUT_REVERSAL`), `currency`, `available_at` (clearing hold window timestamp), `source_transaction_id`, `payout_id`, `idempotency_key` (`UNIQUE`).
   - Tighten `public.creator_payout_records`: Add SQL `CHECK` constraint (`PENDING | PROCESSING | PAID | FAILED | REVERSED`), `provider`, `provider_account_id`, `failure_reason`, `updated_at`, `idempotency_key UNIQUE`.
   - Separate `dispute_records` / dispute tracking triggered by `charge.dispute.created` / `charge.dispute.closed`.
3. **API & Access Control Boundaries:**
   - **Eligibility Gate (`CreatorPayoutEligibilityGuard`):** Requires `role` in `AUTHORIZED_COURSE_CREATOR_ROLES`, `age_bracket === 'ADULT'`, `!is_banned`, `!is_tombstoned`, `verification_status === 'VERIFIED'`, and `payouts_enabled === true`.
   - **Admin Review Endpoint:** Admin-only (`AdminGuard`) audited verification review updating `verification_status` + optional role promotion atomically with `role_audit_logs` & `system_audit_logs`.
   - **Ledger-Backed Earnings & Payout Endpoints:** Group balances strictly by `currency` (`clearing_balance_cents`, `withdrawable_balance_cents`, `negative_clawback_cents`, `pending_payout_cents`, `lifetime_paid_cents`) derived from `creator_ledger_entries` under row locks (`SELECT ... FOR UPDATE` / PostgreSQL RPC) before initiating any provider transfer.

---

## 7. Dependency-Ordered Implementation Plan

1. **Prerequisite Gate (External / P1):** Complete Stage 2 networked lockfile/CI verification, Stage 3 staging provisioning, and P1 Phases 3–5 (real payment SDKs + async webhook inbox consumer calling `013` RPC + `charge.dispute.*` normalization).
2. **P2 Phase 1 — Schema & Immutable Ledger Foundation:** Add migration for `creator_verification_requests`, `creator_payout_profiles`, `creator_ledger_entries`, and `creator_payout_records` hardening, plus atomic PostgreSQL RPCs for ledger credit/clawback/payout reservation and strict RLS policies.
3. **P2 Phase 2 — Creator Academic Verification & Admin Review Workflow:** Fix `AuthController.getProfile()` DB lookup; implement verification application & Admin-audited approval endpoints + UI in `/creator` and `/admin` while enforcing minor (`age_bracket !== 'ADULT'`) isolation.
4. **P2 Phase 3 — Ledger-Backed Multi-Currency Earnings & Dispute/Refund Reversals:** Replace full-table scan in `getCreatorEarningsSummary()` with currency-grouped `creator_ledger_entries` aggregation (clearing holds + clawbacks) without breaking existing 85/15 arithmetic.
5. **P2 Phase 4 — Hosted PSP Payout Onboarding Adapter:** Extend `PaymentProviderAdapter` with optional `PayoutProviderCapability` (Stripe Connect Express first; Razorpay Route if India legal/entity onboarding completes), ingest `account.updated` / `payout.*` webhooks via `013` inbox.
6. **P2 Phase 5 — Admin & Creator Studio Financial UI + Safeguards:** Update `/creator` to distinguish *Pending Settlement (Holding)* vs *Verified Withdrawable Balance* per currency, show KYC status cleanly, and block payout triggers until all eligibility gates pass.

---

## 8. Test Strategy

- **Database / PGlite Tests (`packages/db`):**
  - Append-only immutability on `creator_ledger_entries` (rejects `UPDATE`/`DELETE`), RLS isolation ensuring creators cannot read/mutate others' KYC or payout profiles, and idempotent RPC concurrent payout reservation (preventing double-withdrawal).
  - Multi-currency separation checks, refund/dispute clawbacks creating negative balances, and `execute_user_privacy_tombstone()` freezing payout profiles while retaining tax ledger audit rows.
- **API Integration & Unit Tests (`packages/api`):**
  - `CreatorPayoutEligibilityGuard` rejecting `CHILD`, `TEEN`, `UNKNOWN`, `verification_status !== 'VERIFIED'`, banned, tombstoned, or incomplete-KYC accounts.
  - Webhook tests for `account.updated`, `charge.dispute.created`, `payment.refunded` post-payout clawbacks, and `payout.paid`/`payout.failed` idempotency using synthetic fixtures (no live credentials).
  - Multi-currency earnings aggregation without INR/USD commingling.
- **Web Tests (`apps/web`):**
  - Creator Studio verification state rendering (`NONE`/`PENDING`/`VERIFIED`/`REJECTED`), clearing vs withdrawable labels, and Admin verification review permissions.

---

## 9. External Approvals and Blockers

1. **Legal & Minor-Safeguarding Counsel (`BLK-07`):** Confirm jurisdictional age rules (`< 18` prohibition vs custodial guardian payout eligibility), creator contractor terms, tax reporting responsibilities (1099 / W-8BEN / GST / TDS), and refund dispute liability.
2. **Corporate PSP & Marketplace Underwriting (`P1 Gate 2` + `BLK-05`):** Corporate onboarding & platform approval for **Stripe Connect** (marketplace sub-merchant payouts) and/or **Razorpay Route / RazorpayX** (requires registered Indian business entity & RBI KYC/nodal account compliance).
3. **Stage 2 / Stage 3 Prerequisites (`BLK-01`, `BLK-02`, `BLK-03`, `BLK-05`):** Live Supabase staging with `001`–`013` applied, Upstash Redis rate limiting, Resend transactional notifications, and Sentry monitoring.
4. **Operational Fraud & Manual Escalation SOP:** Treasury reconciliation, suspicious spike freezes, and tax/audit retention procedures approved by adult finance/platform owners.

---

## 10. Recommended Next Implementation Milestone

**First Concrete P2 Milestone (Only After Gate / Legal Prerequisites Are Unblocked):**
- **P2 Milestone 1 — Creator Verification Workflow & Immutable Multi-Currency Ledger Schema:**
  - Strictly limited to database migration + PGlite tests + API endpoints for (a) non-PII creator academic verification submission and audited admin review, (b) currency-grouped immutable `creator_ledger_entries` with clearing holds and refund clawbacks, and (c) adult/verification guards—**before** connecting any live payout transfer adapter or PSP Connect onboarding keys.

---

## 11. P2.1 Implementation Update — Creator Eligibility, Age Restrictions & Guardian Safeguards

### Implemented Controls (No Schema Migration Required)
1. **Shared Contract (`packages/types/src/eligibility.ts`):**
   - Added `CreatorEligibilityEvaluation`, `CreatorEligibilityStatus`, `CreatorEligibilityRestrictionCode`, `CreatorConsentSummaryStatus`, `ApplyCreatorVerificationDto`, and `ReviewCreatorVerificationDto`.
   - Explicitly separates `age_bracket`, `age_assurance_level`, `role`, `verification_status`, `guardian_consent_status`, `can_author_educational_content`, `can_publish_paid_courses`, `can_access_monetization_earnings`, and `can_receive_payouts` (fixed `false` pending PSP onboarding).
2. **Authoritative Backend Evaluation (`apps/api/src/creator-eligibility/`):**
   - Extracted conservative age classification helper into `apps/api/src/safety/age-classification.util.ts` shared by `SafetyService` and `CreatorEligibilityService`.
   - Implemented `CreatorEligibilityService` evaluating `profiles`, `profile_safety_settings`, and `guardian_consents` server-side via admin DB client without leaking raw PII (`birth_year_month`, `guardian_email`, `guardian_id`).
   - Enforces fail-closed checks on `CHILD`, `TEEN` (non-monetized free educational participation only when consent is `ACTIVE` and unexpired/unrevoked), `UNKNOWN`/unassured age, contradictory DOB vs. profile age flags, banned, and tombstoned accounts.
   - Added `GET /api/v1/creator/eligibility`, `POST /api/v1/creator/eligibility/apply` (non-PII academic application for verified adults), `GET /api/v1/creator/eligibility/admin/:userId`, and `PATCH /api/v1/creator/eligibility/admin/:userId/verification` (Admin-only, blocks self-review and minor approval, writes `role_audit_logs` & `system_audit_logs`).
3. **Server Endpoint Enforcement:**
   - `InstructorGuard` (`apps/api/src/courses/guards/instructor.guard.ts`), `CoursesService.createCourse` & `updateCourse` (`apps/api/src/courses/courses.service.ts`), `ChannelsService.createChannel` (`apps/api/src/channels/channels.service.ts`), `MonetizationController` (`GET creator/earnings` & fail-closed `POST creator/payouts/request`), `MonetizationService.createCheckoutSession` (`course_id` verification), and `AuthController.getProfile()` (`profiles` DB role & `verification_status` lookup).
4. **Frontend UI & Safeguarding Alignment:**
   - Updated Creator Studio (`apps/web/app/creator/page.tsx`) and Demo Service (`apps/web/lib/demo/demo-service.ts`) to surface server-authoritative eligibility badges, provide non-PII academic verification submission, replace `"Ready for scheduled payout"` copy with explicit lock messaging when `can_receive_payouts === false`, and restrict Paid/Premium track options unless eligible.
   - Added **Creator Verification** review panel to Admin Center (`apps/web/app/admin/page.tsx`) to inspect non-PII eligibility and record audited approval/rejection decisions.

### Verification Coverage & Remaining P2.2+ Dependencies
- **Verified in P2.1:** Unit & controller/service security specs in `apps/api/src/creator-eligibility/creator-eligibility.service.spec.ts`, `courses.service.spec.ts`, `monetization.controller.spec.ts`, `apps/web/app/creator/creator.spec.ts`, and `apps/web/app/admin/admin.spec.ts`.
- **Remaining P2.2+ Scope (Unchanged Roadmap Gates):** Immutable per-currency `creator_ledger_entries` migration (`P2` Milestone), T+N clearing holds & dispute/refund clawbacks, hosted PSP Connect/Route onboarding (`BLK-05` / `P1 Gate 2`), and legal/tax/minor counsel sign-off (`BLK-07`).

---

## 12. P2.2 & P2.3 Implementation Update — Verification Requests, Immutable Multi-Currency Ledger, Worker & Reconciliation

### Persistent Verification Requests & Ledger (`014_creator_verification_and_ledger.sql`)
- Added `public.creator_verification_requests` (non-PII fields, owner/admin RLS via `is_unbanned_active_admin()`, anti-self-review trigger, immutable review history, max 1 open `PENDING` request per user).
- Added append-only `public.creator_ledger_entries` with signed `bigint` minor units, ISO-4217 uppercase currency separation, gross/net/fee reconciliation constraints, sensitive-data exclusion, T+N `settlement_eligible_at`, negative deficit preservation, and RPCs `record_creator_ledger_entry` + `get_creator_ledger_balances`.
- Enforced active DB-backed admin verification (`isActiveAdminInDb`) across all `CoursesService` course/module/lesson mutations and `MonetizationController` admin routes.

### Durable Webhook Consumer Worker (`WebhookInboxWorkerService` + `015_webhook_worker_and_ledger_ops.sql`)
1. **Worker Lifecycle:**
   - Optional polling (`ENABLE_WEBHOOK_WORKER=true`, non-test) or explicit admin trigger (`POST /api/v1/monetization/admin/webhooks/worker/run`).
   - Calls `public.claim_pending_webhook_events(p_worker_id, p_batch_size, p_lease_seconds, p_now)` using `FOR UPDATE SKIP LOCKED` to claim disjoint batches in arrival order without concurrent double-processing.
   - Enforces per-`ordering_key` FIFO ordering so refunds/disputes never overtake earlier unprocessed events sharing the same subscription/transaction correlation key.
   - Automatically recovers abandoned `PROCESSING` leases when `locked_at` expires (`leaseSeconds`, default `60s`), incrementing `retry_count` and restoring `RETRY_PENDING`.
2. **Retry Policy & Structured Observability:**
   - Exponential backoff (`computeBackoffSeconds`: `min(maxSeconds, baseSeconds * 2^(attempt - 1))`, default `30s` base capped at `3600s`).
   - Strips bearer tokens and provider key prefixes (`whsec_`, `sk_live_`, `rk_live_`, JWTs) via `sanitizeErrorMessage()` before saving `error_message` or emitting JSON logs.
   - Uses deterministic transaction/ledger idempotency keys (`tx_<provider>_<providerEventId>`, `earning:<provider>:<providerTxId>`) so replays cannot duplicate financial rows.
3. **Dead-Letter Recovery:**
   - Exhausted retries (`retry_count >= maxAttempts`, default `5`) or permanent non-retryable `BadRequestException` errors move the event to `DEAD_LETTER` (`dead_lettered_at` set) and write `WEBHOOK_DEAD_LETTERED` to `system_audit_logs`.
   - Active DB admins can replay recovered events via `POST /api/v1/monetization/admin/webhooks/:inboxId/requeue` (`DEAD_LETTER`/`FAILED` -> `RETRY_PENDING`, audited as `WEBHOOK_DEAD_LETTER_REQUEUED`).

### Non-Destructive Reconciliation (`LedgerReconciliationService`)
- `GET /api/v1/monetization/admin/reconciliation` compares `payment_transactions` against `creator_ledger_entries` per currency without modifying or deleting entries.
- Flags `MISSING_LEDGER_ENTRY`, `DUPLICATE_LEDGER_ENTRY`, `INVALID_REVENUE_SPLIT` (85/15 check), `REFUND_REVERSAL_MISMATCH`, `DISPUTE_HOLD_MISMATCH`, `CURRENCY_MISMATCH`, `SETTLEMENT_HOLD_INCONSISTENCY`, and `NEGATIVE_CREATOR_BALANCE`, writing a non-sensitive `LEDGER_RECONCILIATION_RUN` audit log.

### Dual-Control Manual Adjustments (`ManualAdjustmentService` + `creator_ledger_adjustment_requests`)
- Admin-only `POST /api/v1/monetization/admin/adjustments` (`PENDING_APPROVAL`) + distinct second-admin `POST .../:id/approve` / `:id/reject`.
- Enforced at both NestJS service and PostgreSQL trigger/RLS/RPC (`approve_creator_ledger_adjustment`):
  - Two distinct active unbanned DB admins required (`approved_by <> requested_by` and `rejected_by <> requested_by`);
  - Neither admin may adjust their own creator ledger (`creator_id <> requested_by`, `creator_id <> approved_by`);
  - Approval atomically posts an append-only `MANUAL_ADJUSTMENT` entry and seals the adjustment request immutably (`APPROVED_POSTED`), logged in `system_audit_logs`.

### Remaining Operational Dependencies Before Live P2.4 Payouts
1. Apply migrations `001`–`015` in staging/production Supabase during Stage 3 (`BLK-01`/`BLK-02`).
2. Complete `P1 Gate 2` payment SDK integration, hosted Stripe Connect / Razorpay Route underwriting (`BLK-05`), and legal/tax sign-off (`BLK-07`).
3. Enable `ENABLE_WEBHOOK_WORKER=true` in production API worker deployment with alerting on `DEAD_LETTER` and negative ledger balances (`can_receive_payouts` remains `false`).

---

## 13. P2.4 Payout Architecture, Provider Abstraction & Safe Simulations (Local Implementation)

### 1. RPC Fallback Hardening (Closed P2.3 Gap)
- Removed the non-atomic client-table fallback from `ManualAdjustmentService.approveAdjustment()`.
- Missing or `42883` `approve_creator_ledger_adjustment` RPC calls now fail closed (`InternalServerErrorException`) without modifying ledger rows or adjustment status.

### 2. Schema, State Machine & Concurrency Guarantees (Migration `016`)
- **`creator_payout_provider_accounts`**: Non-PII, non-banking provider onboarding readiness registry (`UNCONFIGURED`, `STRIPE_CONNECT_STUB`, `RAZORPAY_ROUTE_STUB`), excluding `SIMULATED_TEST_PAYOUT` and defaulting `payouts_enabled = false`.
- **`creator_payout_requests` & `creator_payout_audit_events`**: Directed state machine supporting `INELIGIBLE`, `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `PROVIDER_PENDING`, `COMPLETED`, `FAILED`, and `CANCELLED` with append-only state audit history.
- **PostgreSQL Advisory Locks & Ledger Reservations**: `reserve_creator_payout_request` acquires `pg_advisory_xact_lock(hashtext(creator_id || ':' || currency))`, re-evaluates adult/verified eligibility and settled `get_creator_ledger_balances` balance, and posts an atomic `PAYOUT_RESERVE` (`-amount`) ledger entry. Cancellations or failures call `transition_creator_payout_request`, atomically posting `PAYOUT_REVERSAL` (`+amount`).
- **Real-Transfer Lock**: SQL trigger `enforce_creator_payout_request_security` forbids production requests (`is_simulation = false`) from entering `PROVIDER_PENDING` or `COMPLETED` unless `creator_payout_provider_accounts.payouts_enabled = true` and `onboarding_status = 'ACTIVE'`. No client or creator can mark a payout `COMPLETED`.

### 3. Provider Interfaces, Currency Limits & Safe Simulation Isolation
- **Adapters (`PayoutProviderAdapter`)**: `UnconfiguredPayoutProvider`, `StripeConnectStubPayoutProvider`, and `RazorpayRouteStubPayoutProvider` fail closed (`PAYOUT_PROVIDER_NOT_ONBOARDED`, `moneyTransferred: false`). Neither Stripe Connect nor Razorpay Route/RazorpayX is activated.
- **Currency Limits (`PayoutPolicyService`)**: Configurable minor-unit min/max limits per currency (`DEFAULT_POLICY` defaults overridable via `PAYOUT_POLICY_LIMITS_JSON`).
- **Simulation Isolation (`SimulatedTestPayoutProvider`)**: Blocked unconditionally when `NODE_ENV=production` or `PAYOUT_SIMULATION_ENABLED !== 'true'`. Simulation runs (`is_simulation = true`, `execution_mode = 'SIMULATION'`) are barred by SQL check constraints from touching `creator_ledger_entries` or real onboarding tables and emit explicit non-transfer disclaimers (`money_transferred: false`).

### 4. Authorization & Outstanding Blockers
- Creators may inspect eligibility, create `DRAFT` / `INELIGIBLE` snapshots, submit reservations (`DRAFT -> PENDING_REVIEW`), and cancel unfinalized requests (`creator_payout_requests` RLS restricts `SELECT` to owner or active DB admin).
- Approval (`PENDING_REVIEW -> APPROVED`), dispatch readiness checks, and isolated non-production simulations require active unbanned DB admin verification (`reviewed_by <> creator_id`).
- **Outstanding Blockers Before Live Payouts (`can_receive_payouts: false`):** Staging/production migration rollout (`001`–`016`), P1 Gate 2 live SDK/webhook integration, Stripe Connect / Razorpay Route underwriting (`BLK-05`), and legal/tax sign-off (`BLK-07`).

---

## 14. P2.5 Independent Security Acceptance Audit & Remediation

### 1. Inspected Files & Boundaries
- **Migrations & Rollbacks (`014`, `015`, `016`):** Verified RLS, `SECURITY DEFINER` `SET search_path = public, pg_temp`, `service_role`-only grants, append-only ledger/audit triggers, rollback scoping, and concurrency locking (`pg_advisory_xact_lock`, `FOR UPDATE`).
- **NestJS Guards & Routes:** Inspected `JwtAuthGuard`, `JwtStrategy`, `AdminGuard`, `CreatorEligibilityController`, `CreatorEligibilityService`, `ManualAdjustmentService`, `MonetizationController`, `MonetizationService`, `PayoutService`, `PayoutPolicyService`, and `SimulatedTestPayoutProvider`.

### 2. Confirmed Security Findings & Applied Fixes
| Finding | Severity | Remediation Applied | Status |
|---|---|---|---|
| `AdminGuard` lacked explicit `@Inject(DatabaseService)` and permitted missing `DatabaseService` in non-test environments | **HIGH** | Added `@Inject(DatabaseService)` on `AdminGuard`, `MonetizationController`, and `PayoutService`; `AdminGuard` now throws `ForbiddenException` in `NODE_ENV=production` if `DatabaseService` is absent. | **FIXED** |
| Legacy `payout.processed` / `payout.failed` webhook cases in `MonetizationService` inserted `creator_payout_records` via `tr_${Date.now()}`; legacy `getCreatorEarningsSummary` fallback omitted `can_receive_payouts: false` | **HIGH** | Blocked legacy webhook inserts into `creator_payout_records` (logged fail-closed security warning), enforced `can_receive_payouts: false` on fallback summary, and required `CreatorLedgerService` in `NODE_ENV=production`. | **FIXED** |
| Migration `016` SQL RPCs/triggers lacked explicit conservative DOB re-check, `provider_code` immutability, actor-type cross-isolation, and pre-reversal terminal checks | **HIGH** | Hardened `016_creator_payout_architecture.sql`: locked `provider_code` as immutable, added `calculate_conservative_age(birth_year_month) >= 18` check in `reserve_creator_payout_request`, enforced active DB admin checks on all `'ADMIN'` transitions, isolated `'SIMULATOR'` vs `'PROVIDER_WEBHOOK'` actors, and rejected terminal transitions before `PAYOUT_REVERSAL`. | **FIXED** |
| Query parameter `amount_minor_units` in `GET /monetization/creator/payouts/eligibility` accepted floats/NaN before validation | **MEDIUM** | Enforced strict positive integer digit check (`/^\d+$/`) with `BadRequestException` in `MonetizationController.getMyPayoutEligibility()`. | **FIXED** |

### 3. Multi-Session Real PostgreSQL Concurrency Status
- **Status:** **NOT RUN** — Verified via `which psql pg_isready`, `docker ps`, `ss -tln`, and env checks that no local PostgreSQL server or running Docker DB container is provisioned on this host; hosted databases were intentionally untouched per safety policy.
- **Mitigated Locally via PGlite:** `packages/db/src/payout-architecture.spec.ts` executes migrations `001`–`016` against `@electric-sql/pglite` and validates `pg_advisory_xact_lock`, concurrent `Promise.allSettled` reservations, single `PAYOUT_REVERSAL` idempotency, DOB contradiction blocking, trigger immutability, and RLS isolation.

### 4. Final P2 Local Acceptance Status & External Activation Blockers
- **P2.1–P2.5 Local Status:** Locally implemented and verified across PGlite SQL/RLS/RPC suites and NestJS/Vitest unit & integration suites (`can_receive_payouts` remains `false`). Not declared production-ready.
- **Remaining External/Deployment Blockers:** (1) Apply migrations `001`–`016` on staging/production Supabase (`BLK-01`/`BLK-02`); (2) execute true multi-session PostgreSQL `READ COMMITTED` concurrency suite against a dedicated local/staging Postgres instance; (3) complete P1 Gate 2 PSP SDK & Stripe Connect / Razorpay Route underwriting (`BLK-05`); and (4) obtain legal/tax sign-off (`BLK-07`).
