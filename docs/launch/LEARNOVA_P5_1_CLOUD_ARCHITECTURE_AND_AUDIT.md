# Learnova — P5.1 Global Cloud Architecture, Infrastructure Audit & Provider Selection

**Milestone:** P5.1 — Infrastructure Audit & Target Cloud Architecture  
**Status:** Planning & Architecture Complete (Zero External Provisioning Executed)  
**Date:** December 10, 2026  
**Repository Baseline:** `main` @ `04fd7517fb6e7556fd02fa5ded039da18b51fb10`  

> **Scope & Non-Activation Notice:** This document is an independent local audit and target architecture specification. No cloud resources, hosted databases, payment providers, DNS records, or external credentials were provisioned, migrated, or activated during P5.1.

---

## 1. Executive Summary & Audit Findings

Inspecting the actual codebase (`apps/web`, `apps/api`, `packages/db`, `.github/workflows`, and `docs/`) rather than relying solely on prior planning documents reveals strong local security/domain foundations alongside several **architecture-to-code gaps** that P5.2–P5.8 must close before staging or production cutover:

1. **Database Transport vs. Documentation Drift:** `docs/production-architecture.md` assumes direct PostgreSQL connection strings (`Port 6543` Supavisor / `Port 5432` Session), whereas `apps/api/src/database/database.service.ts` currently communicates exclusively via `@supabase/supabase-js` over HTTPS/PostgREST (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and ignores `DATABASE_URL`.
2. **Distributed Rate Limiting Gap:** `apps/web/app/api/user/export/rate-limiter.ts` implements `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` via HTTP REST (`upstash-rest` with memory fallback), whereas `apps/api/src/app.module.ts` configures `@nestjs/throttler` strictly in-memory (`120 req/60s` per IP per process). Scaling `apps/api` to multiple replicas requires a shared Redis throttler store.
3. **Worker Execution Model:** `bullmq` and `ioredis` are not installed in `apps/api`. Instead, `WebhookInboxWorkerService` (`apps/api/src/monetization/webhook-inbox-worker.service.ts`) runs an in-process `setInterval` poller (when `ENABLE_WEBHOOK_WORKER=true` and `NODE_ENV !== 'test'`) backed by atomic PostgreSQL RPC lease claims (`claim_pending_webhook_events` in migration `015`).
4. **Shallow Health Probe:** `apps/api/src/health/health.service.ts` returns static process uptime and `process.memoryUsage()` (`200 OK`) without verifying Supabase/PostgreSQL reachability. A separate readiness probe (`/health/ready`) is missing.
5. **Security Headers & Image Domains:** `apps/web/middleware.ts` enforces Supabase SSR `getUser()` session validation and fail-closed `503` when unconfigured in production, but neither `middleware.ts` nor `apps/web/next.config.mjs` injects CSP, HSTS, `X-Frame-Options`, or `images.remotePatterns` for R2/Supabase media delivery.
6. **Migration Count Drift:** Existing staging docs (`docs/launch/LEARNOVA_STAGING_ARCHITECTURE.md`) still cite `13` migrations (`001`–`013`), whereas `packages/db/migrations/` now contains `17` forward migrations (`001`–`017`, `46` `ENABLE ROW LEVEL SECURITY` statements) plus rollback scripts for `011`–`017`.

---

## 2. Complete Infrastructure Inventory & Readiness Classification

Status legend:
- **Implemented locally**: Code/config exists and is verified locally with unit, PGlite, or Playwright tests.
- **Configured but not provisioned**: Templates/adapters/workflows exist, awaiting cloud accounts, keys, or secrets.
- **Partially implemented**: Local primitives exist, but production multi-instance/cloud wiring is incomplete.
- **Missing**: Required operational/cloud capability does not yet exist in code or CI.
- **Externally blocked**: Requires adult/corporate account ownership, legal sign-off, or paid vendor onboarding.

| Component | Actual Implementation Evidence | Classification | Gap / Required Action |
| :--- | :--- | :--- | :--- |
| **Next.js 15 Frontend** | `apps/web` (Next `15.5.29`, React 19, App Router, 10-locale i18n, `/backend-api/*` rewrite in `next.config.mjs`) | **Implemented locally** | Add `images.remotePatterns`, security headers (`CSP`, `HSTS`, `X-Frame-Options`), and Vercel/Edge adapter config |
| **NestJS 11 API** | `apps/api` (NestJS 11, multi-stage `node:22-alpine` Dockerfile, `node:node` non-root, graceful shutdown, `ValidationPipe` whitelist) | **Implemented locally** | Add `/health/ready` DB/dependency probe and distributed Redis throttler store |
| **Auth & JWT Validation** | Supabase SSR (`@supabase/ssr` `getUser()` in `middleware.ts`) + NestJS `JwtStrategy` (`jwks-rsa` + `SUPABASE_JWT_SECRET`) | **Configured but not provisioned** | Provision Supabase Auth project, Google/OAuth redirect URLs, and production `JWT` / JWKS endpoints |
| **PostgreSQL & Migrations** | `packages/db/migrations/001`–`017` (`46` RLS enables, `SECURITY DEFINER` RPCs with pinned `search_path`, rollback `011`–`017`) | **Implemented locally** *(PGlite)* / **Configured but not provisioned** *(Hosted)* | Provision Supabase Postgres, run `001`–`017` cleanly, execute multi-session `READ COMMITTED` concurrency suite |
| **Object Storage & Signed URLs** | `R2StorageAdapter` in `apps/api/src/adapters/storage.adapter.ts` (AWS SigV4 presigned URLs via Node `crypto`, MIME/size checks) | **Configured but not provisioned** | Provision Cloudflare R2 buckets (`avatars`, `courses`, `submissions`), CORS rules, and private download signing |
| **Malware Scanning** | `HttpMalwareScannerAdapter` (`malware-scanner.ts`, fail-closed to `SCAN_ERROR`, blocks download unless `CLEAN`) | **Partially implemented** | Deploy external ClamAV/cloud scanner microservice (`MALWARE_SCANNER_URL`) and bucket quarantine lifecycle |
| **Webhook Processing Worker** | `WebhookInboxWorkerService` (`setInterval` poller + `claim_pending_webhook_events` RPC, bounded exponential backoff + DLQ) | **Partially implemented** | Separate dedicated worker entrypoint/process from web API replicas for clean autoscaling and isolation |
| **Ledger Reconciliation & Payouts** | `LedgerReconciliationService`, `ManualAdjustmentService` (dual-admin RPC fail-closed), `PayoutService` + `SimulatedPayoutProvider` | **Implemented locally** *(Simulated)* / **Externally blocked** *(Real Payouts)* | Keep `can_receive_payouts=false` until Stripe Connect / RazorpayX legal/KYC onboarding & adult approvals |
| **Background Queues (Emails, Notifications, Cleanup)** | `EmailAdapter` (`ResendEmailAdapter` REST v1 + `LocalMockEmailAdapter`); no durable generic job queue (`bullmq` not installed) | **Missing** *(Generic durable queue)* | Add durable queue (Postgres-backed job table / pg-boss or BullMQ + Redis) for email retries, media, and retention cleanup |
| **AI Tutoring Engine** | `AcademicAiProvider` (Google Gemini REST + `systemInstruction` isolation + local academic fallback) | **Configured but not provisioned** | Provision `GEMINI_API_KEY`, enforce per-user Redis token quotas, monitor upstream latency |
| **Search & Indexing** | PostgreSQL `ilike`/Unicode sanitized search in `posts`, `communities`, `channels`, `courses`; `pgvector` planned in `007` | **Implemented locally** *(Basic SQL)* | Add GIN trigram (`pg_trgm`) + `pgvector` HNSW indexes as dataset scales past 100k rows |
| **Cache & Distributed Rate Limiting** | Export route uses `UPSTASH_REDIS_REST_*`; API `ThrottlerModule` is in-memory only | **Partially implemented** | Wire NestJS `ThrottlerStorageRedisService` + session/entitlement cache to managed Redis / Upstash |
| **Edge CDN, WAF, DNS & TLS** | Referenced in `.env.staging.template` & `docs/production-architecture.md`; no IaC/Terraform or `vercel.json` in repo | **Missing** *(Provisioning/IaC)* | Register domain, configure Cloudflare DNS/WAF/TLS 1.3 Strict, Vercel custom domain, API TLS ingress |
| **Telemetry & Error Tracking** | `SentryTelemetryAdapter` (`telemetry.adapter.ts`, PII/secret scrubbing); no structured JSON log shipper or APM dashboards | **Partially implemented** | Configure Sentry projects/alerts, structured JSON logging (`pino`), uptime monitors, and backup alerts |
| **CI/CD & Container Builds** | `.github/workflows/staging.yml` (lint, test, build, staging Playwright w/ Noto fonts) & `api-container.yml` (Docker build + `/health` smoke) | **Implemented locally** *(Validation)* / **Configured but not provisioned** *(Deploy)* | Add container registry push (`GHCR`), automated migration verification job, and staging deploy targets |

---

## 3. Database Architecture & Migration Plan

### 3.1 Current Schema & Security Assessment
- **Migration Sequence (`001`–`017`):**
  - `001`–`010`: Core RBAC (`prevent_unauthorized_role_assignment`), master social/learning/messaging/notification/monetization tables, storage bucket definitions, AI learning/safety/localization, and initial webhook ledger tables.
  - `011`–`017`: Child safety/privacy (`011`), global localization (`012`), webhook inbox hardening (`013`), creator verification & append-only ledger (`014`), webhook worker leases & dual-control adjustments (`015`), payout reservation/state-machine (`016`), and trust/safety/messaging matrix hardening (`017`). Rollback scripts exist for `011`–`017`.
- **RLS & `SECURITY DEFINER` Boundary:**
  - `46` `ENABLE ROW LEVEL SECURITY` statements across public tables.
  - Critical mutations (`process_monetization_webhook`, `record_creator_ledger_entry`, `claim_pending_webhook_events`, `approve_creator_ledger_adjustment`, `reserve_creator_payout_request`, `transition_creator_payout_request`, `redeem_guardian_consent_token`, `revoke_guardian_consent`, `can_send_direct_message_internal`) are encapsulated in `SECURITY DEFINER` PostgreSQL functions with pinned `SET search_path = public, pg_temp;` (or `public, auth, pg_temp;`) and restricted `EXECUTE` grants.
- **Connection Pattern Assessment:**
  - `apps/api` currently uses `@supabase/supabase-js` (PostgREST over HTTPS), which delegates pooling to Supabase's API gateway/Supavisor automatically—eliminating direct TCP connection exhaustion during serverless or multi-replica spikes, while keeping transactional logic atomic inside PostgreSQL RPCs.
  - Direct PostgreSQL TCP connections (`Port 5432` session mode) remain required for schema migrations (`psql` / Supabase CLI), advisory locks, `pg_dump` backups, and future `pg-boss` / `pg` pool workers.

### 3.2 Staging & Production Database Operations Plan
1. **Migration Order & Locking:**
   - Execute `001` through `017` sequentially in a dedicated staging Supabase project via direct session endpoint (`Port 5432`, `sslmode=verify-full`) wrapped in a migration ledger table (`schema_migrations`) and `pg_advisory_lock`.
   - Maintain paired `*_rollback.sql` scripts for every migration (`018+` onwards); for `001`–`010` (which lack rollback SQL), rely on pre-migration PITR checkpoints and logical snapshots.
2. **Schema-Drift Detection:**
   - Add a CI check (`supabase db diff` or `pg_dump --schema-only` comparison against a clean PGlite/Docker Postgres build from `001`–`017`) before every staging or production deploy.
3. **Backup Schedule, RPO/RTO & Restore-Test Plan:**
   - **PITR:** Continuous WAL archiving (Supabase Pro/Team PITR add-on) targeting **RPO < 5 minutes**.
   - **Offsite Nightly Logical Backups:** Encrypted `pg_dump --format=custom` nightly to a separate-region private object bucket (30-day retention).
   - **RTO Target:** **< 30 minutes** for automated replica failover or PITR restore into a fresh project.
   - **Restore Drill Cadence:** Monthly automated restore of staging/production snapshot into an isolated scratch database, validating row counts across `creator_ledger_entries`, `webhook_events`, `profiles`, and `guardian_consents`, plus running `schema.spec.ts` integrity checks.
4. **Connection-Pool Sizing Methodology:**
   - Keep `apps/api` stateless PostgREST requests via Supabase gateway/Supavisor Transaction Pool (`Port 6543`) for reads/RPCs.
   - Reserve direct/session pool budget (`max_connections` on 2 vCPU / 4 GB DB ≈ `90–120` connections) as: `15` Supabase internal/Auth + `10` Worker/Cron pool + `10` Migration/Admin headroom + remaining capacity via Supavisor transaction pooling (`default_pool_size = 25–40`).
5. **Mandatory Real PostgreSQL Concurrency Acceptance Gate (P5.2/P5.3):**
   - PGlite is single-session WASM. Before staging sign-off, execute a two-session `READ COMMITTED` PostgreSQL test harness validating:
     - Concurrent `reserve_creator_payout_request` calls cannot double-reserve available funds or produce negative balances.
     - Concurrent `claim_pending_webhook_events` workers never double-claim the same `inbox_id` or violate per-`ordering_key` FIFO sequencing.
     - Concurrent `transition_creator_payout_request` cancellations/failures post reversals at most once.

---

## 4. Cloud Compute Architecture Recommendation

### Workload-Specific Hosting Evaluation

| Workload | Recommended Platform | Alternative Considered | Rationale |
| :--- | :--- | :--- | :--- |
| **Next.js 15 Web (`apps/web`)** | **Vercel (Pro)** | CloudFront + ECS Fargate / Cloudflare Pages | Native Next.js 15 App Router SSR, Edge Middleware (`middleware.ts`), ISR, automatic global CDN caching, zero-downtime atomic rollbacks, and instant preview deployments. |
| **NestJS API (`apps/api`)** | **Railway or Fly.io** *(Starter/Pilot)* → **AWS ECS Fargate / GCP Cloud Run** *(Scale)* | Vercel Serverless Functions | NestJS (`rawBody: true` webhooks, Swagger, `app.enableShutdownHooks()`, persistent `jwks-rsa` cache) thrives on long-lived containers with zero cold starts. `apps/api/Dockerfile` is already production-ready (`node:22-alpine`, non-root). |
| **Background Worker & Scheduled Jobs** | **Dedicated Worker Container** *(same `platform-api` image, `ENABLE_WEBHOOK_WORKER=true`, HTTP server disabled or internal-only)* | In-process `setInterval` inside Web API replicas | Isolates retry bursts, reconciliation sweeps, and media scan polling from user-facing API latency; prevents N replicas from running N redundant poll timers; supports clean horizontal scaling via `SKIP LOCKED`. |
| **Malware Scanner (`HttpMalwareScannerAdapter`)** | **Isolated Private Container (`clamav/clamav`)** | Serverless Lambda with ClamAV layers | ClamAV signature database (~300–500 MB RAM) requires warm memory; private VPC container on Railway/Fly/ECS avoids cold-start timeouts (>5s abort in `malware-scanner.ts`). |

### Key Architectural Properties
- **Network Path to PostgreSQL:** Web & API containers connect over TLS 1.3 (`https://` Supabase API + `sslmode=verify-full` for direct/pooler Postgres). Keep DB and API in the same cloud region (`ap-south-1` Mumbai initially for Indian pilot, or multi-region read replicas when expanding) to keep DB round-trips `< 5 ms`.
- **Deployment & Rollback:** API uses rolling/canary replacement gated on `/health/ready` (`HTTP 200`); Vercel performs instant atomic pointer rollback across immutable deployments.

---

## 5. Storage, CDN & Networking Design

1. **Private Object Storage (Cloudflare R2):**
   - Zero egress bandwidth costs for high-volume course PDFs, MP4s, and avatars (`learnova-{env}-avatars`, `learnova-{env}-courses`, `learnova-{env}-submissions`).
   - All buckets remain **private by default** (`Public Access Disabled`).
2. **Signed Upload/Download & Malware Gate:**
   - Uploads: `R2StorageAdapter` (`storage.adapter.ts`) validates owner ID, MIME allowlist, and size cap (`5 MB` avatars, `25 MB` submissions, `50 MB` courses) and issues short-lived (`300s`–`900s`) AWS SigV4 presigned `PUT` URLs.
   - Downloads: **Fail-closed** on `scanStatus === 'CLEAN'` (`MalwareScanService.canDownload`). Minor/student submissions (`submissions` bucket) are never served via public CDN URLs; only authorized owners/educators receive short-lived signed `GET` URLs after `CLEAN` verification.
3. **CDN, DNS, TLS & Edge WAF (Cloudflare):**
   - Cloudflare sits in front of `learnova.app` (Vercel) and `api.learnova.app` (API containers) enforcing TLS 1.3 Strict, OWASP Managed WAF rules, DDoS mitigation, and Edge Rate Limiting on `/auth/*`, `/api/v1/monetization/webhooks/*` (exempted from aggressive bot blocks, protected by HMAC signatures), and `/api/v1/ai/*`.
   - **Cache-Control Split:**
     - Public static assets & non-personalized course catalog metadata: `public, s-maxage=3600, stale-while-revalidate=86400`.
     - Safety settings, guardian portals, messages, export endpoints, and dashboards: `private, no-cache, no-store, must-revalidate` (preserving P3 child privacy).
4. **Storage Lifecycle & Retention:**
   - Quarantine/delete `INFECTED` uploads within 24h after writing audit record.
   - Purge tombstoned user avatars/submissions per documented legal retention schedule (subject to P3 legal sign-off).

---

## 6. Queues & Durable Asynchronous Workflows

All asynchronous workflows map onto a unified **PostgreSQL-first Durable Inbox / Outbox + Redis Fast-Path** architecture (avoiding premature Kafka/RabbitMQ complexity while guaranteeing transactional atomicity):

| Workflow | Trigger | Durable Backing | Retry / DLQ / Idempotency |
| :--- | :--- | :--- | :--- |
| **Payment Webhooks** | `POST /monetization/webhooks/:provider` | `webhook_events` table + `claim_pending_webhook_events` (`SKIP LOCKED`, `015`) | Signature + 300s timestamp check -> persist `RECEIVED` before `200 OK` -> 5 attempts exponential backoff (`30s`–`3600s`) -> `DEAD_LETTERED` |
| **Ledger Reconciliation** | Scheduled worker / Admin trigger | `LedgerReconciliationService` read-only scan + audit report table | Idempotent run IDs; never mutates ledger entries; flags discrepancies for dual-admin `ManualAdjustmentService` |
| **Transactional Email & Guardian Invites** | Signup, guardian consent token, safety alerts | Durable `email_outbox` table + `ResendEmailAdapter` | Idempotency key per consent token/event; retries on `429`/`5xx`; PII/tokens redacted from logs |
| **Notifications & Safety Alerts** | Comments, follows, moderation escalations | `notifications` table + worker fan-out | Deduplicated by `(recipient_id, event_key)`; P3 privacy filters mask minor sender previews |
| **Media Malware Scanning** | Post-upload completion callback | `media_objects` (`PENDING_SCAN` -> `CLEAN`/`INFECTED`/`SCAN_ERROR`) | Bounded retries on scanner timeout; fail-closed download block until `CLEAN` |
| **Scheduled Cleanup & Lease Recovery** | Cron / Worker tick | PostgreSQL RPCs (`claim_pending_webhook_events` stale lease sweep, expired consent cleanup, soft-delete purge) | Advisory lock / `SKIP LOCKED` ensures single execution across workers |

---

## 7. Security & Operations Plan

1. **Secret Management & Environment Isolation:**
   - Three strictly isolated environments: `dev` (local/PGlite), `staging` (sandbox keys, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `PAYMENT_MODE=sandbox`), `production` (live secrets, zero demo bypass).
   - Store secrets in a central vault (**Doppler** or **Infisical**) syncing to Vercel, Railway/Fly, and GitHub Actions OIDC—never committed to Git.
   - `validateProductionEnvironment()` and `validatePaymentEnvironment()` (`env-validation.ts`) fail closed at boot on placeholder strings, `sk_test_`/`rzp_test_` keys in prod, or `http://` Supabase URLs.
2. **Least-Privilege Service Accounts:**
   - `apps/web` receives only `NEXT_PUBLIC_*` + `UPSTASH_REDIS_REST_*` (never `SUPABASE_SERVICE_ROLE_KEY` in client bundles).
   - R2 tokens are bucket-scoped per environment (`learnova-staging-*` vs `learnova-prod-*`).
   - CI/CD uses least-privilege `permissions: contents: read` (already enforced in `staging.yml`) and environment-gated manual approvals for staging/production deploys.
3. **Observability, Health & Alerting:**
   - Structured JSON logs (replacing `console.log` in `main.ts`) shipped to platform log drain with `SentryTelemetryAdapter` secret/PII scrubbing (`scrubTelemetryPayload`).
   - Separate `/health` (liveness) and `/health/ready` (DB/Redis connectivity) probes.
   - Alerts: API 5xx rate `> 1%`, p95 latency `> 1000 ms`, `DEAD_LETTERED` webhook count `> 0`, failed backup/restore drill, and `SCAN_ERROR` spikes.
4. **Container & Dependency Security:**
   - Non-root `node:22-alpine` runtime (`USER node`), `.dockerignore` excluding `.env*`, `pnpm audit --prod --audit-level=high` in CI (`staging.yml`), plus Trivy container image scanning on `api-container.yml` builds.

---

## 8. Provider Comparison (Two Realistic Options)

### Option A (Recommended): Managed Hybrid Stack
*Cloudflare (Edge/WAF/R2) + Vercel (Next.js) + Railway or Fly.io (NestJS API & Worker) + Supabase (Postgres + Auth) + Upstash (Redis) + Resend + Sentry*

- **Pros:** Fastest time-to-production matching existing codebase adapters (`R2StorageAdapter`, `ResendEmailAdapter`, `SentryTelemetryAdapter`, `Upstash` export rate limiter, `apps/api/Dockerfile`); zero egress fees on R2 media; minimal DevOps overhead; clean staging-to-prod parity.
- **Cons:** Cross-vendor billing/RBAC management across 6–7 SaaS accounts; requires strict secret-sync hygiene (Doppler/Infisical) and region pinning (`ap-south-1` / `us-east-1`) to avoid cross-region DB latency.

### Option B: Consolidated Cloud-Native Stack (AWS)
*Cloudflare or AWS CloudFront/WAF + AWS ECS Fargate (Next.js & NestJS containers) + Amazon RDS PostgreSQL (Multi-AZ) + ElastiCache Redis + S3 + SQS + SES + CloudWatch*

- **Pros:** Single VPC private networking (`API -> RDS` without public internet), unified AWS IAM/Secrets Manager, strong enterprise compliance posture (SOC 2 / regional data residency locks), predictable linear scaling at high volume.
- **Cons:** Higher baseline fixed cost (NAT Gateways, ALB, RDS Multi-AZ, ElastiCache minimum nodes); higher DevOps/Terraform maintenance burden; loses built-in Next.js 15 Edge/ISR optimizations unless paired with OpenNext/CloudFront; S3 egress charges for media if not fronted by Cloudflare/CloudFront.

**Selection:** Adopt **Option A** for P5 staging and early production (low fixed cost, native fit to existing adapters and Dockerfile), with container portability (`apps/api/Dockerfile`) preserving a clean migration path to **Option B (ECS Fargate + RDS)** if enterprise compliance or regional VPC isolation demands it at scale.

---

## 9. Monthly Cost Estimates (Option A vs. Option B)

> **Pricing Disclaimer:** All figures below are **architectural estimates (USD/month)** grounded in `docs/launch/LEARNOVA_STAGING_COST_MODEL.md` and typical Q4 2026 public self-serve tiers. They are **assumptions**, not contractual quotes, and exclude third-party payment processing fees (e.g., 2.9% + $0.30) and video transcoding (Mux/Stream).

| Cost Category | Small / Validation (~100 CCU) | Medium / Pilot (~1,000 CCU) | Growing (~10,000 CCU) |
| :--- | :---: | :---: | :---: |
| **Option A: Managed Hybrid** | | | |
| Database & Auth (Supabase) | $25 *(Pro, PITR base)* | $65 *(Pro + 2-vCPU compute)* | $210–$350 *(Team/Dedicated + replica)* |
| Frontend Hosting (Vercel) | $0 *(Hobby)* / $20 *(Pro)* | $20 *(Pro)* | $65–$150 *(Pro + bandwidth/seats)* |
| API + Worker Compute (Railway/Fly) | $10 *(2 small containers)* | $45 *(API + Worker + ClamAV)* | $180–$320 *(Multi-replica HA)* |
| Storage & CDN Bandwidth (Cloudflare R2 + WAF) | $0 *(Free tiers)* | $22 *(Pro WAF + ~100GB R2, $0 egress)* | $215 *(Business WAF + ~1TB R2, $0 egress)* |
| Queues / Cache / Rate Limit (Upstash Redis) | $0 *(Free tier)* | $10 *(Pay-as-you-go)* | $50–$90 *(HA Redis)* |
| Email (Resend) + Monitoring (Sentry) | $0 *(Free tiers)* | $46 *(Resend Pro $20 + Sentry $26)* | $95–$130 *(Higher volume + APM)* |
| Offsite Encrypted Backups (S3/B2) | $1 | $3 | $15 |
| **Option A Estimated Monthly Total** | **~$36 – $56 / mo** | **~$211 / mo** | **~$825 – $1,070 / mo** |
| **Option B: AWS Consolidated** *(Assumed)* | | | |
| RDS Postgres + ElastiCache + VPC/ALB/NAT | ~$110 *(Single-AZ db.t4g.small + ALB + NAT)* | ~$280 *(Multi-AZ + cache.t4g.micro)* | ~$780 *(db.r6g.large Multi-AZ + replica)* |
| ECS Fargate (Web + API + Worker + ClamAV) | ~$45 | ~$140 | ~$420 |
| S3 + CloudFront + WAF + SQS + SES + CloudWatch | ~$25 | ~$85 | ~$290 |
| **Option B Estimated Monthly Total** | **~$180 / mo** | **~$505 / mo** | **~$1,490 / mo** |

---

## 10. Capacity Assumptions & Bottlenecks

> **Testing Caveat:** These scenarios are **hypothetical capacity projections**, not load-tested measurements.

| Metric | 100 Concurrent Users (CCU) | 1,000 CCU | 10,000 CCU |
| :--- | :--- | :--- | :--- |
| **Assumed Peak API RPS** | ~25–50 req/s | ~250–500 req/s | ~2,500–5,000 req/s |
| **Assumed DB Connections (Pooler)** | 10–20 active | 40–80 active | 150–300+ (Supavisor muxed) |
| **API Replicas (1 vCPU / 1–2 GB)** | 1–2 | 3–4 | 10–20 (autoscaled) |
| **Storage Growth (Course PDFs + Avatars)** | ~20 GB | ~150 GB | ~1.5 TB+ |
| **Monthly CDN/Media Egress** | ~50 GB | ~500 GB | ~5 TB+ |

### Primary Bottlenecks & Required Pre-Scale Measurements
1. **In-Memory `@nestjs/throttler` (`app.module.ts`):** Breaks per-IP rate limiting across `>1` API replica. *Measurement:* Verify Redis throttler latency overhead (`< 2 ms` p99).
2. **`middleware.ts` `supabase.auth.getUser()` per request:** Adds a Supabase Auth round-trip on every SSR protected route hit. *Measurement:* Measure TTFB under 500 concurrent SSR requests; verify JWKS local verification/caching where appropriate without weakening revocation checks.
3. **Search `ilike` Queries (`posts`, `communities`, `courses`):** Full-table sequential scans degrade past ~50k–100k rows. *Measurement:* Run `EXPLAIN ANALYZE` with synthetic 100k-row datasets; deploy `pg_trgm` GIN indexes.
4. **ClamAV Scanner Memory & Throughput:** Single ClamAV container saturates on concurrent 25–50 MB uploads. *Measurement:* Benchmark scan queue depth and upload-to-clean p95 latency (`< 5s` target).
5. **Multi-Session DB Lock Contention:** High-frequency payout/webhook rows under `READ COMMITTED`. *Measurement:* k6 load test + 2-session PostgreSQL lock-wait monitoring.

---

## 11. P2, P3 & P4 Continuity Verification

The target cloud architecture preserves all existing local safeguards without bypass:
- **P2 Creator & Financial Integrity:** Server-side `CreatorEligibilityService`, append-only `creator_ledger_entries` triggers, `approve_creator_ledger_adjustment` fail-closed dual-admin RPC (`015`), `reserve_creator_payout_request` / `transition_creator_payout_request` (`016`), and `SimulatedPayoutProvider` production blocks (`NODE_ENV=production`) remain intact; `can_receive_payouts` stays `false` until external KYC/PSP onboarding is completed.
- **P3 Child Safety & Privacy:** `SafetyPolicyService` fail-closed age checks (`CHILD`/`TEEN`/`ADULT`/`UNKNOWN`), `017` messaging/consent RLS & triggers, reporter confidentiality, and private (`no-store`) CDN headers protect minor/guardian routes from edge caching or public discovery leaks.
- **P4 Localization & RTL:** Next.js 15 SSR/CSR serves all 10 locales and Arabic RTL (`dir="rtl"`) cleanly through Vercel/Cloudflare, with staging CI installing `fonts-noto-core` and `fonts-noto-cjk` for Chromium visual checks and original UGC preserved untouched.

---

## 12. Ordered P5.2–P5.8 Implementation Plan

1. **P5.2 — API & Edge Hardening (Code-Only):** Add `/health/ready` DB connectivity check, wire Redis-backed `@nestjs/throttler` storage, add CSP/HSTS/security headers + R2 `images.remotePatterns` in `apps/web`, and split worker entrypoint mode (`ENABLE_WEBHOOK_WORKER`).
2. **P5.3 — Real PostgreSQL Concurrency & Drift Gate:** Provision isolated Docker/staging PostgreSQL (`001`–`017`), run multi-session `READ COMMITTED` payout/webhook concurrency tests, and verify schema-drift CI check.
3. **P5.4 — Staging Cloud Provisioning (Adult-Authorized):** Create staging Supabase (Pro + PITR), Cloudflare R2 buckets, Upstash Redis, Resend sandbox, Sentry project, and Railway/Fly + Vercel staging targets using Doppler/Infisical secrets.
4. **P5.5 — Durable Job Outbox & Malware Scanner Deployment:** Deploy private ClamAV HTTP worker (`MALWARE_SCANNER_URL`) and durable DB-backed outbox for transactional emails, notifications, and retention jobs.
5. **P5.6 — Observability, Backups & DR Drills:** Enable structured JSON logging, Sentry alerts, offsite nightly `pg_dump` backups, and execute a documented PITR restore drill.
6. **P5.7 — Performance, Load & Security Penetration Testing:** Run k6 load tests against staging (`100` -> `1,000` CCU), verify rate limits, RLS boundaries, and staging Playwright suite (`e2e/staging-acceptance.spec.ts`).
7. **P5.8 — Production Cutover Readiness Gate:** Verify legal/editorial/safeguarding sign-offs, separate production credentials, canary deploy protocol, and platform-owner launch authorization.

---

## 13. External Dependencies & Required Approvals

- **Cloud Account Ownership & Billing (Adult/Corporate Owner):** Supabase, Cloudflare, Vercel, Railway/Fly.io (or AWS), Upstash, Resend, Sentry, Google AI Studio.
- **Domain & DNS Control:** Domain registrar access and TLS/DKIM/SPF DNS verification for Resend & Cloudflare.
- **Payment & Payout Onboarding (P2 External Blockers):** Stripe Connect / RazorpayX / Lemon Squeezy merchant underwriting, tax/KYC verification (currently disabled; `SimulatedPayoutProvider` only).
- **Legal & Compliance Sign-Off (P3/P4 Blockers):** COPPA, GDPR-K, UK AADC, DPDP privacy/retention policy approval, and native-speaker human review of the 9 provisional non-English translation catalogs.
