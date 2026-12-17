# Learnova — Phase 8 Staging Preparation Report

**Repository:** `/home/noush/global-learning-ecosystem`
**Date:** December 17, 2026

---

## 1. Initial and Final Git State
- **Branch:** `main`
- **Local `HEAD`:** `7181fca91779003e3cdfbb0266527c78f1d17181`
- **Remote `origin/main`:** `babc51c654dfa3648f077c53df243b9f8116f5ee` (`9` ahead, `0` behind; zero divergence)
- **Initial Worktree:** `15` modified tracked files + `13` untracked files (`28` total entries)
- **Final Worktree:** `15` modified tracked files + `15` untracked files (`30` total entries — added `2` Phase 8 docs and updated `1` untracked Phase 6.2 sync doc)
- **Preservation:** Zero commits, pushes, resets, cleans, stashes, history rewrites, cloud provisioning, or hosted migrations performed.

---

## 2. Files Created / Modified
1. **Created:** `docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md` — authoritative consolidated staging runbook covering all 10 services, `001`–`019` hosted DB execution, security/account acceptance, command classification, and end-to-end execution sequence.
2. **Created:** `docs/launch/LEARNOVA_PHASE_8_PREPARATION_REPORT.md` — this preparation report.
3. **Modified (pre-existing untracked):** `docs/launch/LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md` — updated Commit Group C (`8` -> `10` Docs files) to include both Phase 8 documents in the explicit `git add` manifest.

---

## 3. Documentation Gaps Found and Resolved
1. **Fragmented Staging Instructions:** Reconciled `LEARNOVA_PHASE_5_OWNER_HANDOFF.md`, `LEARNOVA_PHASE_7_STAGING_EXECUTION.md`, `LEARNOVA_STAGING_EXECUTION_PACKAGE.md`, and `LEARNOVA_DATABASE_AND_MIGRATION_RUNBOOK.md` (which stopped at migration `013`) into `LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md`.
2. **RPO Discrepancy:** Highlighted `LEARNOVA_BACKUP_AND_DISASTER_RECOVERY.md` (`RPO <= 5m` with Supabase Pro PITR) as authoritative over the older `< 15m` note in `LEARNOVA_DATABASE_AND_MIGRATION_RUNBOOK.md`.
3. **Health Probe & Worker Coverage:** Explicitly aligned `scripts/staging-smoke-test.sh` (`/health`) with `/health/live`, `/health/ready`, and `node dist/worker.js` (`APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`).
4. **Local vs. Hosted Evidence Boundary:** Explicitly separated local PGlite / `DRY_RUN=true` / `966`-test baselines from unexecuted real PostgreSQL 16 CI (`db-schema-drift.yml`) and live hosted staging.
5. **Sync Manifest Parity:** Updated `LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md` Commit Group C so all `10` launch docs are accounted for.

---

## 4. Staging Service Inventory (`10` Services)
1. **Supabase / PostgreSQL** (`001`–`019`, Auth, RLS/FORCE RLS, PITR)
2. **Upstash Redis** (distributed throttling, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true`)
3. **Cloudflare R2** (private SigV4 `PUT`/`GET`, `STORAGE_REQUIRED=true`)
4. **ClamAV Scanner** (fail-closed `CLEAN` / `INFECTED` / `SCAN_ERROR` gate)
5. **Resend Email** (durable `email_outbox_jobs` drain, redacted errors)
6. **Sentry Monitoring** (`SENTRY_ENVIRONMENT=staging`, PII-scrubbed)
7. **Isolated Code Lab Runner** (rootless `--network=none`, fail-closed `SANDBOX_UNAVAILABLE`)
8. **API & Worker Compute** (`node dist/main.js` + `node dist/worker.js`)
9. **Vercel Web Deployment** (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `CSP_MODE=report-only`)
10. **DNS & TLS** (`staging.*` / `staging-api.*`, TLS 1.2+/1.3, HSTS)

---

## 5. Exact Owner-Only Actions
1. Review and approve GH013 synthetic test-fixture exception (`982c669` -> `apps/api/src/config/env-validation.spec.ts:152`) on GitHub.
2. Execute Commits A (`13` API), B (`7` Web), and C (`10` Docs) per `docs/launch/LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md` and run `git push origin main`.
3. Verify GitHub Actions (`db-schema-drift.yml`, `api-container.yml`, `staging.yml`) pass on the pushed commit SHA.
4. Approve staging billing/tiers and provision the 10 staging services with isolated staging credentials.
5. Execute `001`–`019` migrations on staging Supabase, perform offline `018` Founder bootstrap + TOTP MFA enrollment, deploy API/Worker/Web, and run the 20-item matrix + PITR restore drill.

---

## 6. Validation Results
- **Local Verification Checks (Run in Phase 8):**
  - `node scripts/db/verify-migrations.mjs` — `PASS` (`19` forward migrations, `9` paired rollbacks `011`–`019`, pinned `search_path`).
  - `DRY_RUN=true ./scripts/staging-smoke-test.sh` — `PASS` (`6/6` simulated dry-run probes).
  - Repository path, script, env-var, and workflow YAML validation — `PASS` (`3/3` workflows valid, `git diff --check` exit `0`, worktree secret scan `NONE_FOUND`).
- **Previously Recorded Local Code Baseline (`7181fca`):** `124` test files, `966` tests passed (`0` failed, `0` skipped) — not re-executed in Phase 8 (no code changes made).
- **Live Staging & Remote CI:** `NOT RUN` (awaiting owner Git push and staging provisioning).

---

## 7. Remaining Blockers
1. **GH013 Owner Unblock & `git push origin main`** (`BLOCKED` — owner action).
2. **Real PostgreSQL 16 CI (`db-schema-drift.yml`) & Container CI (`api-container.yml`)** (`NOT RUN` — depends on push).
3. **Staging Cloud Provisioning & Billing Approval** (`BLOCKED` — owner action).
4. **Founder Bootstrap + TOTP MFA** (`BLOCKED` — owner-only post-migration action).
5. **Post-Staging Production Gates:** Legal/privacy review (`REQUIRES LEGAL REVIEW`) and native-speaker sign-off for 9 non-English catalogs (`REQUIRES HUMAN SIGN-OFF`).

---

## 8. Single Next Execution Sequence After Remote CI Passes
1. Enable Supabase PITR / pre-migration snapshot on `learnova-staging` -> apply `packages/db/migrations/001`–`019` sequentially (`psql -v ON_ERROR_STOP=1`) -> run post-migration RLS/`SECURITY DEFINER` checks.
2. Register owner account -> enroll TOTP MFA -> run offline `018` Founder `UPDATE` -> pin `FOUNDER_USER_ID` in staging API/Worker secrets.
3. Deploy API (`dist/main.js`), Worker (`dist/worker.js`), and Web (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `CSP_MODE=report-only`, `PAYMENT_MODE=sandbox`) -> verify `/health/live`, `/health/ready`, and Web `/api/health`.
4. Execute all `20` items in `docs/launch/LEARNOVA_PHASE_7_STAGING_ACCEPTANCE_MATRIX.md` -> validate CSP Report-Only and switch to `CSP_MODE=enforce` -> run Supabase PITR restore drill -> record Staging Go/No-Go decision.
