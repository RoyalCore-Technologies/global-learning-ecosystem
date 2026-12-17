# Learnova — Remote CI Acceptance & Staging Readiness

**Repository:** `/home/noush/global-learning-ecosystem`
**Branch / HEAD:** `main` @ `7181fca91779003e3cdfbb0266527c78f1d17181` (`9` commits ahead of `origin/main`, `0` behind)
**Local Baseline:** `124` test files, `966` tests passed (`0` failed, `0` skipped) — **`PASS` Locally** (includes `code-sandbox.service.spec.ts` `2`, `certificates.spec.ts` `2`, `creator-verification-rollback.spec.ts` `1`).

---

## 1. Current Git State (`PASS` Preserved)
- `15` modified tracked files, `6` untracked files, `0` deleted files (zero unauthorized commits, pushes, resets, cleanups, stashes, or history rewrites).

---

## 2. CI Workflow-by-Workflow Review

| Workflow | Local Validation | Remote Status | Key Checks & Observations |
| :--- | :---: | :---: | :--- |
| `.github/workflows/db-schema-drift.yml` | **`PASS`** | **`NOT RUN`** / **`BLOCKED`** | `permissions: contents: read`, `postgres:16-alpine` + `pg_isready`, runs `verify-migrations.mjs`, `postgres-concurrency-gate.mjs` (`001`–`019` + Tests 1–5), and `@platform/db` Vitest. |
| `.github/workflows/api-container.yml` | **`PASS`** | **`NOT RUN`** / **`BLOCKED`** | Builds `apps/api/Dockerfile`, runs container with test Supabase env, verifies Docker `HEALTHCHECK` + `GET /health` HTTP `200`, tests `SIGTERM` (`docker stop -t 10`, prints warning/logs on non-zero exit). |
| `.github/workflows/staging.yml` | **`PASS`** | **`NOT RUN`** / **`BLOCKED`** | `permissions: contents: read`, `pnpm audit --prod --audit-level=high`, `pnpm test`, `tsc --noEmit` (API/Web/DB), `web lint`, `api` + `web` build (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`), `environment: staging` approval gate, optional `playwright-staging-e2e` with Noto fonts and 14-day artifact retention. |

---

## 3. PostgreSQL 16 & Migration Acceptance Criteria
- **Local Static & PGlite (`PASS` Locally):** `verify-migrations.mjs` verified `19` forward migrations (`001`–`019`), `9` rollbacks (`011`–`019`), and pinned `search_path` on all `SECURITY DEFINER` functions; PGlite `@platform/db` passed `17` files / `124` tests.
- **Required Real PostgreSQL 16 CI Criteria (`NOT RUN` — PGlite does not substitute):**
  1. Sequential clean apply of `001`–`019` on `postgres:16-alpine` (`db-schema-drift.yml`) with exit `0`.
  2. Multi-session `READ COMMITTED` `postgres-concurrency-gate.mjs` Tests 1–5 passing:
     - Competing payout reservations (`016`)
     - Concurrent webhook claims (`015`, `SKIP LOCKED`)
     - Concurrent payout cancellation (`PAYOUT_RELEASE` single-reversal guarantee)
     - Guardian consent redemption vs. revocation race (`017`)
     - Authenticated non-NULL `auth.uid()` RLS enforcement
     - `019` `claim_email_outbox_jobs` & `claim_media_retry_jobs` disjoint `SKIP LOCKED` claims
- **Migration `020`:** Intentionally **`DEFERRED`** until PG16 CI passes and certificate persistence/revocation is scheduled.

---

## 4. Consolidated 14-Step Staging Execution Sequence
Reconciled across `LEARNOVA_PHASE_5_OWNER_HANDOFF.md` and `LEARNOVA_STAGING_EXECUTION_PACKAGE.md` (zero contradictions):
1. **Supabase Staging:** Provision isolated staging project (never production); configure Auth Site/Redirect URLs.
2. **Upstash Redis:** Provision staging HTTPS REST URL/token; set `REDIS_REQUIRED=true` & `RATE_LIMIT_FAIL_CLOSED=true`.
3. **Cloudflare R2 & ClamAV:** Provision staging buckets (`STORAGE_REQUIRED=true`) and HTTPS ClamAV scanner (`MALWARE_SCANNER_REQUIRED=true`).
4. **Resend:** Configure verified staging sender domain (`RESEND_API_KEY`, `EMAIL_FROM`).
5. **Sentry:** Configure staging `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`.
6. **API & Worker Compute:** Deploy `apps/api/Dockerfile` (`node dist/main.js`) and dedicated Worker (`node dist/worker.js` with `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`); verify `/health/live` & `/health/ready`.
7. **Vercel Web Hosting:** Deploy `@platform/web` with `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` and `CSP_MODE=report-only`.
8. **DNS & TLS:** Configure staging domains, HTTPS certificates, and strict `CORS_ORIGIN`.
9. **Migrations (`001`–`019`):** Only after `db-schema-drift.yml` passes, apply `001`–`019` sequentially with `psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f ...`.
10. **Founder & TOTP MFA:** Execute offline DB-owner bootstrap for single `FOUNDER` UUID (`018`), enroll TOTP MFA, and pin `FOUNDER_USER_ID`.
11. **Smoke Tests & Playwright E2E:** Run `./scripts/staging-smoke-test.sh <STAGING_WEB_URL> <STAGING_API_URL>` and Playwright (`PLAYWRIGHT_BASE_URL`).
12. **CSP Enforcement:** Review `Content-Security-Policy-Report-Only` reports; flip `CSP_MODE=enforce` and `NEXT_PUBLIC_ENABLE_HSTS=true` once zero unintended blocks remain.
13. **Backup & Restore Drill:** Verify staging PITR snapshot & restore recovery.
14. **Rollback:** Revert Vercel deployment / container image tags, pause worker on queue issues, or restore via PITR.

---

## 5. Production Safety Confirmation (`PASS` Locally)
- `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` enforced in production builds.
- `PAYMENT_MODE=sandbox` and `can_receive_payouts=false` enforced.
- Code Lab fails closed (`UnavailableCodeSandboxAdapter`, `CODE_SANDBOX_REQUIRED=true`).
- No Founder bootstrap, no secrets in worktree, and no production deployment executed.

---

## 6. Confirmed Defects, Required Owner Approvals & Remaining Blockers
- **Confirmed Workflow/Code Defects in This Task:** None (`0` defects found).
- **Required Owner Approvals & Blockers (`BLOCKED`):**
  1. Review Phase 3–5 worktree (`15` modified + `6` untracked files), approve GH013 test-fixture exception (`982c669` → `env-validation.spec.ts:152` at `https://github.com/RoyalCore-Technologies/global-learning-ecosystem/security/secret-scanning/unblock-secret/3NZ8LxoVHMzvF6BOFGfrc1ah6dV`), commit, and run `git push origin main`.
  2. Verify `db-schema-drift.yml` (PG16) and `api-container.yml` pass on GitHub Actions.
  3. Execute the 14-step staging provisioning & verification sequence, followed by legal and native-speaker i18n sign-off before any production cutover.

---

## 7. Exact Next Authorized Action
Owner reviews the Phase 3–5 worktree, approves the GH013 test-fixture exception on GitHub, commits the reviewed API/Web/Docs groups, and executes `git push origin main` to trigger `.github/workflows/db-schema-drift.yml` and `.github/workflows/api-container.yml`.
