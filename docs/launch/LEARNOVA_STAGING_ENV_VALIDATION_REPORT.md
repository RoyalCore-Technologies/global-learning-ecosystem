# LEARNOVA — STAGING ENVIRONMENT VALIDATION REPORT
## Phase J.1 Environment Parity & Startup Validation

**Document ID:** `LEARNOVA-STAGING-ENV-001`  
**Phase:** J.1 — Critical Remediation & Integration Completion  
**Date:** November 27, 2026  

---

## 1. `.env.staging.template` Parity Fixes (Workstream C)
- Added `CORS_ORIGIN=https://staging.learnova.internal` (consumed by `apps/api/src/main.ts`).
- Added `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `RATE_LIMIT_FAIL_CLOSED=true` (consumed by `apps/web/app/api/user/export/rate-limiter.ts`).
- Added `PAYMENT_MODE=sandbox` and `ACTIVE_PAYMENT_PROVIDERS=STRIPE` alongside `sk_test_*` / `whsec_*` dummy staging keys.

## 2. API Startup Validation Hardening (`apps/api/src/config/env-validation.ts`)
- Updated `validatePaymentEnvironment()` so `NODE_ENV=production` + `PAYMENT_MODE=sandbox` permits Stripe/Razorpay test keys (`sk_test_*`, `rzp_test_*`) for isolated staging, while **continuing to prohibit `PAYMENT_MODE=mock`** in `NODE_ENV=production` and **continuing to prohibit test keys when `PAYMENT_MODE=production`**.
- Verified with new regression test in `apps/api/src/config/env-validation.spec.ts` (18/18 tests passing).

## 3. Dependency Integrity Alignment (Workstream A)
- Aligned `package.json` `"packageManager": "pnpm@9.15.9"` with `.github/workflows/staging.yml` (`version: 9`) and local WSL (`pnpm 9.15.9`).
- **Remaining Open Blocker:** `pnpm-lock.yaml` repair (`pnpm install --lockfile-only`, `--frozen-lockfile`, and `pnpm audit --prod`) remains **OPEN** due to no outbound network access to `registry.npmjs.org` (`ETIMEDOUT`) in this environment.
