# Learnova — Production Cloud Architecture & Deployment Specification

**Version:** 1.0.0  
**Status:** Approved for Implementation  
**Milestone:** P5 (Production Infrastructure) & P6 (Observability & Hardening)  

---

## 1. High-Level System Architecture

Learnova utilizes a modern, resilient multi-tier topology designed for high availability, zero single points of failure, deterministic rollbacks, and fail-closed security for learners and children:

1. **Edge Tier (Cloudflare)**: Anycast CDN, DDoS Shield, WAF (OWASP rules), TLS 1.3 termination, rate limiting, and intelligent routing.
2. **Frontend Tier (Vercel)**: Next.js 15 App Router on Vercel Global Edge Network with Edge Middleware for security headers, CSP nonces, and safe redirects.
3. **Application Tier (Railway)**: Containerized NestJS API instances running in an isolated private VPC as non-root (`node:node`), autoscaled based on CPU/RAM thresholds.
4. **Caching & Asynchronous Tier (Redis & BullMQ)**: Low-latency distributed cache for rate limiting, idempotency locks, session tokens, and background worker jobs.
5. **Database & Storage Tier (Supabase)**: Managed PostgreSQL 15/16 with Supavisor transaction/session poolers, continuous WAL archiving (PITR), and private S3-compatible asset storage.

---

## 2. Infrastructure Sizing & Compute Profiles

| Tier | Component | Sizing / Sku | Redundancy / HA |
|---|---|---|---|
| **Edge** | Cloudflare | Pro / Enterprise plan | Multi-region Anycast Edge |
| **Frontend** | Vercel | Pro / Team | Global Edge CDN + Serverless |
| **API** | Railway | 2x - 10x Containers (1-2 vCPU, 2-4 GB RAM) | Multi-replica rolling deploys |
| **Database** | Supabase | 4 vCPU / 8 GB RAM, 3000 IOPS NVMe SSD | Daily PITR + cross-region standby |
| **Cache** | Upstash / Redis | Redis 7.x Cluster with persistence | High availability replication |

---

## 3. Database & Supabase Production Readiness

- **Connection Modes**:
  - `Port 6543` (Supavisor Transaction Mode): Used for all stateless API requests and Next.js server components.
  - `Port 5432` (Session Mode): Used exclusively for database migrations and schema locks.
- **SSL Enforcement**: Mandatory `sslmode=verify-full` across all client and worker connections.
- **RLS & Security**: RLS enabled with default deny-all on 100% of public tables. All `SECURITY DEFINER` functions have pinned search paths (`SET search_path = public, pg_temp;`) and revoked public execution permissions.
- **Backups**: Continuous WAL archiving with 7–30 day Point-in-Time Recovery (PITR) + encrypted nightly offsite logical dumps to AWS S3.

---

## 4. Frontend & Edge Security Configuration

- **Security Headers**: HSTS Preload (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
- **Fail-Closed Redirects**: Enforced via `@platform/web/lib/security/redirect.ts`.
- **Caching Policies**:
  - Public course catalog: `public, s-maxage=3600, stale-while-revalidate=86400`
  - Learner safety dashboards & profiles: `private, no-cache, no-store, must-revalidate`

---

## 5. Backend Hosting Provider Evaluation: Railway vs Render vs Fly.io

- **Railway (Selected)**: Native Docker multi-stage execution, zero cold starts, private VPC networking, integrated Redis, and instant rolling updates with `/health` validation.
- **Render (Alternative)**: Strong PaaS primitives, but slower build times and limited custom VPC options.
- **Fly.io (Alternative)**: Excellent edge microVMs, but introduces operational overhead with WireGuard meshes and flyctl orchestration.

---

## 6. Secret Management & Classification

- **Public**: `NEXT_PUBLIC_*` (safe for browser bundles).
- **Server-Confidential**: `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`.
- **Highly Sensitive**: `STRIPE_WEBHOOK_SECRET`, `LEMON_SQUEEZY_WEBHOOK_SECRET`, `RAZORPAY_KEY_SECRET`, `APP_SIGNING_PRIVATE_KEY`, `MASTER_ENCRYPTION_KEY`.
- **Vault Integration**: Managed via **Infisical** or **Doppler** with zero-downtime dual-key rotation.

---

## 7. Multi-Gateway Payment & Creator Payout Architecture

- **Gateways**: Stripe Connect (global credit cards), Lemon Squeezy (Merchant of Record for EU/UK VAT compliance), Razorpay (India UPI/cards).
- **Idempotency**: Webhook verification verifies signatures and timestamp (< 300s window) with distributed Redis mutex locks before updating PostgreSQL ledgers.
- **Creator Escrow**: 14-day rolling escrow buffer matching student refund guarantees.

---

## 8. Staging-to-Production Deployment Protocol

1. Pre-deployment verification (`pnpm test` and `pnpm build` clean pass).
2. Database schema migrations executed with advisory locks (`pg_advisory_xact_lock`).
3. Zero-downtime canary deployment (10% -> 100%) on Railway with `/health` probe verification.
4. Frontend promotion on Vercel with instant atomic CDN cutover.
5. Automated post-deployment smoke tests.

---

## 9. Disaster Recovery & Incident Response

- **RPO**: < 5 Minutes (Continuous WAL streaming).
- **RTO**: < 30 Minutes (Replica promotion & container failover).
- **Incident Escalation**:
  - `SEV-1`: Outage or safety data breach — 15m SLA, automated war room.
  - `SEV-2`: Degraded checkout or AI engine — 30m SLA.
  - `SEV-3 / SEV-4`: Non-critical or cosmetic issues — normal sprint cycle.

---

## 10. Official Platform Roadmap Reconciliation (P1–P6)

The Learnova platform engineering milestones are officially governed by the following sequence:

- **P1 — Live Provider Payment & Webhook Credentialing**: Multi-gateway live credentialing, cryptographic webhook verification, replay prevention, and idempotency ledgers.
- **P2 — Creator Onboarding, Disbursal KYC & Secure Payouts**: Creator onboarding workflows, Stripe Connect / payment rail disbursals, tax compliance, and automated 14-day escrow settlement.
- **P3 — Age-Appropriate Design, Privacy & Child Safety Compliance**:
  - *Phase 1 (Database, Privacy & RLS Hardening)*: Database schema 011, conservative age calculation, guardian consent lifecycle, RLS policies, and privacy tombstone.
  - *Phase 2 (API Calibration, Moderation Workflows & Safety UI)*: Server-authoritative age classification, moderation escalation dashboards, and guardian management interfaces.
- **P4 — Global Localization, Multilingual AI & Regional Accessibility**: Real-time localized AI tutoring, multilingual academic safety rails, and regional accessibility.
- **P5 — Production Cloud Infrastructure, Database Migration & Scale Hardening**: Production cloud topology (Cloudflare WAF, Vercel Edge, Railway VPC, Supabase Dedicated Postgres, Upstash Redis), zero-downtime database migration pipelines, and scale hardening.
- **P6 — Global Production Launch & Operational Monitoring**: Production launch, live telemetry, synthetic health probing, 24/7 on-call escalation, and regulatory compliance auditing (COPPA/FERPA/GDPR/SOC2).
