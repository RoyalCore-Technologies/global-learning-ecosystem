# LEARNOVA — STAGING OWNER AUTHORIZATION PACKET (PHASE L.1)

**Date:** 2026-11-28  
**Status:** Ready for Adult / Account-Holder Review (No accounts, billing, credentials, or remote migrations executed)

---

## 1. Required Adult / Account-Holder Approvals & Service Ownership

| Service | Purpose | Required Approver |
| :--- | :--- | :--- |
| **Supabase** | Staging DB, Auth, RLS, PITR backups | Adult Cloud Account Holder |
| **Redis / Upstash** | Production fail-closed rate limiting | Adult Cloud Account Holder |
| **Resend** | Guardian consent & safety email delivery | Adult Cloud Account Holder |
| **Cloudflare R2** | Private media/upload object storage | Adult Cloud Account Holder |
| **Malware Scanner** | Pre-storage upload scanning | Adult Cloud Account Holder |
| **Sentry** | Error monitoring & alerting | Adult Cloud Account Holder |
| **Stripe / Lemon Squeezy / Razorpay** | Sandbox/staging payment webhooks | Adult Cloud Account Holder |
| **Legal / Safeguarding** | COPPA, GDPR, minor safety, Terms/Privacy | Legal & Compliance Owner (`BLK-07`) |

---

## 2. Secret-Name Inventory (Names Only — Never Values)

- **API:** `NODE_ENV`, `PORT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `REDIS_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SENTRY_DSN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `LEMON_SQUEEZY_WEBHOOK_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Web:** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `SENTRY_DSN`

---

## 3. Cloud Cost, Migration, Backup & Security Prerequisites

1. **Cloud Cost Estimate Review:** Confirm free/sandbox tiers or spending caps before provisioning staging resources.
2. **Migration Approval Checklist:** Apply `001`–`013` in sequence; verify `011_child_safety_and_privacy_rollback.sql`, `012_global_localization_rollback.sql`, and `013_monetization_inbox_hardening_rollback.sql` are staged.
3. **Backup & PITR:** Enable automated daily backups and Point-in-Time Recovery prior to test seeding.
4. **Security & Legal Acceptance:** Pass online CI (`--frozen-lockfile`, `pnpm lint`, `pnpm audit --prod`), pass Playwright staging E2E, and obtain written `BLK-07` legal/safeguarding approval before any public or minor user onboarding.
