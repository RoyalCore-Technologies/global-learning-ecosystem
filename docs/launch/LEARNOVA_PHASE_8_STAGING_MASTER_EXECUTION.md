# Learnova — Phase 8 Authoritative Staging Master Execution Package

**Repository:** `/home/noush/global-learning-ecosystem`
**Branch / Local HEAD:** `reconstruct/gh013-clean` @ `6353f6c45e9d5d8df408138bc22f4c4d0ec6a870` (`15` ahead, `0` behind `origin/main` @ `babc51c654dfa3648f077c53df243b9f8116f5ee`; `main` & `backup/pre-gh013-remediation` preserved at `e6aafa9a423a781675eab2b1d23357179aed504e`)
**Supersedes / Reconciles:** `LEARNOVA_PHASE_5_OWNER_HANDOFF.md`, `LEARNOVA_PHASE_7_STAGING_EXECUTION.md`, `LEARNOVA_STAGING_EXECUTION_PACKAGE.md`, and `LEARNOVA_DATABASE_AND_MIGRATION_RUNBOOK.md` (which stopped at migration `013`).
**Companion Matrix, Template & Sync Docs:** `.env.staging.template` (safe non-secret staging placeholders, public vs `[SERVER-ONLY SECRET - VAULT]` boundaries), `LEARNOVA_PHASE_7_STAGING_ACCEPTANCE_MATRIX.md` (`20` acceptance items), `LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md` (historical 3-group sync reference), `LEARNOVA_BACKUP_AND_DISASTER_RECOVERY.md` (`RPO <= 5m`, `RTO <= 60m`).

> **Non-Live & Honesty Boundary:** Local monorepo checks (`133` test files, `993` tests passed, `0` failed, `0` skipped) and PGlite tests are **local/simulated baselines only**. Zero hosted Supabase projects, cloud accounts, billing activations, real PostgreSQL 16 CI runs, or Founder bootstraps have been executed.

---

## Section A & B — Complete 10-Service Staging Inventory, Configuration, Permissions, Health, Failure, Cost & Evidence

### 1. Supabase / PostgreSQL (Auth, Database, RLS, PostgREST)
- **Purpose:** Primary relational datastore (`001`–`019`), Supabase Auth (email/password + TOTP MFA), JWT verification, and database-enforced RLS/FORCE RLS.
- **Required Config Names (Never Actual Secrets):** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server/worker only), `SUPABASE_JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `STAGING_DB_URL` (operator `psql` migration session only; API/Worker use HTTPS/PostgREST via `@supabase/supabase-js`).
- **Minimum Required Permissions:** Dedicated staging project (`learnova-staging`, e.g., `ap-south-1`), completely isolated from production; `service_role` restricted to API & Worker secrets vaults; `anon` key public-safe only under RLS; Auth Redirect URLs scoped strictly to staging (`https://staging.<domain>/auth/callback`, `https://staging.<domain>/auth/reset-password`).
- **Health Check & Expected Result:** `GET <STAGING_API_URL>/health/ready` queries `profiles` (`2500ms` timeout) -> HTTP `200` with `{ status: "ok" }`.
- **Failure Behavior & Rollback:** API `/health/ready` and Web protected routes fail closed with HTTP `503`. Rollback via Supabase PITR snapshot (never blind destructive SQL rollback on live data).
- **Cost / Billing (Owner Approval Required):** Supabase Pro (~`$25/mo`) recommended for PITR (`RPO <= 5m`) and no auto-pause; Free tier lacks PITR.
- **Evidence to Collect:** Project ID, PITR enabled screenshot, Auth URL/MFA config screenshot, `001`–`019` `psql` log, `/health/ready` HTTP `200` output.

### 2. Upstash Redis (Distributed Rate Limiting & Export Throttling)
- **Purpose:** Cross-replica distributed throttling (`DistributedThrottlerStorage`) and authenticated export rate limiting.
- **Required Config Names:** `UPSTASH_REDIS_REST_URL` (`https://`), `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true`.
- **Minimum Required Permissions:** Staging-only Redis database token scoped to REST `/ping` and `/eval`.
- **Health Check & Expected Result:** `/health/ready` executes Redis `/ping` (`1500ms` timeout) -> HTTP `200`; burst requests return HTTP `429` consistently across API replicas.
- **Failure Behavior & Rollback:** With `REDIS_REQUIRED=true` and `RATE_LIMIT_FAIL_CLOSED=true`, Redis timeout/outage fails closed with HTTP `503`. Rollback/recovery: rotate token or switch Upstash region.
- **Cost / Billing (Owner Approval Required):** Upstash Free tier (`<= 10k` cmds/day) for initial QA; Pay-as-you-go (~`$5/mo`) if staging load exceeds free limits.
- **Evidence to Collect:** `/health/ready` response, HTTP `429` burst test output, simulated Redis outage HTTP `503` proof.

### 3. Cloudflare R2 (Private Object Storage)
- **Purpose:** Private storage for course media, user uploads, and avatars via SigV4 presigned `PUT` and `GET` URLs (`[60, 900]s` TTL).
- **Required Config Names:** `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_BUCKET_PRIVATE` / configured bucket names, `STORAGE_REQUIRED=true`, `PUBLIC_UPLOADS_ENABLED=false` (unless explicitly enabled for non-sensitive assets).
- **Minimum Required Permissions:** Staging-only R2 API token scoped strictly to `Object Read & Write` on staging buckets only (no account-wide admin or production bucket access).
- **Health Check & Expected Result:** Startup `createStorageAdapter()` validation succeeds; presigned `PUT` enforces bound `Content-Type` and `Content-Length`; presigned `GET` succeeds only when `scanStatus === 'CLEAN'`.
- **Failure Behavior & Rollback:** Fails closed at API startup if `STORAGE_REQUIRED=true` and credentials/endpoint are invalid. Enable R2 bucket versioning for object recovery.
- **Cost / Billing (Owner Approval Required):** Cloudflare R2 Free tier (`<= 10GB` storage, zero egress); ~$0.015/GB-month above 10GB.
- **Evidence to Collect:** Staging bucket CORS/versioning config, successful presigned `PUT` + `CLEAN` `GET` trace, non-`CLEAN` `GET` denial trace.

### 4. ClamAV Malware Scanning (Upload Gate)
- **Purpose:** Scans every uploaded object before download URLs are issued (`CLEAN` / `INFECTED` / `SCAN_ERROR`).
- **Required Config Names:** `MALWARE_SCANNER_URL` (`https://`), `MALWARE_SCANNER_TOKEN`, `MALWARE_SCANNER_REQUIRED=true`.
- **Minimum Required Permissions:** Private internal/authenticated HTTPS endpoint accepting Bearer token; zero database or Supabase admin access.
- **Health Check & Expected Result:** Scanner HTTP `/health` returns `200`; clean file -> `CLEAN`; EICAR test string -> `INFECTED` (`QUARANTINED`); scanner outage -> `SCAN_ERROR` (retried by `MediaRetryCoordinator`, never promoted to `CLEAN`).
- **Failure Behavior & Rollback:** Fails closed (`SCAN_ERROR` blocks `download-url`). Rollback/recovery: restart ClamAV container and replay `media_retry_jobs`.
- **Cost / Billing (Owner Approval Required):** Dedicated container compute (owner-selected Railway/Fly/ECS tier; minimum 1–2GB RAM recommended for ClamAV signatures).
- **Evidence to Collect:** Scanner `/health` output, EICAR `INFECTED`/`QUARANTINED` DB/API log, scanner-outage `SCAN_ERROR` log.

### 5. Resend Email (Transactional & Guardian Consent Outbox)
- **Purpose:** Delivers verification, notification, and `guardian_consent` emails drained durably from `email_outbox_jobs` (`019`) via `ResendEmailAdapter` and `BackgroundQueueWorkerService`.
- **Required Config Names:** `RESEND_API_KEY`, `EMAIL_FROM` (verified staging sender domain).
- **Minimum Required Permissions:** Staging-only Resend API key restricted to sending from verified staging domain (`SPF`/`DKIM` configured).
- **Health Check & Expected Result:** Worker `email_outbox_jobs` claim/send loop completes with `SENT` status; `guardian_consent` tokens are never logged or returned in API responses (`sanitizeEmailError` redacts errors).
- **Failure Behavior & Rollback:** Exponential backoff retries -> `DEAD_LETTERED` after `maxAttempts=5`. Recovery: fix DNS/API key and replay dead-lettered rows cleanly via idempotency keys.
- **Cost / Billing (Owner Approval Required):** Resend Free tier (`<= 3,000` emails/mo) sufficient for staging; Pro (`$20/mo`) for higher volume.
- **Evidence to Collect:** Verified staging domain SPF/DKIM status, synthetic `email_outbox_jobs` `SENT` row (no PII/token printed), simulated failure -> `DEAD_LETTERED` test.

### 6. Sentry Monitoring (Error Tracking & Scrubbed Telemetry)
- **Purpose:** Captures redacted runtime exceptions across API, Worker, and Web (`SentryTelemetryAdapter`).
- **Required Config Names:** `SENTRY_DSN` (API/Worker), `NEXT_PUBLIC_SENTRY_DSN` (Web), `SENTRY_ENVIRONMENT=staging`.
- **Minimum Required Permissions:** Staging project DSN only (ingest-only); PII/token scrubbing enabled.
- **Health Check & Expected Result:** Synthetic test exception appears in Sentry `staging` environment without PII, JWTs, or secret values.
- **Failure Behavior & Rollback:** Non-blocking local redacted logging fallback if DSN is unreachable/unset. Rotate DSN if leaked.
- **Cost / Billing (Owner Approval Required):** Sentry Developer Free tier (`<= 5k` errors/mo).
- **Evidence to Collect:** Sentry `staging` test event ID screenshot/reference confirming scrubbed payload.

### 7. Isolated Code Lab Runner (External Untrusted Code Execution)
- **Purpose:** Executes learner Code Lab submissions outside NestJS (`CodeSandboxService`), enforcing strict isolation.
- **Required Config Names:** `CODE_SANDBOX_URL` (`https://`), `CODE_SANDBOX_TOKEN`, `CODE_SANDBOX_REQUIRED=true`.
- **Minimum Required Permissions:** Rootless Firecracker/gVisor/ephemeral container with `--network=none`, read-only rootfs, no host mounts, no DB/Supabase/R2 secrets, `timeoutMs <= 5000`, `128MB` RAM, `16KB` output cap.
- **Health Check & Expected Result:** `CodeSandboxService.healthCheck()` reports `{ configured: true, provider }`; `POST /api/v1/courses/lessons/:id/code-lab/evaluate` returns `PASSED`/`FAILED` with runner or `SANDBOX_UNAVAILABLE` if unreachable.
- **Failure Behavior & Rollback:** Strictly fails closed (`SANDBOX_UNAVAILABLE`) — **never** evaluates code in-process inside NestJS. Unset/disable runner URL if misbehaving.
- **Cost / Billing (Owner Approval Required):** External sandbox compute host (owner-selected provider/tier).
- **Evidence to Collect:** `healthCheck()` result, valid submission `PASSED` trace, runner-down `SANDBOX_UNAVAILABLE` trace.

### 8. API & Background Worker Compute (NestJS `dist/main.js` & `dist/worker.js`)
- **Purpose:** Runs HTTP API (`node dist/main.js`) and isolated background worker (`node dist/worker.js` with `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`, `BACKGROUND_QUEUE_POLL_MS`, `WEBHOOK_WORKER_POLL_MS`, `WORKER_SHUTDOWN_TIMEOUT_MS`).
- **Required Config Names:** `NODE_ENV=production`, `PORT`, `API_PREFIX`, `CORS_ORIGIN`, `CERTIFICATE_SIGNING_SECRET`, `FOUNDER_USER_ID`, `PAYMENT_MODE=sandbox`, `ACTIVE_PAYMENT_PROVIDERS`, `CREATOR_SETTLEMENT_HOLD_DAYS`, `AI_PROVIDER_API_KEY` / `GEMINI_API_KEY` (optional/budget-capped).
- **Minimum Required Permissions:** Non-root container user (`USER node` in `apps/api/Dockerfile`); strict `CORS_ORIGIN` pinned to staging web origin; worker separated from HTTP ingress.
- **Health Check & Expected Result:** API `GET /health` & `GET /health/live` -> `200`; `GET /health/ready` -> `200`; Worker logs periodic heartbeat and cleanly drains on `SIGTERM` (stale leases auto-recover via `FOR UPDATE SKIP LOCKED`).
- **Failure Behavior & Rollback:** Container orchestrator drains via `SIGTERM`; roll back to previous container image tag if regression occurs.
- **Cost / Billing (Owner Approval Required):** Railway/Fly/ECS staging compute (e.g., ~$5–$30/mo depending on API + Worker sizing).
- **Evidence to Collect:** API `/health/live` & `/health/ready` `200` logs, Worker heartbeat & `SIGTERM` drain logs, `PAYMENT_MODE=sandbox` confirmation.

### 9. Vercel Web Deployment (Next.js Frontend)
- **Purpose:** Hosts Learnova Next.js App Router frontend with demo mode disabled and security headers active.
- **Required Config Names:** `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `NEXT_PUBLIC_DEMO_MODE=false`, `CSP_MODE=report-only`, `NEXT_PUBLIC_ENABLE_HSTS=true`, `NEXT_PUBLIC_SENTRY_DSN`.
- **Minimum Required Permissions:** Preview/Staging Vercel project isolated from production; no server-only `SUPABASE_SERVICE_ROLE_KEY` exposed in `NEXT_PUBLIC_*` variables.
- **Health Check & Expected Result:** `GET <STAGING_WEB_URL>/api/health` -> HTTP `200`; `/demo` disabled/blocked when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`; `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy-Report-Only` headers present.
- **Failure Behavior & Rollback:** Protected routes return `503` if Supabase is unconfigured. Instant rollback via Vercel deployment promotion revert.
- **Cost / Billing (Owner Approval Required):** Vercel Hobby (`$0`, personal/internal QA; note Vercel Authentication vs shareable links) or Vercel Pro (`$20/mo`, team SLA).
- **Evidence to Collect:** `curl -I <STAGING_WEB_URL>` headers output, `/api/health` `200`, `/demo` disabled verification.

### 10. DNS & TLS (Staging Subdomains & Edge Security)
- **Purpose:** Terminates TLS 1.2+/1.3 for `staging.<domain>` and `staging-api.<domain>` with HSTS and strict CORS alignment.
- **Required Config Names:** Staging DNS `A`/`CNAME` records, TLS certificates, `CAA` records, `NEXT_PUBLIC_ENABLE_HSTS=true`.
- **Minimum Required Permissions:** DNS zone scoped to staging subdomains; Cloudflare Free/Pro WAF rules if proxied.
- **Health Check & Expected Result:** `curl -IsS https://staging.<domain>` and `https://staging-api.<domain>/health` succeed with valid TLS certificate and `Strict-Transport-Security` header.
- **Failure Behavior & Rollback:** Reject plain HTTP; roll back DNS CNAME/TTL if routing fails.
- **Cost / Billing (Owner Approval Required):** Registrar + Cloudflare Free (`$0`) or Pro (`$20/mo`).
- **Evidence to Collect:** TLS handshake / `curl -IsS` header capture.

---

## Section C — Hosted Database Execution (`001`–`020`)

> **Local vs. Real Hosted PostgreSQL Distinction:**
> - **Local PGlite (`pnpm --dir packages/db test`):** Verified locally (`PASS`), but PGlite is an in-process WASM PostgreSQL simulation and **cannot** prove multi-session OS locking, `pg_advisory_xact_lock`, or hosted Supabase Auth/PostgREST RLS behavior.
> - **Real PostgreSQL 16 CI (`.github/workflows/db-schema-drift.yml`):** **`NOT RUN`** (awaiting owner push). Must pass before any hosted staging migration.

1. **Pre-Migration Requirements (Owner-Authorized):**
   - Confirm `.github/workflows/db-schema-drift.yml` passed on real `postgres:16-alpine` (migrations `001`–`020` + `postgres-concurrency-gate.mjs` Tests 1–5 + `@platform/db` Vitest).
   - Confirm target is `learnova-staging` (never production) and **enable Supabase PITR / take a pre-migration snapshot** before running SQL.
   - Run local read-only migration scanner first:
     `node scripts/db/verify-migrations.mjs` (expected: `20` forward migrations, `10` rollbacks `011`–`020`, zero unpinned `SECURITY DEFINER` `search_path`).
2. **Sequential Migration Execution (`001`–`020`):**
   Apply in strict ascending filename order against `$STAGING_DB_URL` (`Port 5432`, `sslmode=verify-full`, `-v ON_ERROR_STOP=1`):
   - `001_role_security_policy.sql` -> `002_learnova_master_schema.sql` -> `003_storage_buckets.sql` -> `004_social_foundation.sql` -> `005_learning_foundation.sql` -> `006_creator_community.sql` -> `007_ai_learning_foundation.sql` -> `008_adaptive_learning.sql` -> `009_ai_safety_and_localization.sql` -> `010_monetization_webhooks.sql` -> `011_child_safety_and_privacy.sql` -> `012_global_localization.sql` -> `013_monetization_inbox_hardening.sql` -> `014_creator_verification_and_ledger.sql` -> `015_webhook_worker_and_ledger_ops.sql` -> `016_creator_payout_architecture.sql` -> `017_p3_trust_safety_hardening.sql` -> `018_founder_master_role.sql` -> `019_durable_background_queues.sql` -> `020_course_certificates.sql`.
3. **Post-Migration Verification Queries (Read-Only):**
   - Confirm `relrowsecurity = true` on `profiles`, `creator_ledger_entries`, `creator_payout_requests`, `creator_payout_audit_events`, `payment_webhook_events`, `guardian_consents`, `messages`, `reports`, `system_audit_logs`, `email_outbox_jobs`, `media_retry_jobs`.
   - Confirm `0` `SECURITY DEFINER` functions in `public` lack a pinned `search_path` in `pg_proc.proconfig`.
   - Confirm `'FOUNDER'` exists in `pg_enum` for `public.user_role`.
4. **Concurrency Tests (`1`–`5`):**
   - Executed in CI by `node scripts/db/postgres-concurrency-gate.mjs` (`ALLOW_EPHEMERAL_PG_TEST=true`, two independent `psql` sessions under `READ COMMITTED`, `statement_timeout=10s`, `lock_timeout=5s`):
     1. Competing payout reservations (`pg_advisory_xact_lock`, exact `5000|0|1000` balance check).
     2. Concurrent webhook claims (`FOR UPDATE SKIP LOCKED`).
     3. Concurrent payout cancellation (`1` `PAYOUT_REVERSAL`, `5000` restored).
     4. Concurrent guardian-consent double-redemption & revoke-vs-redeem races (`<= 1` `ACTIVE` consent).
     5. Non-NULL `request.jwt.claim.sub` authenticated RLS direct-insert denial.
   - **Never** run `postgres-concurrency-gate.mjs` against hosted staging/production; it is strictly for ephemeral CI/local test DBs.
5. **Rollback Limitations & Recovery Procedure:**
   - Migrations `011`–`020` have paired `*_rollback.sql` scripts; migrations `001`–`010` have **no** rollback scripts.
   - On live staging/production data, **prefer Supabase PITR restore** to the pre-migration snapshot rather than running destructive `*_rollback.sql` scripts blindly.

---

## Section D — Security & Account Acceptance Criteria

| Control | Acceptance Requirement | Verification Method |
| :--- | :--- | :--- |
| **Founder Bootstrap & MFA** | Strictly owner-operated: owner registers normally, enrolls TOTP MFA, DB owner runs offline `018` transaction promoting single authorized UUID to `FOUNDER`, and pins `FOUNDER_USER_ID` in API/Worker secrets. | Confirm `COUNT(*) = 1` for `role = 'FOUNDER'` in `profiles`; confirm MFA enforced. |
| **Server-Authoritative Founder Access** | `GET /api/v1/founder/overview` & `/api/v1/founder/audit-logs` return `200` (`subscriptionRequired: false`) for Founder and write `system_audit_logs`; public signup, ordinary users, `ADMIN`, banned, and tombstoned accounts receive `403`. | Negative-control API calls with synthetic non-Founder & `ADMIN` JWTs. |
| **RLS & Authorization** | All sensitive tables enforce RLS/FORCE RLS; no client-supplied role/UID trust; bound pagination on reports/followers/following. | Synthetic-role matrix tests (`Anon`, `Learner`, `Creator`, `Guardian`, `Admin`, `CSO`, `Founder`). |
| **Child Safety & Messaging** | `CHILD`/`TEEN`/`UNKNOWN` cannot receive unrestricted adult private DMs; `017` 16-cell matrix enforced; guardian consent queued via `email_outbox_jobs` without leaking tokens; immediate revocation. | Synthetic `CHILD`/`TEEN`/`UNKNOWN` DM & consent redeem/revoke tests (`403` on bypass). |
| **Media Malware Scanning** | Presigned download URLs require `scanStatus === 'CLEAN'`; EICAR -> `INFECTED`/`QUARANTINED`; scanner outage -> `SCAN_ERROR`. | Upload EICAR + clean file + simulated scanner outage against staging API. |
| **Rate Limiting (Fail-Closed)** | `REDIS_REQUIRED=true` & `RATE_LIMIT_FAIL_CLOSED=true`; burst -> `429` across replicas; Redis outage -> `503`. | Burst script + simulated Upstash outage check. |
| **CSP Report-Only -> Enforce** | Deploy staging with `CSP_MODE=report-only`; inspect browser console/reports across all routes; switch to `CSP_MODE=enforce` only when zero unintended violations remain. | Full staging route walkthrough + header inspection. |
| **Demo Mode Disabled** | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` & `NEXT_PUBLIC_DEMO_MODE=false`; `/demo` and demo banners/accounts inaccessible. | Build check + `GET <STAGING_WEB_URL>/demo` verification. |
| **Payments Sandbox & Payouts Off** | `PAYMENT_MODE=sandbox`, `PAYOUT_SIMULATION_ENABLED=false` (or non-live), `can_receive_payouts=false`; zero live PSP keys or payouts. | Inspect `/api/v1/founder/overview` & `/api/v1/creator/eligibility/me`. |

---

## Section E — Complete End-to-End Execution Sequence & Command Classification

### Command Safety Classification & Execution Scope
- **`[LOCAL]` Safe Read-Only Commands (No cloud/git mutations):**
  - `[LOCAL]` `git fetch origin`, `git status -sb`, `git rev-parse HEAD`, `git diff --cached --check`
  - `[LOCAL]` `node scripts/db/verify-migrations.mjs`
  - `[LOCAL]` `pnpm turbo run test --force`, `pnpm --filter @platform/api exec tsc --noEmit`, `pnpm --filter @platform/web exec tsc --noEmit`, `pnpm --filter @platform/db exec tsc --noEmit`, `pnpm --filter @platform/types exec tsc --noEmit`, `pnpm --filter @platform/web lint`
  - `[LOCAL]` `DRY_RUN=true ./scripts/staging-smoke-test.sh`
- **`[CI]` Ephemeral GitHub Actions Checks (Owner-triggered via push/dispatch):**
  - `[CI]` `.github/workflows/db-schema-drift.yml` (PG16 `001`–`019` + `postgres-concurrency-gate.mjs` Tests `1`–`5`)
  - `[CI]` `.github/workflows/api-container.yml` (`apps/api/Dockerfile`, `/health` `200`, `SIGTERM`)
  - `[CI]` `.github/workflows/staging.yml` (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false` build, `pnpm test`)
- **`[HOSTED]` Owner-Authorized / State-Changing Operations:**
  - `[HOSTED]` GH013 unblock approval on GitHub (`env-validation.spec.ts:152`) + explicit 3-group `git add`/`commit`/`push origin main`
  - `[HOSTED]` 10-service provisioning & billing approvals in dependency order:
    `(1) DNS/TLS & Supabase Pro` -> `(2) Upstash Redis, Cloudflare R2, ClamAV, Resend, Sentry, Code Lab Runner` -> `(3) API & Worker Compute` -> `(4) Vercel Web`
  - `[HOSTED]` `psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f packages/db/migrations/001..019`
  - `[HOSTED]` Offline DB-owner Founder `UPDATE public.profiles SET role = 'FOUNDER' ...` + TOTP MFA enrollment
  - `[HOSTED]` Live `curl -IsS <STAGING_WEB_URL>`, `curl -fsS <STAGING_API_URL>/health/ready`, `./scripts/staging-smoke-test.sh`, Playwright E2E, k6 load test, and Supabase PITR restore drill.

### Ordered Execution Sequence
1. **Owner Git Synchronization (`READY` — Pending Owner Push):**
   - Historical GH013 fixture in `env-validation.spec.ts:152-153` is sanitized in reconstructed branch `reconstruct/gh013-clean` (`6353f6c45e9d5d8df408138bc22f4c4d0ec6a870`, `0` secret-scan hits).
   - Run normal protected fast-forward push `git push origin reconstruct/gh013-clean:main` (never `--force`) and fast-forward local `main`.
2. **Remote CI Gate (`NOT RUN` — Post-Push):**
   - Verify `.github/workflows/db-schema-drift.yml` (PG16 `001`–`020` + concurrency tests `1`–`5`), `.github/workflows/api-container.yml` (Docker build, `/health`, `SIGTERM`), and `.github/workflows/staging.yml` (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) pass on the exact pushed SHA.
3. **Staging Infrastructure Provisioning (Owner-Authorized):**
   - Provision all 10 staging services (Section A/B) in isolated staging accounts/projects; configure secrets in platform vaults (never in Git).
4. **Hosted Database Migrations & Verification:**
   - Enable Supabase PITR / pre-migration snapshot -> apply `001`–`020` sequentially -> run post-migration RLS & `SECURITY DEFINER` queries (Section C).
5. **Founder Bootstrap & MFA (Owner-Only):**
   - Register Founder account -> enroll TOTP MFA -> run offline `018` `UPDATE` -> pin `FOUNDER_USER_ID` -> verify `200` for Founder and `403` for non-Founder/admin.
6. **Deploy API, Worker & Web (`CSP_MODE=report-only`, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `PAYMENT_MODE=sandbox`):**
   - Verify `/health/live`, `/health/ready`, Worker heartbeat, and Web `/api/health`.
7. **Execute 20-Item Staging Acceptance Matrix (`LEARNOVA_PHASE_7_STAGING_ACCEPTANCE_MATRIX.md`):**
   - Run items `1`–`20` (Auth, Courses, Certificates, Code Lab fail-closed, Communities, DMs, Notifications, Creator Onboarding, Moderation/Appeals, Child Safety, Guardian Consent, Account Deletion, 10-Locale + RTL, Malware Scan, Rate Limiting, Payment Sandbox Isolation, Playwright E2E at desktop & `375px`, k6/Artillery load test `p95 < 500ms`, WCAG AA accessibility, and `./scripts/staging-smoke-test.sh`).
8. **CSP Enforcement & PITR Restore Drill:**
   - Confirm zero unintended CSP Report-Only violations -> test `CSP_MODE=enforce` + re-run Playwright.
   - Insert synthetic marker -> execute Supabase PITR restore to pre-marker timestamp -> verify `001`–`019` integrity.
9. **Staging Go / No-Go Gate:**
   - **GO for Controlled Pre-Prod Readiness Only If:** PG16 CI `PASS`, all `20/20` staging matrix items `PASS`, Founder + MFA verified, `CSP_MODE=enforce` clean, PITR restore drill `PASS`, `PAYMENT_MODE=sandbox` & `can_receive_payouts=false` intact.
   - **Additional Production Gates (Still External/Human):** Formal legal/privacy sign-off (`REQUIRES LEGAL REVIEW`) and native-speaker sign-off for the 9 non-English catalogs (`REQUIRES HUMAN SIGN-OFF`).
