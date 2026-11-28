# LEARNOVA — ADULT CLOUD ACTIVATION GUIDE (PHASE N.2)

**Date:** 2026-11-28  
**Status:** **AWAITING ADULT APPROVAL** — Adult account holder personally manages accounts, billing, and secret entry.

| Provider | Account Owner & Est. Cost | Required Configuration & Secret Names | Min Permissions | Verification & Rollback |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase Staging** | Adult Holder (Free/Pro ~\$0–\$25/mo) | Enable PITR; set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_*` | Project Admin (owner) / `service_role` (API) | Verify `/auth/login` & RLS; rollback via PITR |
| **Redis / Upstash** | Adult Holder (Free/Pay-go ~\$0–\$10/mo) | TLS Redis; set `REDIS_URL` | Read/Write DB token | Verify `429` burst + fail-closed; rollback by rotating URL |
| **Resend** | Adult Holder (Free/Starter ~\$0–\$20/mo) | Verify domain; set `RESEND_API_KEY`, `EMAIL_FROM` | Send-only API key | Send synthetic consent email; rollback by revoking key |
| **Cloudflare R2** | Adult Holder (Free ~\$0–\$5/mo) | Private bucket; set `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Object R/W on staging bucket only | Signed upload/download test; rollback by revoking keys |
| **Sentry** | Adult Holder (Dev/Team ~\$0–\$26/mo) | API & Web projects; set `SENTRY_DSN` | Ingest-only DSN | Synthetic error + PII scrub check; rollback by disabling DSN |
| **Malware Scanner** | Adult Holder (AV/Container ~\$0–\$25/mo) | Private scan endpoint; set `MALWARE_SCANNER_ENDPOINT`, `MALWARE_SCANNER_API_KEY` | Scan-only token | EICAR payload blocked; rollback by disabling uploads |
| **Sandbox Payments** | Adult Holder (Sandbox \$0) | Stripe/Lemon Squeezy/Razorpay sandbox; set `PAYMENT_MODE=sandbox`, `ACTIVE_PAYMENT_PROVIDERS`, `*_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY` | Test/sandbox webhook keys only | Signed webhook → `service_role` RPC; rollback by disabling webhook |
