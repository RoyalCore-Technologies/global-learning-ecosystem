# LEARNOVA — CONSOLIDATED LAUNCH BLOCKER REGISTER (PHASE K.3)

**Date:** 2026-11-28  

| ID | Blocker | Status | Prerequisite / Owner Action | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **BLK-01** | `pnpm-lock.yaml` & `--frozen-lockfile` | **Open (Offline)** | Networked CI/host with `pnpm@9.15.9` | Clean `pnpm install --lockfile-only`, `--frozen-lockfile`, and `pnpm audit --prod` |
| **BLK-02** | Live Supabase DB, Migrations & RLS | **Open (External)** | Adult-authorized Supabase project + remote migrations `001`–`013` | All migrations applied; live RLS verified |
| **BLK-03** | Redis Production Rate-Limiting | **Open (External)** | Staging `REDIS_URL` | Fail-closed throttling verified under load |
| **BLK-04** | Authenticated User Export | **Closed Locally** | Live staging Supabase session | Export returns real user data; `401` unauthenticated |
| **BLK-05** | External Adapters (Resend, R2, Sentry, Stripe, Malware Scan) | **Open (External)** | Staging provider accounts & secrets | Live dispatch, upload scan, webhook signature verified |
| **BLK-06** | Child Safety & Guardian Consent E2E | **Closed Locally** | Live Supabase + Resend staging | Minor DM blocked until guardian consent & approved contact |
| **BLK-07** | Legal, Privacy & Safeguarding Sign-Off | **Open (Governance)** | Human legal/compliance owner | Written sign-off on COPPA/GDPR/safeguarding controls |
| **BLK-08** | Messaging Persistence & Admin Telemetry | **Closed Locally** | Live staging Supabase verification | Live `GET/POST /api/v1/messages/conversations*` & `GET /api/v1/reports/telemetry` verified |
| **BLK-09** | Workspace ESLint Toolchain | **Open (Offline)** | Networked `pnpm install` | `pnpm lint` exits 0 across workspace |
| **BLK-10** | Headless Browser / Playwright E2E | **Open (Offline)** | CI/staging runner + `playwright install chromium` | 14-journey browser acceptance suite passes on staging |
