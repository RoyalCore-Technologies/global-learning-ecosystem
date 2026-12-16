# Learnova — Production Deployment Runbook

**Precondition:** Do not execute production deployment until PostgreSQL 16 CI (`VERIFIED WITH REAL POSTGRESQL`), Staging Acceptance (`VERIFIED IN STAGING`), and Owner/Legal approvals (`REQUIRES OWNER AUTHORIZATION` / `REQUIRES LEGAL REVIEW`) are complete.

---

## 1. Production Infrastructure Topology (Recommended)
- **Web (`@platform/web`):** Vercel Pro (or managed Next.js host) behind Cloudflare/Vercel TLS + CDN.
- **API (`@platform/api`):** Managed container service (`apps/api/Dockerfile`, `CMD ["node", "dist/main.js"]`, `>=2` replicas, `/health/live` for liveness, `/health/ready` for readiness).
- **Background Worker:** Separate container using the same built API image with entrypoint `node dist/worker.js` and `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`.
- **Database & Auth:** Supabase Pro (dedicated production project, PITR enabled, connection pooling configured).
- **Supporting Services:** Upstash Redis (Pay-as-you-go/Pro, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true`), Cloudflare R2 (`STORAGE_REQUIRED=true`), dedicated ClamAV scanner service, Resend (verified production domain + SPF/DKIM/DMARC), Sentry.

---

## 2. Deployment Sequence

### Step 1 — CI Gate Verification
Run `.github/workflows/db-schema-drift.yml`, `.github/workflows/api-container.yml`, and `.github/workflows/staging.yml` on the release commit. Confirm zero failures.

### Step 2 — Database Migrations (`001`–`019`)
```bash
# Verify locally first
node scripts/db/verify-migrations.mjs

# Apply sequentially to PRODUCTION DB (owner-authorized maintenance window)
for f in packages/db/migrations/0[0-9][0-9]_*.sql; do
  echo "Applying $f..."
  psql "$PROD_DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

### Step 3 — Owner-Only Founder Bootstrap
Execute the offline DB-owner transaction to assign `FOUNDER` to the single authorized owner UUID, enroll TOTP MFA, and set `FOUNDER_USER_ID` in the API/Worker secret store. Never expose or automate this step.

### Step 4 — Deploy Worker & API
1. Deploy **Worker** (`node dist/worker.js`) with `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`.
2. Deploy **API** (`node dist/main.js`) and verify:
```bash
curl -fsS "https://<prod-api-domain>/health/live"
curl -fsS "https://<prod-api-domain>/health/ready"
```

### Step 5 — Deploy Web & Smoke Check
1. Deploy `@platform/web` with `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `NEXT_PUBLIC_ENABLE_HSTS=true`, and `CSP_MODE=enforce` (after staging CSP verification).
2. Run `scripts/staging-smoke-test.sh` against the production URLs.

---

## 3. Rollback Procedure
1. **Web:** Instant rollback to previous Vercel deployment via dashboard/CLI.
2. **API & Worker:** Roll back container revision to previous verified image digest; pause worker if a queue regression occurs.
3. **Database:** Never run destructive rollbacks blindly on live data. Only apply `packages/db/migrations/01X_*_rollback.sql` after taking a fresh snapshot and verifying zero data-loss impact, or restore via Supabase PITR.
