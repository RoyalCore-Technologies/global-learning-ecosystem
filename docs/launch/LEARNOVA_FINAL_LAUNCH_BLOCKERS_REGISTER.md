# LEARNOVA — FINAL LAUNCH BLOCKERS REGISTER
## Phase J.2 Prioritized Distance-to-Launch Register

**Document ID:** `LEARNOVA-LAUNCH-BLOCKERS-001`  
**Phase:** J.2 — Independent Verification & Quality Audit  
**Date:** November 27, 2026  

---

| ID | Severity | Blocker / Finding | Evidence & Affected Files | Remediation & Remaining Dependency |
|---|---|---|---|---|
| **BLK-01** | **CRITICAL** | **Dependency Lockfile (`pnpm-lock.yaml`) — OPEN** | `pnpm@9.15.9` fails with `ERR_PNPM_BROKEN_LOCKFILE` (2-doc `pnpm@12.16.1` stream); `pnpm audit --prod` blocked; offline env (`ETIMEDOUT`). | Run `pnpm install --lockfile-only`, `--frozen-lockfile`, and `pnpm audit --prod` in an online environment under `pnpm@9.15.9`. |
| **BLK-02** | **CRITICAL** | **Gates B–D Cloud Provisioning, Secrets & Remote Migrations** | Zero cloud accounts, billing caps, live keys, or remote `supabase db push` executed. | Owner sign-off on Gate B Approval Packet -> provision `ap-south-1` resources -> Gate C migrations -> Gate D deploy + PITR drill. |
| **BLK-03** | **CRITICAL** | **Independent Legal & Safeguarding Review** | 44/44 technical safety tests pass, but no legal counsel sign-off exists for DPDP Act 2023 (under-18), COPPA (<13), or UK AADC. | Obtain written legal/safeguarding counsel approval before any real minors access staging or pilot. |
| **BLK-04** | **HIGH** | **Non-Demo `/api/user/export` Uses Fixture Data** | `apps/web/app/api/user/export/route.ts` lines 159 & 211 set `userId = 'authenticated-user'` and export `DEMO_*` fixtures for `Bearer` callers. | Query real Supabase user profile, enrollments, mastery, and posts for authenticated non-demo sessions. |
| **BLK-05** | **HIGH** | **Live Malware Scanner Worker Not Deployed** | `apps/api/src/adapters/malware-scanner.ts` defines `HttpMalwareScannerAdapter`, but no live ClamAV/R2 worker is deployed. | Deploy scanner worker and configure `MALWARE_SCANNER_URL` before permitting untrusted user uploads. |
| **BLK-06** | **MEDIUM** | **Interactive `next lint` Unconfigured & Partial Simulated UI** | `pnpm --filter @platform/web lint` prompts interactively (exit 1); `admin/page.tsx` Overview cards (`12,480`) & `messages/page.tsx` send persistence use local state. | Add `.eslintrc.json` / `eslint.config.*` in `apps/web`; wire Admin telemetry and DM send persistence to backend APIs. |
| **BLK-07** | **MEDIUM** | **Live Interactive Browser & Load Verification Pending** | `NO_LOCAL_BROWSER` in WSL; PGlite mocks `auth.users` / `storage.*`. | Run 14-journey browser audit and k6 load test against live staging after Gate D. |
