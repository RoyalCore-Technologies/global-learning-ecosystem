# LEARNOVA — PHASE I SECURITY REVIEW
## Authentication, Child Safety, Rate Limiting, Export, Storage & Dependency Audit

**Document ID:** `LEARNOVA-PHASE-I-SECURITY-001`  
**Phase:** I — Full-Stack Integration & Production Hardening  
**Date:** November 27, 2026  

---

## 1. Authentication & Child Safety (Workstream B)
- **Fail-Closed Auth & Demo Isolation:** `apps/web/lib/supabase/middleware.ts`, `apps/web/lib/demo/demo-service.ts`, and `apps/web/app/api/user/export/route.ts` block all demo bypasses (`?demo=true` and `learnova_demo_active` cookie) when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` or `NEXT_PUBLIC_DEMO_MODE=false`. Unconfigured production auth returns `HTTP 503` on protected routes.
- **Under-18 Protections:** `CHILD` (<13) and `TEEN` (13–17) both default to `is_private = true`; `UNKNOWN` defaults to `NOBODY` messaging; `can_send_direct_message_internal` enforces guardian approval (`CHILD`) or educational nexus (`TEEN`); `SafetyService` enforces 72h SHA-256 consent tokens and dispatches via `EmailProviderAdapter` without logging raw tokens; `ChildSafetyOfficerGuard` enforces separation of duties from general admins.
- **Legal Boundary:** Technical controls are verified (44/44 automated tests), **not** a substitute for independent DPDP Act 2023 / COPPA / UK AADC legal and safeguarding counsel sign-off.

## 2. Redis & Rate-Limiting Assurance (Workstream C)
- **Atomic Execution:** `apps/web/app/api/user/export/rate-limiter.ts` uses a single atomic Upstash REST `/eval` Lua script (`INCR` + `TTL` + `EXPIRE`), eliminating missing-TTL race conditions under concurrent requests.
- **Resilience & Fail-Closed:** 3-second `AbortController` timeout; malformed JSON, non-array results, `NaN`, HTTP 5xx, and network errors trigger fail-closed `HTTP 503 RATE_LIMITER_UNAVAILABLE` in production (`RATE_LIMIT_FAIL_CLOSED=true`) and in-memory fallback in non-production (`RATE_LIMIT_FAIL_CLOSED=false`).
- **Limitation:** In-memory fallback is per-process and does not synchronize across horizontal replicas; production/staging must always run with Upstash Redis + `RATE_LIMIT_FAIL_CLOSED=true`.

## 3. Storage & Export Security (Workstream D)
- **Export Endpoint (`/api/user/export`):** Requires authenticated session (or explicit demo mode when enabled), sanitizes `userId` in `Content-Disposition` filenames, enforces `Cache-Control: no-store, no-cache, must-revalidate, private` and `X-Content-Type-Options: nosniff`, excludes all password hashes/JWTs/consent secrets, and computes `checksum_sha256` strictly as an **integrity checksum (not encryption)**.
- **Upload Validation (`apps/api/src/adapters/storage.adapter.ts`):** Enforces MIME allowlists, bucket size caps (5MB avatars, 25MB submissions, 50MB courses), path-traversal/null-byte filename sanitization, UUID-prefixed keys, and `MalwareScanStatus === 'CLEAN'` gating before downloads.

## 4. Payment Sandbox Readiness (Workstream E)
- **Validation & Webhooks:** `validatePaymentEnvironment()` blocks `sk_test_*`, `rzp_test_*`, and `PAYMENT_MODE=mock` when `NODE_ENV=production` & `PAYMENT_MODE=production`. Webhook handlers verify provider signatures and use migration `013` idempotency inbox (`monetization-inbox.spec.ts`, `resilience.spec.ts`, `monetization.controller.spec.ts`) to handle duplicate deliveries and failed transactions safely.

## 5. Dependency Audit Finding (Workstream G)
- Running `pnpm audit --prod` returned:
  `ERR_PNPM_BROKEN_LOCKFILE: The lockfile at "/home/noush/global-learning-ecosystem/pnpm-lock.yaml" is broken: expected a single document in the stream, but found more`
- **Action Required:** Regenerate/repair `pnpm-lock.yaml` (`pnpm install --lockfile-only`) before enabling GitHub Actions `--frozen-lockfile` CI or Docker builds.
