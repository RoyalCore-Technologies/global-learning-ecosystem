# LEARNOVA — EXTERNAL SERVICE ADAPTER STATUS
## Phase I Workstream A & E Adapter Inventory

**Document ID:** `LEARNOVA-ADAPTER-STATUS-001`  
**Phase:** I — Full-Stack Integration & Production Hardening  
**Date:** November 27, 2026  

---

| Adapter / Service | Implementation File | Provider Mode (Live) | Local / Test Mode | Verification Status |
|---|---|---|---|---|
| **Email (Guardian Consent & Safety)** | `apps/api/src/adapters/email.adapter.ts`, wired into `SafetyService` | `ResendEmailAdapter` (Resend REST `/emails`, handles `200`, `429` quota, timeout) | `LocalMockEmailAdapter` (in-memory `outbox`; never logs raw consent tokens) | **VERIFIED** (`adapters.spec.ts` + `safety.service.spec.ts`) |
| **Object Storage (Cloudflare R2)** | `apps/api/src/adapters/storage.adapter.ts` | `R2StorageAdapter` (AWS SigV4 presigned `PUT` URLs via `node:crypto`, zero SDK deps) | `LocalMockStorageAdapter` (local mock URLs, identical validation) | **VERIFIED** (`adapters.spec.ts` MIME, size, traversal, scan-gate checks) |
| **Malware Scanning Boundary** | `apps/api/src/adapters/storage.adapter.ts` (`MalwareScanStatus`) | `PENDING_SCAN` default on presigned upload; `isDownloadAllowed()` requires `CLEAN` | Enforced in `StorageProviderAdapter` contract | **BOUNDARY DEFINED** (ClamAV/R2 worker hook pending cloud deploy) |
| **Error Telemetry (Sentry)** | `apps/api/src/adapters/telemetry.adapter.ts` | `SentryTelemetryAdapter` (Sentry `/store/` HTTP API + `scrubTelemetryPayload()`) | Disabled (`enabled: false`) when DSN missing or sanitized | **VERIFIED** (`adapters.spec.ts` PII/secret scrubbing) |
| **Rate Limiting (Upstash Redis)** | `apps/web/app/api/user/export/rate-limiter.ts` | Atomic Lua `/eval` (`INCR` + `TTL` + `EXPIRE`), fail-closed `503` in prod | In-memory sliding window fallback when `RATE_LIMIT_FAIL_CLOSED=false` | **VERIFIED** (`route.spec.ts` mocked `fetch` for `429`, `503`, malformed, timeout) |
| **AI Socratic Assistant (Gemini)** | `apps/api/src/ai/providers/academic-ai.provider.ts` | Google Gemini REST API (`GEMINI_API_KEY`) | Local Socratic engine fallback (`AI_FALLBACK_TO_LOCAL=true`) | **VERIFIED** (`ai.service.spec.ts`) |
| **Payment Gateways (Sandbox)** | `apps/api/src/monetization/` (`Stripe`, `LemonSqueezy`, `Razorpay`) | Sandbox adapters + HMAC/signature webhook verification + idempotency inbox (`013`) | Mock/sandbox test fixtures (`sk_test_*`, `rzp_test_*`) | **VERIFIED** (`resilience.spec.ts`, `monetization.service.spec.ts`, `monetization.controller.spec.ts`) |
| **Database & Auth (Supabase)** | `apps/api/src/database/`, `apps/web/lib/supabase/` | `@supabase/ssr` + `@supabase/supabase-js` + fail-closed `middleware.ts` | PGlite real PostgreSQL (`@platform/db`) | **VERIFIED** (`97/97` `@platform/db` tests + `fail-closed.spec.ts`) |
