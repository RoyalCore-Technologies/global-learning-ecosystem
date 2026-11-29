# LEARNOVA — STAGE 3 CLOUD SERVICE DEPENDENCY MATRIX

**Date:** 2026-11-29  

| Service | Purpose | Min Config & Dependencies | Owner / Auth | Validation Procedure | Provisional Cost Est. |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Supabase Staging** | Auth + Postgres (`001`–`013`) | Isolated staging project, chosen region, PITR enabled | Adult Holder | `/auth/login` + RLS cross-user + RPC checks | ~\$0–\$25/mo |
| **Redis / Upstash** | Fail-closed distributed rate limiting | TLS `REDIS_URL`; depends on API | Adult Holder | `429` burst test + outage fail-closed test | ~\$0–\$10/mo |
| **Resend** | Guardian consent & safety emails | Verified `EMAIL_FROM` domain + `RESEND_API_KEY` | Adult Holder | Send synthetic consent invite to test inbox | ~\$0–\$20/mo |
| **Cloudflare R2** | Private media/upload storage | Non-public bucket + S3 keys; depends on Malware Scanner | Adult Holder | Signed upload/download + MIME/size rejection | ~\$0–\$5/mo |
| **Sentry** | API & Web error monitoring | Separate staging DSNs with PII scrubbing | Adult Holder | Synthetic error captured without JWT/PII | ~\$0–\$26/mo |
| **Malware Scanner** | Pre-storage upload scanning | Private scan endpoint + API key; gates R2 writes | Adult Holder | EICAR test payload rejected | ~\$0–\$25/mo |
| **Sandbox Payments** | Stripe / Lemon Squeezy / Razorpay test webhooks | `PAYMENT_MODE=sandbox`, `*_WEBHOOK_SECRET`; depends on `013` RPC | Adult Holder | Signed test webhook ingested by `service_role` | \$0 (sandbox) |
