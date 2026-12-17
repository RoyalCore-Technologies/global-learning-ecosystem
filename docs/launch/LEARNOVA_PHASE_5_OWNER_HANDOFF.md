# Learnova — Phase 5 Consolidated Owner Handoff & Pre-Launch Architecture

**Repository:** `/home/noush/global-learning-ecosystem` (`main`)
**Current Posture:** Local engineering & QA complete (`PASS` locally); external cloud provisioning, GH013 test-fixture unblock, real PostgreSQL 16 CI, Founder bootstrap + MFA, legal sign-off, and native-speaker i18n review remain owner-gated.

---

## 1. GH013 Exception Review & Git Synchronization
1. **Inspect GH013 Finding:** `apps/api/src/config/env-validation.spec.ts:152` in historical commit `982c669c919ee4e92ed11be124ceed24bdd81326` (synthetic Stripe test-key fixture).
2. **Owner Action:** Review at `https://github.com/RoyalCore-Technologies/global-learning-ecosystem/security/secret-scanning/unblock-secret/3NZ8LxoVHMzvF6BOFGfrc1ah6dV` and mark as **"It's used in tests"** if confirmed as a synthetic test fixture. Never force-push or disable Secret Scanning.
3. **Commit & Push Sequence:** Stage and commit the reviewed Phase 3–5 API and Web changes, then run `git push origin main`.

---

## 2. Real PostgreSQL 16 CI Acceptance
After pushing `main`, inspect GitHub Actions:
- **`.github/workflows/db-schema-drift.yml`:** Confirm `postgres:16-alpine` applies migrations `001`–`019` and passes `postgres-concurrency-gate.mjs` Tests 1–5 (`PASS` required before any hosted migration).
- **`.github/workflows/api-container.yml`:** Confirm Docker build, `/health` HTTP `200`, and `SIGTERM` graceful shutdown.
- **`.github/workflows/staging.yml`:** Confirm `staging` build (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`), `pnpm test`, and optional Playwright E2E.

---

## 3. Future Certificate Architecture (Deferred Migration `020` Blueprint)
Current implementation (`EnrollmentsService.getOrIssueCertificate` & `verifyCertificate`) uses HMAC-SHA256 verification codes (`LNVA-<COURSE8>-<HMAC12>`) derived from authoritative `course_enrollments` (`progress_percentage >= 100`) without altering `001`–`019`.

When database-backed revocation and verification audit history are required, add **`020_certificates_and_audit.sql`** with:
- `course_certificates`: `id uuid PK`, `enrollment_id uuid UNIQUE REFERENCES course_enrollments(id)`, `user_id uuid`, `course_id uuid`, `verification_code text UNIQUE`, `status text CHECK (status IN ('ACTIVE','REVOKED'))`, `revoked_at timestamptz`, `revoked_reason text`, `issued_at timestamptz`.
- `certificate_verification_logs`: `id uuid PK`, `certificate_id uuid REFERENCES course_certificates(id)`, `verified_at timestamptz`, `outcome text` (no PII logged).
- **RLS:** Learners may `SELECT` their own certificates; `INSERT`/`UPDATE` restricted to `service_role` only.

---

## 4. Code Lab External Sandbox Specification
`CodeSandboxService` (`apps/api/src/courses/code-sandbox.service.ts`) enforces strict isolation and **never** executes user code inside NestJS:
- **Activation & Fail-Closed:** `CODE_SANDBOX_URL` (`https://` required) + `CODE_SANDBOX_TOKEN` (Bearer auth) + `CODE_SANDBOX_REQUIRED=true` in production; `healthCheck()` reports `{ configured, provider }`.
- **Execution Limits:** `timeoutMs <= 5000`, `maxMemoryMb = 128`, `maxOutputBytes = 16384`, `code` DTO max `16384` chars.
- **Runner Isolation Requirements:** Run external sandbox in rootless Firecracker/gVisor/ephemeral container with `--network=none`, read-only rootfs, no host mounts, no database/Supabase/R2 secrets in runner env, and per-user rate throttling (`ThrottlerGuard`).

---

## 5. Staging vs. Production Isolation & Deployment Runbook
| Control | Staging | Production |
| :--- | :--- | :--- |
| **Supabase Project** | Dedicated staging project | Dedicated Pro+ project (PITR enabled) |
| **Payment Mode** | `PAYMENT_MODE=sandbox`, `can_receive_payouts=false` | `PAYMENT_MODE=sandbox` (until PSP/tax/KYC approved; `can_receive_payouts=false`) |
| **Demo Mode** | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` |
| **CSP** | `CSP_MODE=report-only` (validate reports) | `CSP_MODE=enforce` (only after staging report validation) |
| **HSTS / TLS** | `NEXT_PUBLIC_ENABLE_HSTS=true` (HTTPS) | `NEXT_PUBLIC_ENABLE_HSTS=true` + DNS CAA/HTTPS |
| **Redis / R2 / ClamAV / Sandbox** | Staging instances + fail-closed flags | Dedicated Prod instances (`REDIS_REQUIRED=true`, `STORAGE_REQUIRED=true`, `MALWARE_SCANNER_REQUIRED=true`, `CODE_SANDBOX_REQUIRED=true`) |
| **Worker** | `node dist/worker.js` (`APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`) | Dedicated replicated worker (`node dist/worker.js`) |

---

## 6. Hosted Migrations, Founder Bootstrap, Backup/Restore, Rollback & Incident Response
- **Hosted Migrations:** Apply `001`–`019` sequentially with `psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -f ...` only after PG16 CI passes.
- **Founder Bootstrap & MFA:** Owner executes offline DB-owner transaction assigning single `FOUNDER` UUID (`018`), enrolls TOTP MFA, and pins `FOUNDER_USER_ID` in server secrets.
- **Backup & Restore:** Verify Supabase Pro PITR (`RPO <= 5m`, `RTO <= 60m`) via a staging restore drill before production cutover.
- **Rollback:** Revert Vercel deployment + container image tag; pause worker if queue regression occurs; never run destructive SQL rollbacks blindly on live data (prefer PITR).
- **Security Incident Response:** Revoke Supabase sessions (`auth.admin.signOut`), ban compromised profile (`is_banned=true`), rotate affected keys (`SUPABASE_SERVICE_ROLE_KEY`, R2, `CODE_SANDBOX_TOKEN`), inspect `system_audit_logs`, and escalate child-safety incidents to `CHILD_SAFETY_OFFICER_EMAILS`.
