# Learnova — P5.4 to P5.8 Global Launch Architecture, DR Runbook & Public Web Deployment Package

**Status:** Engineering Package Complete — Awaiting External Authorizations  
**Date:** December 12, 2026  
**Baseline:** `main` @ `04fd7517fb6e7556fd02fa5ded039da18b51fb10`  

> **Acceptance-State Distinction:** Local code implementation, automated local test suites, cloud-ready configuration, and live production deployment are distinct states. **No hosted migration, cloud resource, domain purchase, live payment activation, or public deployment has been executed.**

---

## 1. P5 Stage Acceptance Matrix

| Stage | Scope | Status | Evidence / Remaining Gate |
| :--- | :--- | :--- | :--- |
| **P5.1** | Cloud Architecture & Provider Audit | **PASS (Local Planning)** | `LEARNOVA_P5_1_CLOUD_ARCHITECTURE_AND_AUDIT.md` |
| **P5.2** | API Readiness, Redis Throttling, Worker Isolation, Next.js Headers | **PASS (Local Code)** | `LEARNOVA_P5_2_HARDENING_REPORT.md` (`918/918` tests) |
| **P5.3** | Real PostgreSQL 16 Migration & Multi-Session Concurrency Gate | **READY FOR CI / BLOCKED Locally** | `verify-migrations.mjs`, `postgres-concurrency-gate.mjs`, `db-schema-drift.yml` (`122/122` PGlite); requires networked CI runner push/run |
| **P5.4** | Object Storage, Signed Uploads/Downloads, Malware Gate & CDN | **PASS (Local Adapter)** / **BLOCKED (Cloud R2 & ClamAV)** | `storage.adapter.ts` (`PUT`+`GET` SigV4, TTL `[60,900]s`, `CLEAN` gate, `STORAGE_REQUIRED=true` fail-closed), `p54-storage-hardening.spec.ts` |
| **P5.5** | Networking, DNS, TLS, HSTS/CSP, Secrets & Environment Isolation | **CONFIGURED / BLOCKED (Cloud & Domain)** | `env-validation.ts`, `headers.mjs` (Report-Only CSP, prod HTTPS HSTS w/o preload), `.env.staging.template` |
| **P5.6** | Queues & Durable Background Processing | **PARTIAL (Webhook Worker Ready)** / **PLANNED (Generic Outbox)** | `WebhookInboxWorkerService` (`APP_MODE=worker`, `015` `SKIP LOCKED`, bounded drain, DLQ); `email_outbox` & media retry table deferred to staging activation |
| **P5.7** | Monitoring, Backups, PITR, DR Runbook & Rollback | **DOCUMENTED / BLOCKED (Hosted Env)** | `/health`, `/health/live`, `/health/ready`, `SentryTelemetryAdapter` PII scrubbing, DR Runbook (Section 4) |
| **P5.8** | Load, Reliability & Cloud Acceptance | **MODELED (Hypothetical)** / **NOT RUN (Cloud)** | Capacity model (Section 5); live k6 load tests require authorized staging cluster |

---

## 2. Public Web Deployment Architecture (Option B Target)

```text
  [ Global Users (Web / Mobile PWA / Capacitor) ]
                        |
                        v
     [ Cloudflare Edge — DNS, TLS 1.3 Strict, WAF, DDoS ]
           |                                  |
           v                                  v
  [ Vercel Pro — Next.js 15 ]        [ Railway / Fly.io — NestJS API ]
  - Domain: learnova.<domain>        - Domain: api.<domain>
  - SSR + App Router + 10 Locales    - apps/api/Dockerfile (node:22-alpine, USER node)
  - Security headers (headers.mjs)   - APP_MODE=api, /health + /health/ready
  - NEXT_PUBLIC_ENABLE_DEMO_MODE=false
           |                                  |
           |      +---------------------------+-------------------------+
           |      |                           |                         |
           v      v                           v                         v
  [ Supabase Postgres 16 ]          [ Upstash Redis ]        [ Dedicated Worker ]
  - Region: ap-south-1              - Distributed throttle   - Same API image
  - Migrations 001..017             - FAIL_CLOSED=true       - APP_MODE=worker
  - PITR + RLS + Supavisor                                   - ENABLE_WEBHOOK_WORKER=true
           |                                                            |
           +------------------------+-----------------------------------+
                                    |
        +---------------------------+-----------------------------+
        v                           v                             v
  [ Cloudflare R2 ]         [ ClamAV Private Worker ]     [ Resend / Sentry / Gemini ]
  - Private buckets         - MALWARE_SCANNER_URL         - Transactional email
  - SigV4 PUT/GET [60-900s] - Fail-closed SCAN_ERROR      - Scrubbed telemetry
  - CLEAN-only download                                   - Local AI fallback
```

### Provider Comparison & Monthly Cost Estimates *(Hypothetical Q4 2026 Self-Serve Tiers — Assumptions Only)*

| Tier / Stack | Small Launch (~100 CCU) | Growing Pilot (~1,000 CCU) | Larger Usage (~10,000 CCU) |
| :--- | :---: | :---: | :---: |
| **Option A (Recommended — Managed Hybrid):** Cloudflare + Vercel + Railway/Fly + Supabase + R2 + Upstash + Resend + Sentry | **~$36 – $56 / mo** | **~$211 / mo** | **~$825 – $1,070 / mo** |
| **Option B (Consolidated AWS):** CloudFront/WAF + ECS Fargate (Web & API) + RDS Multi-AZ + ElastiCache + S3 + SQS + SES + CloudWatch | **~$180 / mo** | **~$505 / mo** | **~$1,490 / mo** |

*Excludes PSP transaction fees, domain registration (~$10–$15/yr), video transcoding (Mux/Stream), and Google/Apple store fees ($25 one-time / $99 annual).*

---

## 3. Environment Variable Inventory (Names Only — Zero Secret Values)

- **Web (`apps/web`):** `NODE_ENV`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ENABLE_DEMO_MODE` (`"false"` in staging/prod), `NEXT_PUBLIC_ENABLE_HSTS` (`"true"` on HTTPS prod only), `CSP_MODE` (`"report-only"` → `"enforce"`), `NEXT_PUBLIC_MEDIA_CDN_URL`, `NEXT_PUBLIC_SENTRY_DSN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_FAIL_CLOSED`.
- **API (`apps/api` — `APP_MODE=api`):** `NODE_ENV`, `PORT`, `API_PREFIX`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED`, `RATE_LIMIT_FAIL_CLOSED`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_BUCKET_AVATARS`, `STORAGE_BUCKET_COURSES`, `STORAGE_BUCKET_SUBMISSIONS`, `STORAGE_REQUIRED`, `MALWARE_SCANNER_URL`, `MALWARE_SCANNER_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `PAYMENT_MODE`, `ACTIVE_PAYMENT_PROVIDERS`, `STRIPE_*` / `RAZORPAY_*` / `LEMON_SQUEEZY_*` (staging sandbox only until authorized).
- **Worker (`apps/api` — `APP_MODE=worker`):** Same DB/R2/Payment/Redis keys + `ENABLE_WEBHOOK_WORKER=true`, `WEBHOOK_WORKER_POLL_MS=10000`, `WORKER_SHUTDOWN_TIMEOUT_MS=10000`.

---

## 4. P5.7 Disaster Recovery Runbook, Backups & Rollback Procedures

- **Targets (Assumptions — Untested on Live Cloud):**
  - **RPO:** `< 5 minutes` (continuous WAL archiving / Supabase PITR add-on).
  - **RTO:** `< 30 minutes` (PITR restore or promoted standby + container/Vercel cutover).
- **Backup Schedule:**
  1. Continuous PITR (7-day minimum on Pro, 30-day on Team).
  2. Nightly encrypted `pg_dump --format=custom` offsite dump to separate-region private bucket (30-day retention).
  3. Monthly restore drill into an isolated scratch project verifying table counts (`creator_ledger_entries`, `payment_webhook_events`, `guardian_consents`, `profiles`) and running `verify-migrations.mjs` invariants.
- **Alert Rules:**
  - `/health/ready` returns `503` for `> 2` consecutive checks (Page / SEV-1).
  - API 5xx error rate `> 1%` over `5 min` (SEV-2).
  - `payment_webhook_events.status = 'DEAD_LETTERED'` count `> 0` (Financial Ops alert).
  - Malware scanner `SCAN_ERROR` rate spikes or `INFECTED` detections (Safety alert).
  - Backup job failure or restore-drill overdue `> 35 days`.
- **Deployment Rollback Protocol:**
  1. **Web (Vercel):** Instant atomic pointer rollback to previous immutable deployment.
  2. **API / Worker (Railway / Fly / ECS):** Roll back container image tag; verify `/health` and `/health/ready` return `200 OK`.
  3. **Database:** Forward-compatible expand/contract migrations preferred. For `011`–`017`, paired `*_rollback.sql` scripts exist; for `001`–`010` or destructive data corruption, restore from pre-migration PITR timestamp.

---

## 5. P5.8 Modeled Capacity Plan *(Hypothetical — Not Load-Tested)*

| Metric | 100 CCU | 1,000 CCU | 10,000 CCU |
| :--- | :---: | :---: | :---: |
| Peak API RPS | 25–50 req/s | 250–500 req/s | 2,500–5,000 req/s |
| API Replicas (1 vCPU / 1–2 GB) | 1–2 | 3–4 | 10–20 |
| Active DB Connections (Supavisor) | 10–20 | 40–80 | 150–300+ |
| Storage Footprint | ~20 GB | ~150 GB | ~1.5 TB+ |
| Monthly Media Egress (R2 = $0) | ~50 GB | ~500 GB | ~5 TB+ |

---

## 6. Post-Deployment Smoke Test Checklist (After Authorized Staging/Prod Deploy)
1. `GET /health` (`200`), `GET /health/live` (`200`), `GET /health/ready` (`200` with `database.status=ok`).
2. `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` confirmed (no demo banner, no demo bypass cookie).
3. Security headers verified (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy-Report-Only`, HSTS on HTTPS prod).
4. Auth signup/login/logout/recovery flow + `GET /api/v1/auth/me` verified.
5. `R2` upload + `PENDING_SCAN` download block + `CLEAN` signed `GET` download verified.
6. Child/teen/adult DM matrix & guardian consent redemption/revocation verified against live Supabase Auth/RLS.
7. All 10 locales & Arabic RTL (`dir="rtl"`) smoke-checked in Chromium with Noto fonts.

---

## 7. Consolidated External Authorization Register

| # | Authorization / Action Required | Why Needed | Owner | Technical State Ready |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Authorize Git commit + push to run `.github/workflows/db-schema-drift.yml` | Execute real PostgreSQL 16 P5.3 concurrency gate on GitHub Actions | Repository Owner | Workflow & scripts complete & locally verified |
| 2 | Create cloud accounts & billing (Supabase, Cloudflare, Vercel, Railway/Fly, Upstash, Resend, Sentry, Gemini) | Provision staging & prod infrastructure (P5.4–P5.7) | Adult / Company Owner | Templates, Dockerfiles, & adapters complete |
| 3 | Purchase domain + configure DNS/TLS/SPF/DKIM | Public HTTPS website & transactional emails | Adult / Company Owner | Security headers, HSTS & CORS ready |
| 4 | Legal & child-safety sign-off (COPPA, GDPR-K, UK AADC, DPDP) | Certify real-minor launch & retention schedules | Legal Counsel | Technical P3 controls complete locally |
| 5 | Native-speaker editorial review (9 non-English catalogs) | Remove `'provisional'` flags from P4 dictionaries | Language Reviewers | 28 namespaces × 10 locales at 100% key parity |
| 6 | PSP underwriting & KYC onboarding (Stripe Connect / RazorpayX / Lemon Squeezy) | Enable real payments/payouts (`can_receive_payouts` stays `false` until complete) | Adult / Company Owner | Sandbox/simulation & fail-closed ledger complete |
| 7 | Apple Developer ($99/yr) & Google Play ($25) accounts | Mobile app signing, TestFlight, and store submission | Adult / Company Owner | Mobile architecture plan ready (`LEARNOVA_MOBILE_APP_RELEASE_PLAN.md`) |
