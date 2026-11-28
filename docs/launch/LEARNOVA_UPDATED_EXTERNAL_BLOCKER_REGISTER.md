# LEARNOVA — UPDATED EXTERNAL BLOCKER REGISTER (PHASE M.0)

**Date:** 2026-11-28  

| Blocker ID | Area | Status | Notes / Next Action |
| :--- | :--- | :--- | :--- |
| **BLK-01** | `pnpm-lock.yaml` & `--frozen-lockfile` & `pnpm audit --prod` | **Open (Offline)** | `registry.npmjs.org` unreachable; run lockfile repair + frozen install + audit in networked CI. |
| **BLK-02** | Live Supabase DB, Migrations `001`–`013` & RLS | **Open (External)** | Adult-authorized Supabase staging project required. |
| **BLK-03** | Redis Production Rate-Limiting | **Open (External)** | Adult-authorized staging `REDIS_URL` required. |
| **BLK-04** | Authenticated User Export | **Closed Locally** | Staging E2E pending (`BLK-02`). |
| **BLK-05** | External Adapters (Resend, R2, Sentry, Malware, Payments) | **Open (External)** | Adult-authorized staging provider credentials required. |
| **BLK-06** | Child Safety & Guardian Consent E2E | **Closed Locally** | Staging E2E pending (`BLK-02`, `BLK-05`). |
| **BLK-07** | Legal, Privacy & Safeguarding Sign-Off | **Open (Governance)** | Human legal/compliance review required prior to launch. |
| **BLK-08** | Messaging Persistence & Admin Telemetry | **Closed Locally** | Staging E2E pending (`BLK-02`). |
| **BLK-09** | Workspace ESLint Toolchain | **Open (Offline)** | Declare/install `eslint@^9` + `eslint-config-next@15.5.28` when online and run `pnpm lint`. |
| **BLK-10** | Playwright Chromium Browser E2E | **Open (Offline — Blueprint Ready)** | `playwright.config.ts` and `e2e/staging-acceptance.spec.ts` created; install `@playwright/test` + Chromium and run against staging URL. |
