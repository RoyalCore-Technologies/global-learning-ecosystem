# Learnova — Phase 7 Complete Staging Execution Guide

**Repository:** `/home/noush/global-learning-ecosystem`
**Local Baseline:** `124` test files, `966` tests passed (`0` failed, `0` skipped) — **`PASS` Locally**
**Precondition:** Do **not** run hosted staging migrations or deploy staging until the owner completes GH013 unblock, pushes `main`, and confirms `.github/workflows/db-schema-drift.yml` (PostgreSQL 16) + `.github/workflows/api-container.yml` pass.

---

## 1. Remote CI Dependency (`BLOCKED` / `NOT RUN`)
- **Required Before Staging Migrations:**
  1. `.github/workflows/db-schema-drift.yml` — `postgres:16-alpine` applies `001`–`019` cleanly and passes `postgres-concurrency-gate.mjs` Tests 1–5 + `@platform/db` Vitest.
  2. `.github/workflows/api-container.yml` — Docker build of `apps/api/Dockerfile`, `GET /health` HTTP `200`, and `SIGTERM` shutdown.
  3. `.github/workflows/staging.yml` — `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` build, `pnpm test`, `tsc`, `lint`, and optional Playwright E2E.

---

## 2. Complete 10-Service Staging Infrastructure Matrix

| Service | Required Config | Health Check | Failure Behavior | Security & Monitoring | Recovery & Activation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Supabase Staging** | Dedicated staging URL, anon key, server-only `service_role`, JWT secret | `/health/ready` queries `profiles` (`2500ms` timeout) | Returns `503` on API `/health/ready` & Web protected routes | RLS/FORCE RLS (`001`–`019`), PITR backups, Auth Site/Redirect URLs | PITR restore; owner provisions staging project |
| **2. Upstash Redis** | `UPSTASH_REDIS_REST_URL` (`https://`), `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true` | `/health/ready` Redis `/ping` (`1500ms` timeout) | Fails closed (`503`) on timeout/error | Distributed Lua `/eval` throttling across API replicas | Rotate token / switch region; owner provisions Upstash DB |
| **3. Cloudflare R2** | `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, bucket names, `STORAGE_REQUIRED=true` | Startup `createStorageAdapter()` validation | Fails closed at startup if `STORAGE_REQUIRED=true` and invalid | SigV4 bound `Content-Type` & `Content-Length` PUTs; private downloads gated on `CLEAN` | Bucket versioning; owner provisions R2 buckets/keys |
| **4. ClamAV Scanner** | `MALWARE_SCANNER_URL` (`https://`), `MALWARE_SCANNER_TOKEN`, `MALWARE_SCANNER_REQUIRED=true` | Scanner HTTP `/health` | Fails closed (`SCAN_ERROR`; never promotes to `CLEAN`) | `INFECTED` -> `QUARANTINED`; `MediaRetryCoordinator` retries `SCAN_ERROR` | Restart scanner container; owner deploys ClamAV worker |
| **5. Resend Email** | `RESEND_API_KEY`, `EMAIL_FROM` (verified staging domain) | Worker `email_outbox_jobs` drain metrics | Exponential backoff -> `DEAD_LETTERED` after `maxAttempts=5` | Redacted error logs (`sanitizeEmailError`); `guardian_consent` tokens never logged | Replay DLQ after domain/key fix; owner verifies DNS SPF/DKIM |
| **6. Sentry** | `SENTRY_DSN` (API/Worker), `NEXT_PUBLIC_SENTRY_DSN` (Web), `SENTRY_ENVIRONMENT=staging` | Test event capture | Non-blocking local redacted logging if unset | PII/token scrubbing enabled | Rotate DSN if leaked; owner creates Sentry project |
| **7. Code Lab Runner** | `CODE_SANDBOX_URL` (`https://`), `CODE_SANDBOX_TOKEN`, `CODE_SANDBOX_REQUIRED=true` | `CodeSandboxService.healthCheck()` | Fails closed (`SANDBOX_UNAVAILABLE`); zero in-process eval | `--network=none`, read-only rootfs, `timeoutMs<=5000`, `128MB` RAM, `16KB` output cap | Restart ephemeral runner; owner provisions Firecracker/gVisor runner |
| **8. API & Worker Compute** | API: `node dist/main.js`; Worker: `node dist/worker.js` (`APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`) | API: `/health/live`, `/health/ready`; Worker: heartbeat logs | Graceful `SIGTERM` drain; stale leases auto-recover (`SKIP LOCKED`) | Non-root `USER node`, strict `CORS_ORIGIN`, `PAYMENT_MODE=sandbox` | Roll back container image tag; owner provisions compute |
| **9. Vercel Web** | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `CSP_MODE=report-only`, `NEXT_PUBLIC_ENABLE_HSTS=true` | `GET /api/health` | `503` on protected routes if Supabase unconfigured | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | Instant deployment promotion rollback in Vercel |
| **10. DNS & TLS** | Staging subdomains (`staging.*`, `staging-api.*`), TLS 1.2+, CAA records | HTTPS curl + cert check | Reject insecure HTTP | HSTS (`max-age=31536000`), strict CORS origin | DNS TTL rollback; owner configures domain |

---

## 3. Database & Migration Procedure (`001`–`019`)
1. Verify `node scripts/db/verify-migrations.mjs` exits `0` (`19` forward, `9` rollbacks `011`–`019`, pinned `search_path`).
2. Confirm `db-schema-drift.yml` passed on real PostgreSQL 16.
3. Apply `packages/db/migrations/001`–`019` sequentially against `$STAGING_DB_URL` (`-v ON_ERROR_STOP=1`).
4. **Note:** API/Worker connect via `@supabase/supabase-js` HTTPS/PostgREST (not direct `DATABASE_URL` pooling). Enable Supabase PITR backups on staging before testing.
5. Keep migration `020` (`course_certificates` persistence & revocation) **`DEFERRED`**.

---

## 4. Founder Master Profile Bootstrap & MFA
1. Owner runs offline DB-owner transaction assigning `role = 'FOUNDER'` (`018`) to the single authorized owner UUID (public signup and admins cannot grant `FOUNDER`).
2. Owner enrolls mandatory TOTP MFA on the Founder account and pins `FOUNDER_USER_ID` in API/Worker secrets.
3. Verify `GET /api/v1/founder/overview` & `GET /api/v1/founder/audit-logs` return `200` for Founder (without requiring a paid subscription) and `403` for ordinary/admin/banned/tombstoned accounts.
4. Emergency recovery: DB-owner intervention + MFA reset + `system_audit_logs` audit trail.

---

## 5. Security, CSP, Recovery & Staging-to-Production Promotion
- **CSP Transition:** Inspect `Content-Security-Policy-Report-Only` console/network reports across all staging flows; only set `CSP_MODE=enforce` once zero unintended blocks remain.
- **Restore Drill:** Take a staging snapshot/PITR timestamp, insert a synthetic marker, restore to pre-marker state, and verify `001`–`019` integrity.
- **Staging-to-Production Promotion Gate:** All 16 staging journeys `PASS`, PG16 CI `PASS`, CSP enforcement validated, staging restore drill `PASS`, Founder + MFA verified, legal/privacy sign-off (`REQUIRES LEGAL REVIEW`), native-speaker sign-off for 9 non-English catalogs (`REQUIRES HUMAN SIGN-OFF`), and `can_receive_payouts=false` / `PAYMENT_MODE=sandbox` preserved until PSP/tax/KYC approvals complete.
