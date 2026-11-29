# LEARNOVA — MASTER BLOCKER REGISTER (CENTRAL STATUS)

**Date:** 2026-11-29  

| ID | Blocker | Category Status | Evidence / Next Action |
| :--- | :--- | :--- | :--- |
| **BLK-00** | GitHub remote push (`origin/main`) | **Blocked** (Offline) | `git ls-remote` offline; run `git push origin main` when online |
| **BLK-01** | `pnpm-lock.yaml` repair, `--frozen-lockfile`, `pnpm audit --prod` | **Blocked** (Offline) | Multi-doc lockfile (lines 1, 158) + offline; run in networked runner |
| **BLK-02** | Supabase staging, PITR & migrations `001`–`013` | **Awaiting adult authorization** | PGlite `103/103` passed; adult provisions & authorizes remote migrations |
| **BLK-03** | Redis distributed rate limiting | **Awaiting adult authorization** | Fail-closed tested locally; adult provisions TLS `REDIS_URL` |
| **BLK-05** | Resend, R2, Sentry, Malware Scan, Sandbox Payments | **Awaiting adult authorization** | Adapters unit-tested; adult provisions accounts & staging secrets |
| **BLK-07** | Independent legal, privacy & safeguarding sign-off | **Awaiting adult authorization** | `STAGE_6_GOVERNANCE_REVIEW_PACKAGE.md` prepared for qualified reviewer |
| **BLK-09** | ESLint `8.57.x` + `eslint-config-next@15.5.28` + `pnpm lint` | **Blocked** (Offline) | `next lint` fails on global ESLint `6.4.0`; install & run in networked runner |
| **BLK-10** | Playwright Chromium install & staging E2E | **Blocked** (Offline) | `0` executed locally (`NO_BROWSER`); run in networked CI against staging |
