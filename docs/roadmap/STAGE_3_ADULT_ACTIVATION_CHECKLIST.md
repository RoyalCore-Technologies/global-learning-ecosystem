# LEARNOVA — STAGE 3 ADULT ACTIVATION CHECKLIST

**Date:** 2026-11-29  
**Policy:** **AWAITING ADULT APPROVAL** — Adult account holder personally manages accounts, billing, secrets, and remote migrations.

- [ ] **1. Supabase Staging:** Create staging project, select region, enable daily backups + PITR, configure Auth redirect URLs.
- [ ] **2. Database Migrations (`001`–`013`):** Approve and apply `001`–`013` sequentially after PITR verification; run post-migration RLS/RPC checks.
- [ ] **3. Redis / Upstash:** Provision TLS Redis instance for staging rate limiting.
- [ ] **4. Resend:** Verify staging sender domain and generate send-only API key.
- [ ] **5. Cloudflare R2 + Malware Scanner:** Create private R2 bucket, scoped R/W keys, and wire live malware scanner before enabling uploads.
- [ ] **6. Sentry:** Create staging API/Web projects with PII scrubbing enabled.
- [ ] **7. Sandbox Payment Webhooks:** Configure sandbox webhook endpoints & secrets (`PAYMENT_MODE=sandbox` only).
- [ ] **8. Secrets Entry:** Enter all secret values directly into GitHub `staging` environment / hosting secrets manager (never in chat).
