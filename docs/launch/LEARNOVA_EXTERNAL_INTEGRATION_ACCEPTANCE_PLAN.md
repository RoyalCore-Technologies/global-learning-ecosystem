# LEARNOVA — EXTERNAL INTEGRATION ACCEPTANCE PLAN (PHASE L.0)

**Date:** 2026-11-28  
**Constraint:** No accounts, billing, credentials, or live connections created in Phase L.0.

| Service | Technical Acceptance Criteria (Staging Verification) |
| :--- | :--- |
| **Supabase** | Migrations `001`–`013` applied in order; RLS enabled on all user/messaging/safety tables; `process_monetization_webhook` executable only by `service_role`; PITR & daily backups active. |
| **Redis / Upstash** | `REDIS_URL` connected; production fail-closed throttling verified (`429` on burst, fail-closed on Redis outage in `NODE_ENV=production`). |
| **Resend** | Guardian consent invitation & safety notification emails delivered via `RESEND_API_KEY` + verified `EMAIL_FROM` domain; bounce/429 handling verified. |
| **Cloudflare R2** | S3-compatible upload/download verified with `R2_ENDPOINT`, `R2_BUCKET`, size/MIME restrictions, and non-public bucket access. |
| **Sentry** | `SENTRY_DSN` receives scrubbed API/Web errors without PII, tokens, or message contents. |
| **Malware Scanning** | Upload boundary connected to live AV/scanner; infected test payload (EICAR) rejected before R2 persistence. |
| **Payment Providers** | Stripe/Lemon Squeezy/Razorpay webhook signatures verified against live staging secrets; `process_monetization_webhook` idempotency verified for `SUCCESS` & `RETRY_PENDING`. |
