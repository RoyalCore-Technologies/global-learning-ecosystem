# LEARNOVA — STAGING DEPLOYMENT PREPARATION & OPERATIONAL BLUEPRINT
**Document:** `docs/launch/LEARNOVA_STAGING_PREPARATION.md`  
**Phase:** F.2 Release Evidence Closure  
**Status:** READY FOR STAGING PROVISIONING  
**Security Classification:** Operational Internal  
**Target Environments:** Staging (`staging.learnova.internal`) & Production Ready

---

## 1. ARCHITECTURE & SERVICE DEPENDENCY TOPOLOGY

```
                        [ Internet / Client Devices ]
                                     |
                                     v
                        [ Cloudflare Edge / WAF ]
                   (DDoS Protection, SSL, Static CDN)
                                     |
             +-----------------------+-----------------------+
             |                                               |
             v                                               v
    [ Next.js 14 Web App ]                         [ NestJS API Gateway ]
    - Port: 3000                                   - Port: 4000
    - App Router (SSR + Static)                    - REST + WebSocket Gateway
    - Demo Isolation Layer                         - Child Safety Officer Guard
    - PWA & Client i18n                            - Monetization Resilience Engine
             |                                               |
             +-----------------------+-----------------------+
                                     |
             +-----------------------+-----------------------+
             |                       |                       |
             v                       v                       v
   [ Supabase PostgreSQL ]     [ Redis Cache ]      [ Cloudflare R2 / S3 ]
   - RLS Multi-Tenant          - Session Cache      - Course Video Assets
   - 13 Structured Migrations  - Rate Limiter       - User Avatars
   - pgvector Semantic Search  - Message Pub/Sub    - Audit Snapshots
             |                       |
             +-----------+-----------+
                         |
             +-----------+-----------+
             |                       |
             v                       v
    [ Gemini 1.5 Pro AI ]    [ Stripe Billing API ]
    - Socratic Tutoring      - Webhook Verification
    - Local Academic Engine  - Checkout Sessions
      Fallback               - Subscription States
```

---

## 2. ENVIRONMENT VARIABLE INVENTORY (SANITIZED)

All staging environment variables are strictly categorized. No actual private credentials, passwords, or production API keys are included in repository code.

### 2.1 Next.js Frontend (`apps/web/.env.staging`)

```bash
# Frontend Core & Routing
NODE_ENV=production
NEXT_PUBLIC_APP_URL=https://staging.learnova.internal
NEXT_PUBLIC_API_URL=https://staging-api.learnova.internal

# Supabase Auth & Public Client (SSR)
NEXT_PUBLIC_SUPABASE_URL=https://project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.sanitized_anon_key

# Demo & Kill-Switch Feature Flags
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_AI_ASSISTANT=true
NEXT_PUBLIC_ENABLE_REGISTRATION=true
NEXT_PUBLIC_ENABLE_COMMUNITY_CREATION=true

# Stripe Public Key
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_sanitized_staging_key

# Observability
NEXT_PUBLIC_SENTRY_DSN=https://sanitized_public_key@o000000.ingest.sentry.io/0000000
```

### 2.2 NestJS Backend API (`apps/api/.env.staging`)

```bash
# Server Core
PORT=4000
NODE_ENV=production
CORS_ORIGIN=https://staging.learnova.internal

# Supabase Database & Service Role
DATABASE_URL=postgresql://postgres.project-id:sanitized_db_password@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true
SUPABASE_URL=https://project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.sanitized_service_role_key
SUPABASE_JWT_SECRET=sanitized_jwt_secret_min_32_chars

# Redis Cache & Rate Limiting
REDIS_URL=redis://default:sanitized_redis_password@staging-redis.learnova.internal:6379

# Google Gemini AI Provider
GEMINI_API_KEY=sanitized_gemini_api_key
AI_FALLBACK_TO_LOCAL=true

# Stripe Monetization & Webhooks
STRIPE_SECRET_KEY=sk_test_sanitized_stripe_secret
STRIPE_WEBHOOK_SECRET=whsec_sanitized_webhook_secret

# Storage (Cloudflare R2 / AWS S3 Compatible)
STORAGE_ENDPOINT=https://account-id.r2.cloudflarestorage.com
STORAGE_ACCESS_KEY_ID=sanitized_storage_access_key
STORAGE_SECRET_ACCESS_KEY=sanitized_storage_secret_key
STORAGE_BUCKET_NAME=learnova-staging-media

# Child Safety & Compliance
CHILD_SAFETY_OFFICER_EMAILS=safety-staging@learnova.internal
MODERATION_AUDIT_LOG_ENABLED=true
```

---

## 3. DATABASE MIGRATION INVENTORY & EXECUTION CHECKLIST

Database migrations located under `packages/db/migrations/` must be applied in sequential order. Each migration has been verified for idempotency and transaction safety.

| Sequence | Migration File | Description | Rollback Script Available |
| :---: | :--- | :--- | :---: |
| **01** | `001_role_security_policy.sql` | Establishes role enums (`STUDENT`, `EDUCATOR`, `GUARDIAN`, `ADMIN`), RLS base functions. | Yes |
| **02** | `002_learnova_master_schema.sql` | Core schema: `profiles`, `courses`, `modules`, `enrollments`, `certificates`. | Yes |
| **03** | `003_storage_buckets.sql` | Storage bucket policies for user avatars, course media, and student submissions. | Yes |
| **04** | `004_social_foundation.sql` | Social schema: `posts`, `comments`, `upvotes`, `tags`, citations. | Yes |
| **05** | `005_learning_foundation.sql` | Learning foundation: quizzes, question banks, progress checkpoints. | Yes |
| **06** | `006_creator_community.sql` | Guilds & communities: `communities`, `channels`, `members`, creator analytics. | Yes |
| **07** | `007_ai_learning_foundation.sql` | AI study sessions, Socratic dialogue memory, question answering logs. | Yes |
| **08** | `008_adaptive_learning.sql` | Knowledge graph, prerequisite mappings, adaptive mastery tracking. | Yes |
| **09** | `009_ai_safety_and_localization.sql` | Prompt safety bounds, localized content indices, NCERT syllabus alignment. | Yes |
| **10** | `010_monetization_webhooks.sql` | Stripe invoice tracking, idempotent webhook logs, subscription states. | Yes |
| **11** | `011_child_safety_and_privacy.sql` | COPPA/DPDP guardian consent records, minor restrictions, forensic audit log. | `011_..._rollback.sql` |
| **12** | `012_global_localization.sql` | Multilingual taxonomy, RTL support metadata, 10-language translations. | `012_..._rollback.sql` |
| **13** | `013_monetization_inbox_hardening.sql`| Webhook inbox table, dead-letter queue, replay protection, retry backoff. | `013_..._rollback.sql` |

### Migration Execution Procedure
```bash
# 1. Connect to Staging Database via Supabase CLI or psql
supabase db push --dry-run
# 2. Execute migrations inside a single controlled maintenance window
supabase db push
# 3. Verify migration completion and table invariants
psql "$DATABASE_URL" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
```

---

## 4. CI/CD WORKFLOW TEMPLATE (`.github/workflows/staging.yml`)

The staging pipeline automates quality gate enforcement before any deployment:

```yaml
name: Learnova Staging CI/CD Pipeline

on:
  push:
    branches:
      - main
      - staging

jobs:
  quality-gate:
    name: Lint, Typecheck & Test
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js & pnpm
        uses: pnpm/action-setup@v3
        with:
          version: 9

      - name: Install Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'pnpm'

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile

      - name: Execute Monorepo Tests (744 tests)
        run: pnpm test

      - name: Production Web Build
        run: pnpm --filter @platform/web build
        env:
          NEXT_PUBLIC_ENABLE_DEMO_MODE: "false"

  staging-deploy:
    name: Deploy to Staging Cluster
    needs: quality-gate
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/staging' || github.ref == 'refs/heads/main'
    steps:
      - name: Deploy Frontend to Staging
        run: echo "Deploying Next.js container to staging infrastructure..."

      - name: Deploy API Gateway to Staging
        run: echo "Deploying NestJS API service to staging cluster..."

      - name: Execute Staging Smoke Tests
        run: |
          curl --fail --retry 3 https://staging.learnova.internal/api/health
          curl --fail --retry 3 https://staging-api.learnova.internal/health
```

---

## 5. STAGING SMOKE-TEST SPECIFICATION

Immediately following deployment to staging, the automated smoke script executes the following checks:

| Check Target | Method | Expected Output | Criticality |
| :--- | :--- | :--- | :--- |
| **Web Frontend Uptime** | `GET https://staging.learnova.internal/` | HTTP 200, `<title>Learnova` in DOM | Blocking |
| **API Health Check** | `GET https://staging-api.learnova.internal/health` | HTTP 200, `{"status":"ok","db":"connected"}` | Blocking |
| **Web Manifest** | `GET https://staging.learnova.internal/manifest.webmanifest`| HTTP 200, `application/manifest+json` | Non-blocking |
| **Data Export Guard** | `GET https://staging.learnova.internal/api/user/export` (no auth) | HTTP 401 Unauthorized | Blocking |
| **Public Course Catalog** | `GET https://staging.learnova.internal/courses` | HTTP 200, course cards rendered | Blocking |

---

## 6. BACKUP, DISASTER RECOVERY & ROLLBACK PLAN

### 6.1 Recovery Objectives
- **RPO (Recovery Point Objective):** < 15 minutes (Continuous Point-in-Time Recovery via Supabase WAL-G).
- **RTO (Recovery Time Objective):** < 1 hour for complete database and application restoration.

### 6.2 Rollback Procedure
If a migration failure, fatal bug, or critical security regression is detected during staging verification:
1. **Traffic Diversion:** Divert ingress traffic at Cloudflare WAF to the static maintenance page.
2. **Database Rollback:** Execute corresponding rollback script (e.g., `psql "$DATABASE_URL" -f packages/db/migrations/013_monetization_inbox_hardening_rollback.sql`).
3. **Container Rollback:** Revert container tag in deployment manifests to the previous verified commit SHA (`git rev-parse HEAD~1`).
4. **Health Probe:** Run the automated smoke-test suite until all endpoints return HTTP 200.
5. **Traffic Resumption:** Re-enable routing in Cloudflare WAF.

---

## 7. ESTIMATED MONTHLY INFRASTRUCTURE BUDGET

| Component | Staging Tier Cost (USD) | Production Tier Cost (USD) | Provider |
| :--- | :--- | :--- | :--- |
| **Frontend / App Hosting** | $20 / mo (Standard Serverless/Container) | $150 / mo (Pro Plan / Autoscaling) | Vercel / Railway / Fly |
| **NestJS API Gateway** | $15 / mo (1 vCPU, 2GB RAM) | $80 / mo (HA 2-node cluster) | AWS ECS / Fly / Render |
| **Supabase PostgreSQL** | $25 / mo (Pro Tier with PITR) | $100 / mo (Large Compute + IOPS) | Supabase Cloud |
| **Redis Cache** | $10 / mo (256MB instance) | $40 / mo (HA Redis cluster) | Upstash / Redis Cloud |
| **Media Storage & CDN** | $5 / mo (Cloudflare R2, 100GB) | $35 / mo (Cloudflare R2, 1TB) | Cloudflare |
| **AI LLM Inference** | $30 / mo (Gemini 1.5 Flash / Pro) | $250 / mo (Volume Socratic Tutoring)| Google Cloud Gemini API |
| **Monitoring & Sentry** | $0 / mo (Free Developer Tier) | $26 / mo (Team Tier, alerts) | Sentry.io |
| **Total Estimated Budget** | **~$105 / month** | **~$681 / month** | — |
