# LEARNOVA — EXTERNAL STAGING ACTIVATION CHECKLIST (PHASE K.3)

**Date:** 2026-11-28  
**Execution Mode:** No-execution readiness plan (requires adult/owner authorization before provisioning or credential creation)

1. **Authorized Adult-Owned Cloud Accounts:** Confirm ownership/billing authorization for Supabase, Redis, Cloudflare R2, Resend, Sentry, Stripe/payment providers, and DNS/hosting.
2. **Environment & Secret Inventory (Names Only):** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `REDIS_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SENTRY_DSN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
3. **Supabase Schema & Migration Review:** Apply migrations `001`–`013` in order on staging; verify RLS policies and `can_post_in_conversation` grants.
4. **Backup & Point-in-Time Recovery (PITR):** Enable automated daily backups and PITR on staging/prod Supabase before seed/load tests.
5. **Malware Scanner Live Integration:** Connect upload validation boundary to live malware scanning service before enabling public R2 uploads.
6. **Rate-Limit, Email & Storage Integration:** Verify live Redis fail-closed throttling, Resend guardian consent delivery, and R2 signed upload/download.
7. **Admin Telemetry Verification:** Verify `GET /api/v1/reports/telemetry` returns live counts for `ADMIN` and `403` for `STUDENT`.
8. **Messaging Cross-User & Minor-Safety Tests:** Verify two-user conversation persistence, non-participant `403`, and minor-safety blocking against live Supabase.
9. **Playwright Browser Acceptance:** Install Chromium in CI/staging runner and execute the 14-journey staging plan (`LEARNOVA_14_JOURNEY_STAGING_TEST_PLAN.md`).
10. **Rollback & Incident Response:** Verify migration rollback scripts (`*_rollback.sql`), Sentry alert routing, and incident contact tree.
11. **Privacy & Safeguarding Review:** Obtain formal human legal/safeguarding sign-off (`BLK-07`) before any public or minor user access.
