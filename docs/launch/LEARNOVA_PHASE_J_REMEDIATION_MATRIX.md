# LEARNOVA — PHASE J REMEDIATION MATRIX
## Prioritized Remaining Defects, Evidence & Acceptance Criteria

**Document ID:** `LEARNOVA-PHASE-J-REMEDIATION-001`  
**Phase:** J — Complete Product-Wide Engineering Audit  
**Date:** November 27, 2026  

---

| Priority | Defect / Gap | Observed Evidence | Acceptance Criteria |
|---|---|---|---|
| **P0 (Critical)** | **Broken Dependency Lockfile (`pnpm-lock.yaml`) — OPEN** | `pnpm@9.15.9` fails with `ERR_PNPM_BROKEN_LOCKFILE` (2-document `pnpm@12.16.1` stream); `corepack` lacks `12.16.1` locally; offline env prevents regeneration. **Recommended Version:** Standardize CI (`.github/workflows/staging.yml`), `package.json`, and Docker on **pnpm 9.15.9** (or explicitly install **pnpm 12.16.1** in CI) — *do not claim frozen-lockfile reproducibility until resolved*. | `pnpm install --frozen-lockfile` and `pnpm audit --prod` exit `0` with zero critical/high unresolved CVEs. |
| **P0 (Critical)** | **Cloud Provisioning, Secrets & Remote Migrations (Gates B–D)** | Zero cloud accounts, billing caps, live credentials, or remote `supabase db push` executed. | Gate B Approval Packet signed; `scripts/staging-smoke-test.sh` passes 6/6 against live staging; PITR restore drill verified. |
| **P0 (Critical)** | **Independent Legal & Safeguarding Review** | 44/44 technical minor-safety tests pass, but no formal DPDP Act 2023 / COPPA / UK AADC legal sign-off exists. | Written sign-off from qualified legal/safeguarding counsel before any real minors access staging or pilot. |
| **P1 (High)** | **Simulated Frontend Pages (`/messages`, `/admin`, `/settings`)** | `messages/page.tsx`, `admin/page.tsx`, and `settings/page.tsx` use local-only state instead of `apiClient` -> `/api/v1/channels`, `/api/v1/moderation/reports`, and `/api/v1/profiles/me`. | Wire all 3 pages to backend APIs (with demo-mode fallback) and verify loading/error/empty/unauthorized states. |
| **P1 (High)** | **Staging Env Parity (`PAYMENT_MODE=sandbox`, `CORS_ORIGIN`, `UPSTASH_REDIS_REST_*`)** | `.env.staging.template` sets `NODE_ENV=production` with `sk_test_*` without `PAYMENT_MODE=sandbox`, which `validatePaymentEnvironment()` rejects. | Update staging env configuration and verify `apps/api` startup validation passes with sandbox keys. |
| **P2 (Medium)** | **Live Malware Scanning Worker Hook** | `storage.adapter.ts` defines `MalwareScanStatus` (`PENDING_SCAN` -> `CLEAN`), but no live ClamAV/R2 scanner worker is deployed. | Asynchronous scanner marks safe files `CLEAN` and quarantines `INFECTED` files before download URLs are issued. |
| **P2 (Medium)** | **Migrations `001`–`010` Rollback Scripts & Live Browser Audit** | Only `011`–`013` have `*_rollback.sql`; live interactive browser walkthrough on staging awaits Gate D. | PITR backup restore tested for `001`–`010`; 14 user journeys pass interactively on live staging. |
