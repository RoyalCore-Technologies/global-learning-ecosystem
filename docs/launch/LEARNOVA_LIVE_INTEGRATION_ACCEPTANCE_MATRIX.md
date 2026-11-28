# LEARNOVA — LIVE INTEGRATION ACCEPTANCE MATRIX
## Phase K.0 Adapter Implementation vs. Live Cloud Verification

**Document ID:** `LEARNOVA-LIVE-INT-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  

---

| Integration | Implemented Adapter | Mocked / Local Test Status | Live Staging Verification Procedure (Post Gate D) |
|---|---|---|---|
| **Supabase Auth & RLS** | `@supabase/ssr`, `middleware.ts`, `011` RLS | PGlite + `fail-closed.spec.ts` (mocked) | Sign up, confirm email, test OAuth `/auth/callback`, verify `503` if unconfigured & demo lockout |
| **API / Web Comms** | `apiClient` + NestJS `ValidationPipe` + `CORS_ORIGIN` | `api-client.spec.ts`, `messages/admin/settings.spec.ts` | Verify CORS preflight, JWT propagation, and `200`/`401`/`403` across `/channels`, `/reports`, `/profiles/me` |
| **Upstash Redis Rate Limit** | `rate-limiter.ts` atomic Lua `/eval` | Mocked `fetch` (`route.spec.ts` `429`/`503`) | Hit `/api/user/export` 6x with live JWT -> verify `429`; test invalid REST URL -> verify `503` fail-closed |
| **R2 Uploads & Malware Scan** | `R2StorageAdapter` (SigV4) + `MalwareScanService` | `adapters.spec.ts` (mocked `fetch` + reference SigV4) | Generate presigned `PUT`, upload EICAR test file -> verify `INFECTED` & download blocked; upload PDF -> `CLEAN` |
| **Guardian Consent Email** | `ResendEmailAdapter` wired into `SafetyService` | `adapters.spec.ts` + `safety.service.spec.ts` | Trigger minor consent request -> verify real Resend delivery, 72h token redemption, and revocation cascade |
| **Admin Telemetry & Sentry** | `SentryTelemetryAdapter` + `scrubTelemetryPayload()` | `adapters.spec.ts` (scrubbing verified) | Trigger test error in staging -> verify event arrives in Sentry with zero PII/tokens/secrets |
| **Payment Sandbox** | `Stripe`, `LemonSqueezy`, `Razorpay` + `PAYMENT_MODE=sandbox` | `resilience.spec.ts` + `env-validation.spec.ts` | Send Stripe test webhook -> verify HMAC signature validation & `013` idempotency |
