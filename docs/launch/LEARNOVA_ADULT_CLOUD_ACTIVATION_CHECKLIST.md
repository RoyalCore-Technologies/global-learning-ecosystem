# LEARNOVA — ADULT CLOUD ACTIVATION CHECKLIST (PHASE M.2)

**Date:** 2026-11-28  
**Policy:** **AWAITING ADULT APPROVAL** — Never paste credentials into chat/reports; do not create accounts or billing without adult account-holder authorization.

| Service | Owner & Plan (Provisional) | Required Config & Secret Names Only | Verification & Rollback | Approval |
| :--- | :--- | :--- | :--- | :--- |
| **1. Supabase Staging** | Adult Account Holder (Free/Pro ~\$0–\$25/mo) | Enable PITR; set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_*` | Verify `/auth/login` + RLS; rollback via PITR | **AWAITING ADULT APPROVAL** |
| **2. Redis / Upstash** | Adult Account Holder (Free/Pay-go ~\$0–\$10/mo) | Provision TLS Redis; set `REDIS_URL` | Verify `429` burst + fail-closed; rollback by rotating URL | **AWAITING ADULT APPROVAL** |
| **3. Resend** | Adult Account Holder (Free/Starter ~\$0–\$20/mo) | Verify sending domain; set `RESEND_API_KEY`, `EMAIL_FROM` | Send test guardian consent email; rollback by revoking key | **AWAITING ADULT APPROVAL** |
| **4. Cloudflare R2** | Adult Account Holder (Free ~\$0–\$5/mo) | Private bucket; set `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Verify signed upload/download; rollback by revoking keys | **AWAITING ADULT APPROVAL** |
| **5. Sentry** | Adult Account Holder (Dev/Team ~\$0–\$26/mo) | Create API/Web projects; set `SENTRY_DSN` | Trigger test error & verify PII scrubbing; rollback by disabling DSN | **AWAITING ADULT APPROVAL** |
| **6. Malware Scanner** | Adult Account Holder (Container/AV ~\$0–\$25/mo) | Private scanner endpoint; set `MALWARE_SCANNER_ENDPOINT`, `MALWARE_SCANNER_API_KEY` | Verify EICAR rejection before R2 write; rollback by disabling uploads | **AWAITING ADULT APPROVAL** |
| **7. Sandbox Payments** | Adult Account Holder (Sandbox \$0) | Sandbox webhooks; set `PAYMENT_MODE=sandbox`, `ACTIVE_PAYMENT_PROVIDERS`, `*_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY` | Verify signed test webhook; rollback by disabling webhook endpoint | **AWAITING ADULT APPROVAL** |
