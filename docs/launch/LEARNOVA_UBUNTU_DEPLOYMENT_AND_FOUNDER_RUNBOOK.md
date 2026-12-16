# Learnova — Ubuntu Deployment Preflight, Staging Integration & Founder Recovery Runbook

**Date:** December 15, 2026  
**Repository:** `/home/noush/global-learning-ecosystem`  
**Observed Runtime:** Ubuntu/WSL Linux | Node `v22.22.1` | pnpm `9.15.9`  

> **Security Notice:** This runbook contains **zero passwords, API keys, service-role keys, or live tokens**. Do not commit real credentials to Git.

---

## 1. Ubuntu Deployment Preflight Checklist

1. Confirm clean checkout/branch and pinned toolchain:
   ```bash
   cd /home/noush/global-learning-ecosystem
   node -v        # >= 20.0.0 (observed: v22.22.1)
   pnpm -v        # >= 9.0.0  (observed: 9.15.9)
   git branch --show-current
   ```
2. Verify dependency install, static checks, and production build:
   ```bash
   pnpm install --frozen-lockfile
   node scripts/db/verify-migrations.mjs
   pnpm --filter @platform/api exec tsc --noEmit
   pnpm --filter @platform/web exec tsc --noEmit
   pnpm --filter @platform/db exec tsc --noEmit
   pnpm lint
   pnpm build
   ```
3. Verify `apps/api/Dockerfile` builds cleanly (non-root `node:22-alpine`, `/health` probe):
   ```bash
   docker build -t learnova-api:staging -f apps/api/Dockerfile .
   ```

---

## 2. Dedicated Supabase Staging Integration (After Owner Authorization)

1. Create a **dedicated staging** Supabase project (`ap-south-1` recommended for pilot), separate from production.
2. Enable **Email + Password**, require **Email Verification**, and enable **MFA (TOTP)** in Supabase Auth.
3. Configure Auth Redirect URLs:
   - `http://localhost:3000/auth/callback` (local dev)
   - `https://staging.<your-domain>/auth/callback` (staging)
   - `https://staging.<your-domain>/auth/reset-password` (recovery)
4. Apply migrations `001`–`018` sequentially via session endpoint (`Port 5432`, `sslmode=verify-full`) — **never** run against an existing production database or overwrite user data.
5. Verify real PostgreSQL 16 concurrency gate in CI (`.github/workflows/db-schema-drift.yml`) or against an isolated ephemeral Docker PostgreSQL 16 database:
   ```bash
   docker run -d --name learnova-p53-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=learnova_ci_ephemeral -p 5433:5432 postgres:16-alpine
   ALLOW_EPHEMERAL_PG_TEST=true PG_URL=postgresql://postgres:postgres@127.0.0.1:5433/learnova_ci_ephemeral node scripts/db/postgres-concurrency-gate.mjs
   ```

---

## 3. Environment Separation & Variable Inventory (Names Only)

- **Web (`apps/web`):** `NODE_ENV=production`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `NEXT_PUBLIC_ENABLE_HSTS=true` (HTTPS only), `CSP_MODE=report-only`, `NEXT_PUBLIC_MEDIA_CDN_URL`, `NEXT_PUBLIC_SENTRY_DSN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_FAIL_CLOSED=true`.
- **API (`APP_MODE=api`):** `NODE_ENV=production`, `PORT=4000`, `API_PREFIX=api/v1`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `FOUNDER_USER_ID` (optional extra UUID pin), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_BUCKET_AVATARS`, `STORAGE_BUCKET_COURSES`, `STORAGE_BUCKET_SUBMISSIONS`, `STORAGE_REQUIRED=true`, `MALWARE_SCANNER_URL`, `MALWARE_SCANNER_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `PAYMENT_MODE=sandbox`, `ACTIVE_PAYMENT_PROVIDERS=STRIPE` (sandbox only; payouts remain disabled).
- **Worker (`APP_MODE=worker`):** Same DB/Redis/R2/Payment vars + `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `WEBHOOK_WORKER_POLL_MS=10000`, `WORKER_SHUTDOWN_TIMEOUT_MS=10000`. Run via `pnpm --filter @platform/api start:worker` (no public HTTP port).

---

## 4. Exclusive Founder Master Account Bootstrap & Recovery Runbook

> **Missing Authorization Notice:** No legitimate Founder UUID/email is hardcoded in the repository. Establishment requires direct offline database-owner access by the authorized RoyalCore Technologies owner.

1. **Create Account Normally** via Supabase Auth using the authorized owner's email, verify email, and **immediately enroll TOTP MFA**.
2. **Offline Database Bootstrap** (run once by DB owner `postgres` / `supabase_admin` in SQL Editor; replace `<AUTHORIZED_FOUNDER_USER_UUID>`):
   ```sql
   UPDATE public.profiles
   SET role = 'FOUNDER',
       verification_status = 'VERIFIED',
       age_bracket = 'ADULT'
   WHERE id = '<AUTHORIZED_FOUNDER_USER_UUID>'::uuid;
   ```
   - `prevent_unauthorized_role_assignment()` guarantees at most **one** `FOUNDER` row (via `pg_advisory_xact_lock`) and blocks authenticated users and ordinary `ADMIN` JWTs from assigning or modifying `FOUNDER`.
3. **Optional Extra Server Pin:** Set `FOUNDER_USER_ID=<AUTHORIZED_FOUNDER_USER_UUID>` in the API vault (`FounderGuard` rejects any mismatched ID even if a DB row were tampered with).
4. **Founder Recovery Procedure (Compromise or Lost MFA):**
   - Revoke all active Supabase Auth sessions for `<AUTHORIZED_FOUNDER_USER_UUID>` in the Supabase Auth dashboard.
   - Temporarily set `is_banned = true` on the profile if compromise is suspected (`FounderGuard` fails closed immediately).
   - Verify owner identity out-of-band, reset password + re-enroll MFA, review `GET /api/v1/founder/audit-logs` (`system_audit_logs`), then lift `is_banned`.

---

## 5. Health Check, Smoke Test & Rollback Commands

```bash
# Liveness & readiness
curl -i https://api-staging.<domain>/health
curl -i https://api-staging.<domain>/health/live
curl -i https://api-staging.<domain>/health/ready

# Verify unauthenticated Founder access is blocked (must return 401)
curl -i https://api-staging.<domain>/api/v1/founder/overview
```

- **Web Rollback (Vercel):** Promote previous immutable deployment.
- **API / Worker Rollback (Railway / Fly / ECS):** Revert container image tag; confirm `/health/ready` returns `200 OK`.
- **Database Rollback:** Restore pre-migration PITR snapshot for destructive issues; paired `*_rollback.sql` scripts exist for migrations `011`–`018`.
