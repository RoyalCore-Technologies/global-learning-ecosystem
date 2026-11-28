# LEARNOVA — MASTER BLOCKER REGISTER

**Date:** 2026-11-28  

| ID | Blocker | Stage | Status | Owner / Prerequisite |
| :--- | :--- | :---: | :--- | :--- |
| **BLK-00** | Git Remote Push (`origin/main`) | 0 | `BLOCKED_EXTERNAL` | Networked host with GitHub push access (`git push origin main`) |
| **BLK-01** | `pnpm-lock.yaml` Multi-Doc Repair, `--frozen-lockfile` & `pnpm audit --prod` | 2 | `BLOCKED_EXTERNAL` | Networked CI runner with `registry.npmjs.org` access |
| **BLK-02** | Live Supabase Staging Project, PITR & Migrations `001`–`013` | 3 | `BLOCKED_EXTERNAL` | Authorized Adult Cloud Account Holder |
| **BLK-03** | Live Redis / Upstash Fail-Closed Rate Limiting | 3 | `BLOCKED_EXTERNAL` | Authorized Adult Cloud Account Holder |
| **BLK-04** | Authenticated User Export | 1 | `COMPLETE` (Local) | Staging E2E verification in Stage 4 |
| **BLK-05** | External Adapters (Resend, R2, Sentry, Malware Scan, Sandbox Payments) | 3 | `BLOCKED_EXTERNAL` | Authorized Adult Cloud Account Holder |
| **BLK-06** | Child Safety & Guardian Consent E2E | 1 | `COMPLETE` (Local) | Live Supabase + Resend in Stage 4 + `BLK-07` |
| **BLK-07** | Independent Legal, Privacy & Child Safeguarding Sign-Off | 6 | `BLOCKED_EXTERNAL` | Qualified Legal & Safeguarding Reviewer |
| **BLK-08** | Messaging Persistence & Admin Telemetry | 1 | `COMPLETE` (Local) | Live Supabase verification in Stage 4 |
| **BLK-09** | Compatible ESLint (`8.57.x` + `eslint-config-next@15.5.28`) & `pnpm lint` | 2 | `BLOCKED_EXTERNAL` | Networked CI runner |
| **BLK-10** | Playwright Chromium Install & Staging Browser Execution | 2 / 5 | `BLOCKED_EXTERNAL` | Networked CI runner + live Stage 3/4 staging URL |
