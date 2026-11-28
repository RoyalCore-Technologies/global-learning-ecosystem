# LEARNOVA — STAGING OPERATIONAL RUNBOOK (PHASE M.1)

**Date:** 2026-11-28  

1. **Staging Deployment Runbook:**
   - Merge to `staging` → verify online CI (`--frozen-lockfile`, `pnpm audit --prod`, `pnpm lint`, `pnpm test`, `tsc --noEmit`, `api build`, `web build` with `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) → apply DB migrations `001`–`013` → deploy API & Web → run `playwright-staging-e2e`.
2. **Health-Check Checklist:**
   - `GET /health` (API) returns `200`; `GET /api/health` (Web) returns `200`; `GET /api/user/export` returns `401` unauthenticated; `GET /api/v1/reports/telemetry` returns `403` for non-admin.
3. **Access-Control & Safeguarding Checklist:**
   - Restrict staging URL to authorized testers; ensure zero real student PII in staging fixtures; keep minor registration gated until `BLK-07` legal/safeguarding sign-off.
4. **Incident-Response Procedure:**
   - Triage Sentry alerts → disable affected feature flag or revoke compromised token/secret → capture DB/log timeline → notify platform owner.
5. **Backup & Recovery Drill:**
   - Take pre-test snapshot → insert synthetic marker → restore via Supabase PITR to verify RPO/RTO before any beta users.
6. **Rollback Plan:**
   - Revert API/Web container tags; for DB `011`–`013` use `*_rollback.sql` only if data loss is acceptable, otherwise restore via PITR.
7. **Monitoring & Alerting Plan:**
   - Alert on 5xx spikes, Redis rate-limit fail-closed errors, webhook `DEAD_LETTER` count > 0, and child-safety RPC errors.
8. **Staging Shutdown Procedure:**
   - Pause/scale down API & Web services, disable webhook endpoints, retain encrypted backup snapshot if needed, revoke temporary tester tokens.
