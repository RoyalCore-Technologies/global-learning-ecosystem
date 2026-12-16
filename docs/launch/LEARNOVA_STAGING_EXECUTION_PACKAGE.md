# Learnova — Owner-Ready Real PostgreSQL 16 & Supabase Staging Execution Package

**Date:** December 15, 2026  
**Baseline:** `main` @ `04fd7517fb6e7556fd02fa5ded039da18b51fb10`  
**Migrations Covered:** `001`–`019` (`9` paired rollback scripts: `011`–`019`)  

> **Honesty & Non-Live Notice:** All steps below are **owner-ready checklists**. Zero hosted Supabase projects, cloud resources, real Founder identities, or live PostgreSQL 16 CI runs have been executed from this offline environment.

---

## 1. Authorized Real PostgreSQL 16 CI Execution (`.github/workflows/db-schema-drift.yml`)

1. Owner reviews local working tree and explicitly authorizes a commit + push to a non-production branch or `staging` / `main`.
2. Trigger **Database Schema-Drift & PostgreSQL Concurrency Gate** via GitHub Actions (`workflow_dispatch` or path-filtered PR).
3. Workflow runs strictly against an **ephemeral** `postgres:16-alpine` service container (`learnova_ci_ephemeral`, `pg_isready -U postgres -d learnova_ci_ephemeral`):
   - Step A: `node scripts/db/verify-migrations.mjs` (`19` forward, `9` rollbacks, full-function `SECURITY DEFINER` `search_path` scan).
   - Step B: `node scripts/db/postgres-concurrency-gate.mjs` (`ALLOW_EPHEMERAL_PG_TEST=true`, two independent `psql` OS sessions under `READ COMMITTED`, `statement_timeout=10s`, `lock_timeout=5s`):
     - Competing payout reservations (`pg_advisory_xact_lock`, exact `5000|0|1000` balance check)
     - Concurrent webhook claims (`FOR UPDATE SKIP LOCKED`)
     - Concurrent payout cancellation (`1` `PAYOUT_REVERSAL`, `5000` restored)
     - Concurrent guardian-consent double-redemption & revoke-vs-redeem races (`<= 1` `ACTIVE` consent)
     - Non-NULL `request.jwt.claim.sub` authenticated RLS direct-insert denial
   - Step C: `pnpm --dir packages/db test` (PGlite suite).
4. **Acceptance Gate:** Require green exit on Step A, Step B, and Step C on real PostgreSQL 16 before applying migrations to staging Supabase.

---

## 2. Dedicated Supabase Staging Migration Sequence (`001`–`019`)

1. **Create Dedicated Staging Project:** New Supabase project (e.g., `learnova-staging`, region `ap-south-1`), completely isolated from any future production project.
2. **Preflight Checks:**
   - Confirm target is staging (never production!).
   - Verify PITR / daily backups enabled on Supabase project settings.
   - Verify Auth settings: Email + Password ON, Email Confirm ON, TOTP MFA ON.
   - Set Redirect URLs: `https://staging.<domain>/auth/callback`, `https://staging.<domain>/auth/reset-password`, `http://localhost:3000/auth/callback`.
3. **Apply Migrations Sequentially (`Port 5432`, `sslmode=verify-full`):**
   - Execute `001_role_security_policy.sql` through `019_durable_background_queues.sql` in strict ascending order using `psql -v ON_ERROR_STOP=1`.
4. **Post-Migration Verification Queries:**
   - Verify `public.profiles`, `creator_ledger_entries`, `creator_payout_requests`, `creator_payout_audit_events`, `payment_webhook_events`, `guardian_consents`, `messages`, `reports`, `system_audit_logs` have `relrowsecurity = true`.
   - Verify `0` public `SECURITY DEFINER` functions lack `search_path=...` in `pg_proc.proconfig`.
   - Verify `'FOUNDER'` exists in `pg_enum` for `public.user_role`.
5. **Rollback Policy:**
   - Migrations `011`–`019` include paired `*_rollback.sql` scripts.
   - Migrations `001`–`010` have no rollback scripts; recover via pre-migration PITR snapshot.

---

## 3. Owner-Only Founder Bootstrap Checklist (`018`)

1. Owner registers normally via staging Auth UI and confirms email.
2. Owner **enrolls TOTP MFA** immediately in Supabase Auth.
3. Database owner (`postgres` / `supabase_admin`) executes offline in SQL Editor:
   ```sql
   BEGIN;
   UPDATE public.profiles
   SET role = 'FOUNDER', verification_status = 'VERIFIED', age_bracket = 'ADULT'
   WHERE id = '<AUTHORIZED_FOUNDER_USER_UUID>'::uuid;
   SELECT id, role, verification_status, is_banned, is_tombstoned
   FROM public.profiles
   WHERE role::text = 'FOUNDER';
   -- Confirm exactly 1 row matching the authorized owner UUID before COMMIT.
   COMMIT;
   ```
4. Optionally set `FOUNDER_USER_ID=<AUTHORIZED_FOUNDER_USER_UUID>` in staging API secrets vault.
5. Verify negative controls: public signup cannot select `FOUNDER`; ordinary `ADMIN` gets `403` on `/api/v1/founder/overview` and cannot update any profile to `FOUNDER`; Founder gets `200` with `subscriptionRequired: false` and creates a `FOUNDER_OVERVIEW_ACCESSED` entry in `system_audit_logs`.

---

## 4. Synthetic-User RLS Acceptance Matrix (Local PGlite vs. Hosted Supabase)

| Resource | Anon | Learner | Creator | Guardian | Admin | CSO | Founder |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Public `profiles` | Public non-minor fields only | Read public / update own (no `role`) | Read public / update own | Read linked child safe settings only | Active DB-verified read | Safety scope | Exclusive `/founder` API |
| `courses` / `enrollments` | Published courses | Read enrolled / own progress | Own drafts + published | No unrestricted child private override | Moderation read | Moderation read | Read via audit |
| `communities` / `posts` | Public only | Member read/write (age-gated) | Publish within eligibility | No impersonation | Moderation | Moderation | Read via audit |
| `messages` | Deny | 16-cell age/nexus/block matrix | Same | No private chat snooping | Deny private chats | Scoped safety escalation | Deny private bypass |
| `notifications` | Deny | Own only | Own only | Own only | Own only | Own only | Own only |
| `reports` / `moderation` | Deny | Submit + view own (no reporter leak) | Submit + view own | Submit | Active DB-verified queue | Sensitive minor cases | Audit read |
| `creator_ledger_entries` / `payouts` | Deny | Deny | Read own (`can_receive_payouts=false`) | Deny | Dual-admin RPC only | Deny | Read-only via audit |
| `system_audit_logs` | Deny | Deny | Deny | Deny | Restricted | Restricted | Read-only (`/founder/audit-logs`) |
| Private `R2` storage | Deny | Own `CLEAN` signed `GET` | Own uploads (`CLEAN` gate) | Deny child private | Evidence scoped | Evidence scoped | Scoped |

*Status:* Core RLS & RPC policies verified **locally in PGlite** (`124/124` tests across `17` files). **Hosted Supabase RLS verification remains pending staging provisioning.**

---

## 5. Authentication Staging Acceptance Checklist
1. Email/password registration (synthetic account) creates `STUDENT` profile only.
2. Verification email arrives with staging redirect URL (`/auth/callback`).
3. Login succeeds; unverified email blocked where enforced.
4. Logout invalidates session cookie & redirects protected routes to `/auth/login`.
5. Session refresh & expired JWT handling (`401` on API).
6. Forgot-password email & `/auth/reset-password` update flow.
7. Unauthenticated `/founder` redirects; non-Founder `/founder` returns `403` fail-closed.
8. Founder TOTP MFA enrollment & verification challenge.

---

## 6. Infrastructure Dependency Matrix

| Service | Existing Implementation | Required Config (Names Only) | External Auth Needed | Failure Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase** | SSR + `JwtStrategy` + `DatabaseService` + `001`–`019` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` | Staging project + billing owner | Fail-closed `503` (`/health/ready` & middleware) |
| **Upstash Redis** | `DistributedThrottlerStorage` + export limiter | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED`, `RATE_LIMIT_FAIL_CLOSED` | Account/DB creation | Fail-closed `503` in prod / `RATE_LIMIT_FAIL_CLOSED=true` |
| **Cloudflare R2** | `R2StorageAdapter` SigV4 `PUT`+`GET` (`[60,900]s`) | `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_BUCKET_*`, `STORAGE_REQUIRED` | Bucket creation + scoped token | Fail-closed when `STORAGE_REQUIRED=true` |
| **ClamAV** | `HttpMalwareScannerAdapter` (`CLEAN` gate) | `MALWARE_SCANNER_URL`, `MALWARE_SCANNER_TOKEN` | Private container deploy | Fail-closed `SCAN_ERROR` (blocks downloads) |
| **Resend** | `ResendEmailAdapter` + `EmailOutboxCoordinator` + `SupabaseEmailOutboxStore` | `RESEND_API_KEY`, `EMAIL_FROM` | Domain SPF/DKIM + key | Retry w/ backoff → `DEAD_LETTERED` |
| **Sentry** | `SentryTelemetryAdapter` (PII scrubbed) | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ENVIRONMENT` | Project DSN | Non-blocking drop on network error |
| **API / Worker** | `Dockerfile` (`node:22-alpine`), `worker.ts`, `BackgroundQueueWorkerService` | `APP_MODE=api\|worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`, `BACKGROUND_QUEUE_POLL_MS` | Railway/Fly/ECS account | `/health` liveness vs `/health/ready` drain |
| **DNS / TLS / WAF** | `headers.mjs` (`CSP-Report-Only`, HSTS) | Domain, `NEXT_PUBLIC_ENABLE_HSTS=true`, `CSP_MODE` | Registrar + Cloudflare | Strict TLS 1.3; HSTS only on HTTPS prod |

*Payments & payouts remain disabled (`PAYMENT_MODE=sandbox`, `can_receive_payouts=false`).*

---

## 7. Staging-Only CSP Rollout Procedure
1. Deploy staging with `CSP_MODE=report-only` (default in `apps/web/lib/security/headers.mjs`).
2. Browse all core routes (Auth, Dashboard, Courses, Messages, Creator, Admin, Founder, Arabic RTL, Image uploads) and collect browser console / Report-Only violations.
3. Add only verified required origins (Supabase HTTPS/WSS, API origin, Media CDN, Sentry ingest) — never wildcards.
4. Once zero unintended violations appear across staging smoke tests, switch **staging** to `CSP_MODE=enforce` and re-run Playwright acceptance.
5. Keep production on `report-only` until staging enforcement passes with zero regressions.
