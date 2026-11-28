# LEARNOVA — MASTER LAUNCH BLOCKERS REGISTER
## Phase J.4 Final Local Closure & External Dependencies

**Document ID:** `LEARNOVA-MASTER-BLOCKERS-001`  
**Phase:** J.4 — Final Local Engineering Closure  
**Date:** November 27, 2026  

---

| ID | Severity | Blocker | Status | Evidence & Remaining Dependency |
|---|---|---|---|---|
| **BLK-04** | **P0** | Authenticated User Export + Prod Rate-Limit Bypass | **RESOLVED LOCALLY** | `route.ts` uses verified Supabase `getUser()`, scopes DB queries by `user.id`, blocks `x-bypass-export-ratelimit` outside `NODE_ENV=test` (`18/18` mocked tests pass). Live Supabase/Upstash verification pending Gate B–D. |
| **API-TS** | **P1** | 5 API `.spec.ts` TypeScript errors | **RESOLVED** | `pnpm --filter @platform/api exec tsc --noEmit` & `@platform/web` exit `0`. |
| **BLK-01** | **CRITICAL** | Dependency Lockfile (`pnpm-lock.yaml`) & `pnpm audit --prod` | **OPEN (OFFLINE)** | `pnpm@9.15.9` aligned across manifests/CI; online `pnpm install --lockfile-only`, `--frozen-lockfile`, and `pnpm audit --prod` required. |
| **BLK-02** | **CRITICAL** | Gates B–D Cloud Provisioning, Secrets & Remote SQL | **OPEN (OWNER)** | Owner sign-off on Gate B Approval Packet -> `ap-south-1` setup -> `supabase db push` -> PITR restore drill -> deploy. |
| **BLK-03** | **CRITICAL** | Independent Legal & Safeguarding Review | **OPEN (LEGAL)** | Written counsel approval on India DPDP Act 2023 (<18), COPPA (<13), and UK AADC before real minors participate. |
| **BLK-05** | **HIGH** | Live Malware Scanner Worker | **DESIGNED (LOCAL MOCK)** | `HttpMalwareScannerAdapter` + `CLEAN`-only gate ready; deploy ClamAV/R2 worker & set `MALWARE_SCANNER_URL`. |
| **BLK-06** | **MEDIUM** | ESLint >= 7 Install & Live Admin Telemetry / DM Send | **CONFIG READY** | `.eslintrc.json` added; system `/usr/bin/eslint` is `6.4.0`. Online `pnpm install` needed for ESLint >= 7; Admin KPIs gated in non-demo. |
| **BLK-07** | **MEDIUM** | Interactive Browser Acceptance (Playwright) | **OPEN (NO BROWSER)** | `NO_LOCAL_BROWSER` in WSL; 14-journey automated contract suite passes (`user-journeys.spec.ts`), interactive Playwright pending online install + Gate D. |
