# LEARNOVA — STAGING ACTIVATION DECISION REPORT (PHASE M.1)

**Date:** 2026-11-28  
**Decision:** **GO FOR NETWORKED CI & CONTROLLED STAGING ACTIVATION (UPON ADULT ACCOUNT-HOLDER AUTHORIZATION)** — **HOLD GLOBAL PRODUCTION LAUNCH**

---

## 1. Local Readiness Summary
- **All Local Code, Security, SQL/PGlite & Build Gates Pass:** `91` test files, `803` tests passed (`@platform/types` 5/37, `@platform/db` 11/103 PGlite, `@platform/api` 29/387 mocked, `@platform/web` 46/276 mocked), `tsc --noEmit` (API/Web/DB), and production builds (`@platform/api`, `@platform/web`).
- **Playwright & CI Ready:** `playwright.config.ts`, `e2e/staging-acceptance.spec.ts`, and `.github/workflows/staging.yml` repaired and hardened.

## 2. Remaining External Prerequisites (Must Be Cleared Before Public/Minor Access)
1. **Offline Toolchain (`BLK-01`, `BLK-09`, `BLK-10`):** Run `pnpm install --lockfile-only`, `--frozen-lockfile`, `pnpm audit --prod`, `pnpm lint`, and Playwright Chromium E2E in a networked CI runner.
2. **Adult-Authorized Staging Cloud (`BLK-02`, `BLK-03`, `BLK-05`):** Provision Supabase, Redis, Resend, R2, Sentry, Malware Scanner, and Sandbox Payment webhooks; apply migrations `001`–`013`.
3. **Legal & Safeguarding Sign-Off (`BLK-07`):** Mandatory human legal/compliance approval before any real minors or public users are onboarded.
