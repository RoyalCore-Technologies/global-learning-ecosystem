# LEARNOVA — STAGE 3 ADULT ACTIVATION HANDOFF

**Date:** 2026-11-29  
**Status:** **AWAITING ADULT APPROVAL** — Authorized adult account holder must personally manage accounts, billing, credentials, and remote migrations.

1. **Services & Ownership:** Adult account holder provisions staging **Supabase** (with PITR, ~\$0–\$25/mo), **Redis/Upstash** (~\$0–\$10/mo), **Resend** (~\$0–\$20/mo), **Cloudflare R2** (~\$0–\$5/mo), **Sentry** (~\$0–\$26/mo), **Malware Scanner** (~\$0–\$25/mo), and **Sandbox Payment Webhooks** (\$0).
2. **Migration Order:** Apply `001`–`013` sequentially after PITR backup verification; verify `process_monetization_webhook` is `service_role`-only and `can_post_in_conversation` enforces minor safety.
3. **Prerequisite Note:** Stage 3 provisioning may proceed independently, while Stage 4 live integration verification requires both Stage 2 (networked CI closure) and Stage 3.
