# Learnova — Phase 15 Staging Activation Matrix

**Status Legend:** `PASS` | `FAIL` | `BLOCKED` | `NOT RUN` | `OWNER ACTION REQUIRED`

## 1. Ten-Service Staging Readiness

| # | Service | Config / Safe Defaults | Health Check / Evidence | Status |
| :-: | :--- | :--- | :--- | :---: |
| 1 | DNS & TLS | Staging subdomains, HSTS | `curl -IsS https://staging.<domain>` TLS 1.2+/1.3 | `OWNER ACTION REQUIRED` |
| 2 | Supabase PG16 & Auth | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `DATABASE_URL` | `GET /health/ready` `200`, `001`–`020` log, PITR enabled | `OWNER ACTION REQUIRED` |
| 3 | Upstash Redis | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true` (API, Worker & Vercel server env) | `/health/ready` `/ping` `200`, burst `429`, outage `503` | `OWNER ACTION REQUIRED` |
| 4 | Cloudflare R2 | `STORAGE_*`, `STORAGE_REQUIRED=true`, `PUBLIC_UPLOADS_ENABLED=false` | Presigned `PUT` + `CLEAN` `GET`; non-`CLEAN` denied | `OWNER ACTION REQUIRED` |
| 5 | ClamAV | `MALWARE_SCANNER_URL`, `MALWARE_SCANNER_TOKEN`, `MALWARE_SCANNER_REQUIRED=true` | Scanner `/health` `200`, EICAR `INFECTED`, outage `SCAN_ERROR` | `OWNER ACTION REQUIRED` |
| 6 | Resend | `RESEND_API_KEY`, `EMAIL_FROM` | `email_outbox_jobs` `SENT`; SPF/DKIM verified | `OWNER ACTION REQUIRED` |
| 7 | Sentry | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ENVIRONMENT=staging` | Scrubbed test event in `staging` project | `OWNER ACTION REQUIRED` |
| 8 | Isolated Code Lab | `CODE_SANDBOX_URL`, `CODE_SANDBOX_TOKEN`, `CODE_SANDBOX_REQUIRED=true` | Runner eval `PASSED`/`FAILED`; outage `SANDBOX_UNAVAILABLE` | `OWNER ACTION REQUIRED` |
| 9 | API & Worker Compute | `APP_MODE=api\|worker`, `ENABLE_WEBHOOK_WORKER`, `ENABLE_BACKGROUND_QUEUES`, `FOUNDER_USER_ID`, `CERTIFICATE_SIGNING_SECRET`, `PAYMENT_MODE=sandbox`, `PAYOUT_SIMULATION_ENABLED=false` | `/health/live` & `/health/ready` `200`; Worker heartbeat + `SIGTERM` | `OWNER ACTION REQUIRED` |
| 10 | Vercel Web | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `NEXT_PUBLIC_DEMO_MODE=false`, `CSP_MODE=report-only` | `/api/health` `200`, `/demo` disabled, CSP header active | `OWNER ACTION REQUIRED` |

## 2. Twenty-Item Live Staging Acceptance Summary (`STG-01`–`STG-20`)
*(Detailed procedures and evidence live in `docs/launch/LEARNOVA_PHASE_14_STAGING_ACCEPTANCE_EVIDENCE.md`.)*

- **`STG-01`–`STG-17`, `STG-19`, `STG-20`:** Live staging status = **`NOT RUN`** (awaiting owner push, remote CI, and 10-service staging activation).
- **`STG-18` (Bounded `k6` load test `scripts/load/staging-smoke-load.js`):** **`NOT RUN`** (local & live staging).
- **Founder MFA (`aal2`) & `FOUNDER_USER_ID` pin (`STG-16`):** **`OWNER ACTION REQUIRED`**.
