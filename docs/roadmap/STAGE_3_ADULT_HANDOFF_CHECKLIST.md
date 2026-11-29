# LEARNOVA — STAGE 3 ADULT AUTHORIZATION HANDOFF CHECKLIST

**Date:** 2026-11-29  
**Policy:** **AWAITING ADULT AUTHORIZATION** — The authorized adult account holder must personally create accounts, configure billing, enter secrets, and authorize remote migrations.

| Service / Item | Why Needed | Required for First Staging Milestone? | Account Owner | Security Prerequisites | Validation Evidence |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **Supabase Staging & PITR & `001`–`013`** | Auth, Postgres DB, RLS & RPCs | **Yes** | Authorized Adult | Separate from prod; PITR enabled; `013` RPC `service_role` only | Auth login, cross-user RLS & `001`–`013` applied |
| **Redis / Upstash** | Fail-closed distributed rate limiting | **Yes** | Authorized Adult | TLS `REDIS_URL`; fail-closed in `NODE_ENV=production` | `429` burst & outage fail-closed verified |
| **Resend** | Guardian consent & safety emails | **Yes** (for consent flows) | Authorized Adult | Verified `EMAIL_FROM` domain; send-only key | Synthetic guardian consent invite delivered |
| **Cloudflare R2** | Private media & upload storage | **Conditional** (before uploads) | Authorized Adult | Non-public bucket; scoped R/W keys; gated by AV | Signed upload/download + MIME/size rejection |
| **Sentry** | Error telemetry & alerting | **Recommended** | Authorized Adult | PII/JWT scrubbing enabled | Synthetic error captured without secrets/PII |
| **Malware Scanner** | Pre-storage upload scanning | **Yes** (before any R2 uploads) | Authorized Adult | Private scan endpoint + API key | EICAR test file blocked before R2 write |
| **Sandbox Payment Webhooks** | Test billing & entitlements | **Conditional** (for billing E2E) | Authorized Adult | `PAYMENT_MODE=sandbox`; test webhook secrets only | Signed test webhook ingested via `service_role` |
| **Secure Secret Storage** | Protect credentials | **Yes** | Authorized Adult | GitHub `staging` Secrets / host vault (never in chat/Git) | CI & host boot without exposing secret values |
| **Backup & Recovery Validation** | Prevent data loss | **Yes** | Authorized Adult | Daily snapshots + PITR verified pre-migration | Synthetic PITR restore drill passed |
