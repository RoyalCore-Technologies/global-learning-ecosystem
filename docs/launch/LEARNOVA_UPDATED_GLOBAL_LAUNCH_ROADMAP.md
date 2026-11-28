# LEARNOVA — UPDATED GLOBAL LAUNCH ROADMAP (PHASE L.0)

**Date:** 2026-11-28  

1. **Completed Locally (Phases H.2 – L.0):** Core API/Web integration (`BLK-04`, `BLK-06`, `BLK-08`), PGlite SQL/RLS/RPC verification (`001`–`013`, including `013` RPC grant hardening), TypeScript checks, production builds, and staging blueprints.
2. **Next — Phase L.1 (Networked CI Closure):** Repair `pnpm-lock.yaml`, run `pnpm install --frozen-lockfile`, `pnpm audit --prod`, `pnpm lint`, and full test/build gates in online CI.
3. **Next — Phase L.2 (Adult-Authorized Staging Activation):** Provision staging Supabase/Redis/Resend/R2/Sentry/Malware/Payment credentials, apply migrations `001`–`013`, and verify all external acceptance criteria.
4. **Next — Phase L.3 (Playwright Staging E2E):** Install Chromium in CI/staging runner and pass the full browser acceptance matrix.
5. **Final Gate — Phase M (Legal & Safeguarding Sign-Off + Production Cutover):** Complete `BLK-07` independent legal/privacy/safeguarding review before any public launch.
