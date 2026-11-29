# LEARNOVA — UPDATED BLOCKER REGISTER (STAGE 2 + 3 COORDINATION)

**Date:** 2026-11-29  

| ID | Blocker | Status | Evidence | Exact Next Action | Owner / Auth | Dependencies | Completion Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BLK-00** | GitHub remote push (`origin/main`) | `BLOCKED_EXTERNAL` | `git ls-remote` offline; `3` ahead | `git push origin main` | Maintainer (networked) | Network + GitHub auth | `origin/main` matches `main` |
| **BLK-01** | Lockfile repair, `--frozen-lockfile`, `pnpm audit --prod` | `BLOCKED_EXTERNAL` | `pnpm-lock.yaml` has 2 YAML docs (lines 1, 158); `registry.npmjs.org` offline | Run Steps 3–5 of `STAGE_2_COMMAND_SEQUENCE.md` | Engineering (networked CI) | Network | `--frozen-lockfile` x2 + clean `audit --prod` |
| **BLK-02** | Supabase staging & migrations `001`–`013` | `BLOCKED_EXTERNAL` | Local PGlite `103/103` passed; no remote DB | Provision Supabase + PITR + apply `001`–`013` | **Adult Account Holder** | Adult approval | Live Auth, RLS & RPCs verified |
| **BLK-03** | Redis distributed rate limiting | `BLOCKED_EXTERNAL` | Fail-closed tested locally | Provision TLS Redis + `REDIS_URL` | **Adult Account Holder** | Adult approval | `429` burst & fail-closed verified |
| **BLK-05** | Resend, R2, Sentry, Malware Scan, Sandbox Payments | `BLOCKED_EXTERNAL` | Local adapters tested with mocks | Provision accounts & staging secrets | **Adult Account Holder** | Adult approval | Live email, AV-gated R2, Sentry, sandbox webhooks pass |
| **BLK-07** | Legal, privacy & safeguarding sign-off | `BLOCKED_EXTERNAL` | Technical controls implemented locally | Independent legal/safeguarding review | **Qualified Legal/Safeguarding Reviewer** | Stage 5 | Written approval before minor/public access |
| **BLK-09** | ESLint `8.57.x` + `eslint-config-next@15.5.28` + `pnpm lint` | `BLOCKED_EXTERNAL` | `next lint` fails on global ESLint `6.4.0` | Run Steps 6–7 of `STAGE_2_COMMAND_SEQUENCE.md` | Engineering (networked CI) | `BLK-01` | `pnpm lint` exits `0` |
| **BLK-10** | Playwright Chromium browser acceptance | `BLOCKED_EXTERNAL` | `0` executed locally (`NO_BROWSER`) | Run Steps 8–9 of `STAGE_2_COMMAND_SEQUENCE.md` | Engineering (networked CI) | `BLK-01` + Stage 3/4 | Desktop & mobile staging E2E pass |
