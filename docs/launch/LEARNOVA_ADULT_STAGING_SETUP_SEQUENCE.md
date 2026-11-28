# LEARNOVA — ADULT STAGING SETUP SEQUENCE (PHASE N.0)

**Date:** 2026-11-28  
**Status:** **AWAITING ADULT APPROVAL** (Do not paste credentials into chat; adult personally manages accounts & billing)

1. **Supabase Staging (`BLK-02`):** Create staging project (Free/Pro ~\$0–\$25/mo), enable PITR, set `SUPABASE_*` & `NEXT_PUBLIC_SUPABASE_*` secrets, then authorize migrations `001`–`013` and verify RLS/RPCs.
2. **Redis / Upstash (`BLK-03`):** Provision TLS Redis (Free/Pay-go ~\$0–\$10/mo), set `REDIS_URL`, verify `429` burst & fail-closed behavior.
3. **Resend (`BLK-05`):** Verify sender domain (Free/Starter ~\$0–\$20/mo), set `RESEND_API_KEY` & `EMAIL_FROM`, verify guardian consent delivery.
4. **Cloudflare R2 (`BLK-05`):** Create private bucket (Free ~\$0–\$5/mo), set `R2_*` secrets, verify signed upload/download.
5. **Sentry (`BLK-05`):** Create API/Web projects (Dev/Team ~\$0–\$26/mo), set `SENTRY_DSN`, verify PII scrubbing.
6. **Malware Scanner (`BLK-05`):** Provision AV/scanner (~\$0–\$25/mo), set scanner endpoint/key, verify EICAR rejection.
7. **Sandbox Payment Webhooks (`BLK-05`):** Configure sandbox Stripe/Lemon Squeezy/Razorpay webhooks (\$0), set `PAYMENT_MODE=sandbox` & `*_WEBHOOK_SECRET`, verify `service_role` ingestion.
