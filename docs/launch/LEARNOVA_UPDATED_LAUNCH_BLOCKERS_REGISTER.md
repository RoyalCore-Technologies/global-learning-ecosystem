# LEARNOVA — UPDATED LAUNCH BLOCKERS REGISTER
## Phase J.3 Blocker Closure & Remaining Dependencies

**Document ID:** `LEARNOVA-UPDATED-BLOCKERS-001`  
**Phase:** J.3 — Critical Production Blocker Remediation  
**Date:** November 27, 2026  

---

| ID | Severity | Blocker | Phase J.3 Status | Remaining Dependency |
|---|---|---|---|---|
| **BLK-04** | **P0** | Authenticated User Export (`/api/user/export`) | **RESOLVED LOCALLY** (`17/17` tests pass; real Supabase queries + `503`/`500`/`401` + cross-user isolation) | Live Supabase staging DB verification (Gate C/D) |
| **API-TS** | **P1** | 5 API `.spec.ts` TypeScript errors | **RESOLVED** (`tsc --noEmit` exits `0` for both API & Web) | None |
| **BLK-01** | **CRITICAL** | Dependency Lockfile (`pnpm-lock.yaml`) | **OPEN** (Standardized on `pnpm@9.15.9`) | Online `pnpm install --lockfile-only`, `--frozen-lockfile`, `pnpm audit --prod` |
| **BLK-02** | **CRITICAL** | Gates B–D Cloud Provisioning, Secrets & Remote Migrations | **OPEN (OWNER)** | Owner sign-off on Gate B Approval Packet |
| **BLK-03** | **CRITICAL** | Independent Legal & Safeguarding Review | **OPEN (LEGAL)** | Written counsel sign-off on DPDP Act 2023, COPPA, UK AADC |
| **BLK-05** | **HIGH** | Live Malware Scanner Worker | **DESIGNED / AUTH READY** (`HttpMalwareScannerAdapter` + Bearer auth + `CLEAN` gate) | Deploy ClamAV/R2 worker & set `MALWARE_SCANNER_URL` |
| **BLK-06** | **MEDIUM** | ESLint Package Install & Remaining Admin Static KPIs | **CONFIG READY** (`.eslintrc.json` added; Messages send notice added) | Online `pnpm install` for ESLint; wire Admin Overview KPIs |
| **BLK-07** | **MEDIUM** | Interactive Browser Acceptance (Playwright) | **OPEN** (`NO_LOCAL_BROWSER` in WSL) | Install Playwright online & run 14 journeys on live staging (Gate D) |
