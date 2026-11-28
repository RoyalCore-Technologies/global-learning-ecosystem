# LEARNOVA — PHASE I READINESS MATRIX
## Controlled Staging Integration, Adapters, Controls & Blockers

**Document ID:** `LEARNOVA-PHASE-I-READINESS-001`  
**Phase:** H.2 — Local Staging Readiness & Integration Validation  
**Date:** November 27, 2026  
**Repository State:** `main` (`babc51c`), local-only verification (no cloud provisioning or remote DB changes)  

---

## 1. Environment Variables & Configuration Audit

| Variable / Group | Defined in `.env.staging.template` | Actual Code Consumer | Startup / Runtime Validation | Safe Default / Gap |
|---|---|---|---|---|
| `NODE_ENV` | Yes (`production`) | `apps/api`, `apps/web` | Checked in `env-validation.ts`, `middleware.ts`, `rate-limiter.ts` | Defaults to `development` locally |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | `apps/web/lib/supabase/*`, `apps/api` | `validateProductionEnvironment()` throws fatal error if missing/non-HTTPS/placeholder; `middleware.ts` returns `503` | Fails closed in production |
| `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `DATABASE_URL` | Yes | `apps/api` | Used by API DB/Auth modules | Never exposed to `apps/web` client |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE`, `NEXT_PUBLIC_DEMO_MODE` | Yes (`false`) | `demo-service.ts`, `middleware.ts`, `export/route.ts` | Hard-blocks `?demo=true` & `learnova_demo_active` cookie when `'false'` | Fixed in Phase H / H.2 |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_FAIL_CLOSED` | **Gap:** `.env.staging.template` only listed `REDIS_URL` | `apps/web/app/api/user/export/rate-limiter.ts` | Fails closed (`HTTP 503`) in prod or `RATE_LIMIT_FAIL_CLOSED=true`; falls back to memory in non-prod | **Added Upstash REST adapter in H.2**; update staging secrets with REST URL/token |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_FALLBACK_TO_LOCAL` | Yes | `apps/api/src/ai/providers/academic-ai.provider.ts` | Falls back to local academic engine if key absent or quota exceeded | Server-side only |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENT_MODE`, `ACTIVE_PAYMENT_PROVIDERS` | Partial (`STRIPE_*` only) | `apps/api/src/config/env-validation.ts` | **CRITICAL:** Under `NODE_ENV=production`, `sk_test_*` throws fatal error unless `PAYMENT_MODE=sandbox` is set! | Set `PAYMENT_MODE=sandbox` and `CORS_ORIGIN` in staging env |
| `RESEND_API_KEY`, `EMAIL_FROM` | Yes | **None yet** (`SafetyService` logs out-of-band dispatch) | Not yet wired to Resend SDK | **Simulated locally**; wire Resend SDK before Gate D |
| `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Yes (R2) | **None yet** (DB schema uses Supabase `storage.buckets`) | Not yet wired to `@aws-sdk/client-s3` | **Local/Supabase schema only**; wire R2 client or use Supabase Storage |
| `NEXT_PUBLIC_SENTRY_DSN` | Yes | **None yet** | No `@sentry/nextjs` or `@sentry/node` initialized | **Not yet wired**; add SDK before staging acceptance |

---

## 2. Database Migration & Rollback Coverage Matrix

| Migration | Forward SQL | Rollback SQL | Local PGlite Tested | Notes |
|---|---|---|---|---|
| `001`–`010` (Schema, Roles, Storage, Social, Learning, Creator, AI, Adaptive, Localization, Monetization) | Yes | **No individual rollback scripts** | Yes (`97/97` `@platform/db` tests) | Relies on Supabase PITR / baseline snapshot restore |
| `011_child_safety_and_privacy.sql` | Yes | `011_child_safety_and_privacy_rollback.sql` | Yes (`child-safety.spec.ts`) | Verified rollback aborts safely if active `MESSAGE` reports exist |
| `012_global_localization.sql` | Yes | `012_global_localization_rollback.sql` | Yes (`localization.spec.ts`) | Verified locally |
| `013_monetization_inbox_hardening.sql` | Yes | `013_monetization_inbox_hardening_rollback.sql` | Yes (`monetization-inbox.spec.ts`) | Verified locally |

---

## 3. Integration & Controls Readiness Summary

| Domain | Local Status | Real vs. Mocked / Simulated | Remaining Blocker for Staging / Phase I |
|---|---|---|---|
| **Monorepo Builds & Tests** | **VERIFIED** | Real builds (`next build`, `tsc`) & Vitest/PGlite suites | None locally |
| **Auth & Fail-Closed Middleware** | **VERIFIED** | Real `@supabase/ssr` logic; demo bypass locked when `false` | Live Supabase project & OAuth redirect URLs (Gate B/C) |
| **Rate Limiting (`/api/user/export`)** | **VERIFIED** | Real Upstash REST `fetch` pipeline + mocked `fetch` tests + in-memory fallback | Live Upstash REST URL/token in staging env (Gate B) |
| **AI Socratic Assistant** | **VERIFIED** | Real Gemini REST integration + local academic fallback | Live paid GCP-billed `GEMINI_API_KEY` (Gate B) |
| **Email & Guardian Consent** | **SIMULATED** | Token hash, 72h TTL, RPCs real; **email delivery is logger-only** | Wire Resend HTTP/SDK adapter in `SafetyService` + DNS (Gate B) |
| **Media Storage & Malware Scan** | **LOCAL SCHEMA** | Supabase `storage.buckets` RLS defined; **R2 client & AV scan not wired** | Wire R2/Supabase upload adapter + malware scanner hook (Phase I) |
| **Telemetry & Error Monitoring** | **NOT WIRED** | DSN in `.env.staging.template` only; no Sentry SDK | Install/init Sentry SDK + Data Scrubber (Gate B / Phase I) |
| **Child Safety & Accessibility** | **TECH VERIFIED** | Under-18 (`CHILD` + `TEEN`) RLS/triggers, CSO guard, a11y/i18n tests pass | Independent DPDP Act 2023 / COPPA legal & safeguarding review |
