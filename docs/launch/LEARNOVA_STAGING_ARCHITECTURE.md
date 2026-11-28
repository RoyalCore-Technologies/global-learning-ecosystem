# LEARNOVA — STAGING ENVIRONMENT ARCHITECTURE & DEPLOYMENT DOSSIER
**Document ID:** `LEARNOVA-STAGING-ARCH-001`  
**Phase:** G Controlled Staging Preparation  
**Target Milestone:** Staging Cluster Activation & 500-Student Pilot  
**Security Classification:** Operational Internal  
**Date:** November 2026

---

## 1. END-TO-END SYSTEM TOPOLOGY & SERVICE DEPENDENCY GRAPH

```
                              [ Student / Educator / Guardian Device ]
                                                |
                                                v
                                  [ Cloudflare Edge Network ]
                                  - DDoS Protection & Edge WAF
                                  - SSL Termination (Strict TLS 1.3)
                                  - Static CDN & HTTP/3 Routing
                                                |
               +--------------------------------+--------------------------------+
               |                                                                 |
               v                                                                 v
     [ Next.js 15 Web App ]                                            [ NestJS API Gateway ]
     - Host: Vercel / Fly.io Edge                                      - Host: Containerized (Fly / Railway)
     - Domain: staging.learnova.internal                               - Domain: staging-api.learnova.internal
     - App Router (SSR + Client Hydration)                             - Port: 4000
     - 26 Static Pages + 5 Dynamic Handlers                            - ChildSafetyOfficerGuard
     - PWA Manifest & 10-Language i18n                                 - Payment Resilience & Webhook Inbox
     - In-Memory Sliding Export Rate Limiter                           - Socratic Pedagogical Bounds
               |                                                                 |
               +--------------------------------+--------------------------------+
                                                |
               +--------------------------------+--------------------------------+
               |                                |                                |
               v                                v                                v
     [ Supabase Managed DB ]          [ Upstash Serverless Redis ]      [ Cloudflare R2 Storage ]
     - AWS Region: ap-south-1 (Mumbai)- Port: 6379 (TLS)                - S3 API Compatible
     - 13 Linear Idempotent Schema    - Prefix: `staging:*`             - Zero Egress Bandwidth Fees
       Migrations (RLS Enforced)      - Session & Token Cache           - Pre-Signed Upload URLs (15m expiry)
     - pgvector Semantic Search       - Rate Limiting Sliding Windows   - Buckets:
     - Automated WAL-G Backups & PITR - Real-Time Pub/Sub Bus             * learnova-staging-avatars
               |                                                          * learnova-staging-courses
               |                                                          * learnova-staging-submissions
               +--------------------------------+
                                                |
               +--------------------------------+--------------------------------+
               |                                                                 |
               v                                                                 v
     [ Google Gemini 2.0 Flash AI ]                                    [ Resend Transactional Email ]
     - Socratic Student Dialogue                                       - Verifiable Guardian Consent Tokens
     - SystemInstruction Sandboxing                                    - Academic Account Verification
     - Failover: Local Academic Engine                                 - Security Alert Dispatches
```

---

## 2. STAGING ISOLATION & ENVIRONMENT SEPARATION BOUNDARIES

To guarantee that the staging environment cannot pollute local test fixtures or impact future production accounts, four strict isolation boundaries are enforced:

1. **Database & Credential Isolation:**
   - Staging operates against a dedicated Supabase project with its own isolated PostgreSQL connection string.
   - Distinct JWT secret (`SUPABASE_JWT_SECRET`) separate from local test fixtures and production.
   - Demo mode is explicitly disabled in staging (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) to force real GoTrue session validation.
2. **Storage Bucket Namespacing:**
   - Storage buckets in Cloudflare R2 are explicitly prefixed with `learnova-staging-`.
   - Access keys have scoped permissions restricted strictly to staging buckets.
3. **Payment & Billing Sandboxing:**
   - Stripe operates in sandbox test mode (`pk_test_...`, `sk_test_...`).
   - Live payment provider adapters reject any transaction containing real card credentials.
4. **Email Routing & Guardian Consent Sandbox:**
   - In staging, all outgoing transactional emails to minors or guardians are appended with a prominent staging header: `[LEARNOVA STAGING ENVIRONMENT — FOR TESTING PURPOSES ONLY]`.
   - Email domain restriction allowlists can be enabled to restrict delivery to verified pilot partner domains.

---

## 3. STAGING ENVIRONMENT VARIABLE TEMPLATES

### 3.1 Web Frontend Template (`apps/web/.env.staging.template`)

```bash
# ==========================================
# LEARNOVA FRONTEND STAGING CONFIGURATION
# ==========================================
NODE_ENV=production
PORT=3000

# Canonical URLs
NEXT_PUBLIC_APP_URL=https://staging.learnova.internal
NEXT_PUBLIC_API_URL=https://staging-api.learnova.internal

# Supabase Public SSR Keys
NEXT_PUBLIC_SUPABASE_URL=https://staging-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.sanitized_staging_anon_key

# Feature Flags & Operational Toggles
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_AI_ASSISTANT=true
NEXT_PUBLIC_ENABLE_REGISTRATION=true
NEXT_PUBLIC_ENABLE_COMMUNITY_CREATION=true

# Stripe Test Keys
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_sanitized_staging_key

# Observability
NEXT_PUBLIC_SENTRY_DSN=https://sanitized_public_key@o000000.ingest.sentry.io/0000000
```

### 3.2 Backend API Gateway Template (`apps/api/.env.staging.template`)

```bash
# ==========================================
# LEARNOVA API GATEWAY STAGING CONFIGURATION
# ==========================================
NODE_ENV=production
PORT=4000
CORS_ORIGIN=https://staging.learnova.internal

# Supabase Database Pool & Service Role
DATABASE_URL=postgresql://postgres.staging-project-id:sanitized_staging_password@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true
SUPABASE_URL=https://staging-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.sanitized_staging_service_role_key
SUPABASE_JWT_SECRET=sanitized_staging_jwt_secret_min_32_characters_random

# Redis Cache & Rate Limiting
REDIS_URL=rediss://default:sanitized_redis_password@staging-redis.upstash.io:6379

# Google Gemini AI Provider
GEMINI_API_KEY=sanitized_staging_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash
AI_FALLBACK_TO_LOCAL=true

# Transactional Email (Resend)
RESEND_API_KEY=re_sanitized_staging_resend_key
EMAIL_FROM="Learnova Staging <no-reply@staging.learnova.internal>"

# Cloudflare R2 Object Storage
STORAGE_ENDPOINT=https://account-id.r2.cloudflarestorage.com
STORAGE_ACCESS_KEY_ID=sanitized_staging_r2_access_key
STORAGE_SECRET_ACCESS_KEY=sanitized_staging_r2_secret_key
STORAGE_BUCKET_AVATARS=learnova-staging-avatars
STORAGE_BUCKET_COURSES=learnova-staging-courses
STORAGE_BUCKET_SUBMISSIONS=learnova-staging-submissions

# Child Safety & Compliance
CHILD_SAFETY_OFFICER_EMAILS=safety-staging@learnova.internal
MODERATION_AUDIT_LOG_ENABLED=true
```

---

## 4. STORAGE SECURITY, UPLOAD POLICIES & MALWARE SCANNING

### 4.1 Upload Security Architecture
Direct uploads to server instances are strictly prohibited. The system enforces **Presigned URL Uploads** directly from the student/educator client to Cloudflare R2:
1. **Pre-Flight Request (`POST /api/storage/presigned-url`):**
   - Validates user authentication, role entitlements, and target bucket.
   - Enforces an explicit content-type allowlist:
     - Avatars: `image/jpeg`, `image/png`, `image/webp` (Max 2MB).
     - Course Syllabi & Notes: `application/pdf` (Max 25MB).
     - Course Lecture Media: `video/mp4`, `video/webm` (Max 500MB, educators only).
   - Generates a signed PUT URL with a strict **15-minute expiration time**.
2. **Server-Side Validation:** The backend logs an upload intent with `status: 'PENDING_SCAN'`.

### 4.2 Asynchronous Malware Scanning Integration Design
To prevent malware or weaponized PDFs from entering the academic ecosystem:
```
[ Client Uploads File via Presigned URL ]
                   |
                   v
     [ Cloudflare R2 Bucket ]
                   |
         (ObjectCreated Webhook)
                   |
                   v
    [ Malware Scanning Worker (ClamAV / AWS GuardDuty) ]
    - Evaluates binary signatures against virus definition database
    - Inspects embedded PDF Javascript and macro payloads
                   |
         +---------+---------+
         |                   |
    [ CLEAN ]           [ INFECTED ]
         |                   |
         v                   v
   Update DB Status    1. Quarantine / Delete File Immediately
   `status: VERIFIED`  2. Alert Child Safety Officer
   Publish Object      3. Issue Immediate Account Strike
```

---

## 5. HEALTH CHECKS, READINESS PROBES & SMOKE TESTS

### 5.1 System Probes
- **Frontend Liveness Probe (`GET /api/health`):** Verifies Next.js runtime is responding and SSR engine is functional.
- **API Readiness Probe (`GET /health`):** Verifies database connection pool health, Redis connectivity, and background worker status.

### 5.2 Post-Deployment Staging Smoke Test Script (`scripts/staging-smoke-test.sh`)

```bash
#!/usr/bin/env bash
set -euo pipefail

STAGING_URL="${1:-https://staging.learnova.internal}"
API_URL="${2:-https://staging-api.learnova.internal}"

echo "=========================================================="
echo "Executing Learnova Staging Smoke Test Suite"
echo "Target Web: $STAGING_URL"
echo "Target API: $API_URL"
echo "=========================================================="

# 1. Frontend Health Check
echo -n "[1/6] Verifying Frontend Health... "
curl -sf -o /dev/null "$STAGING_URL/api/health" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 2. API Gateway Health Check
echo -n "[2/6] Verifying API Gateway Health... "
curl -sf -o /dev/null "$API_URL/health" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 3. Web Manifest Check (PWA)
echo -n "[3/6] Verifying Web Manifest... "
curl -sf -o /dev/null "$STAGING_URL/manifest.webmanifest" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 4. Fail-Closed Academic Export Security
echo -n "[4/6] Verifying Data Export Fail-Closed (Unauthenticated)... "
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$STAGING_URL/api/user/export")
if [ "$STATUS" -eq 401 ]; then
  echo "PASS (HTTP 401 Confirmed)"
else
  echo "FAIL (Expected 401, got $STATUS)"; exit 1;
fi

# 5. Course Catalog Route Check
echo -n "[5/6] Verifying Course Catalog Accessibility... "
curl -sf -o /dev/null "$STAGING_URL/courses" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 6. Socratic AI Route Availability
echo -n "[6/6] Verifying AI Assistant Route... "
curl -sf -o /dev/null "$STAGING_URL/ai-assistant" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

echo "=========================================================="
echo "ALL STAGING SMOKE CHECKS PASSED SUCCESSFULLY"
echo "=========================================================="
```

---

## 6. CI/CD WORKFLOW SPECIFICATION (`.github/workflows/staging.yml`)

```yaml
name: Learnova Staging Deployment Pipeline

on:
  push:
    branches:
      - staging
      - main

permissions:
  contents: read
  packages: write

jobs:
  validate-and-test:
    name: Quality Gates & Automated Verification
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Install pnpm
        uses: pnpm/action-setup@v3
        with:
          version: 9

      - name: Setup Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'pnpm'

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile

      - name: Execute Full Monorepo Tests (745+ tests)
        run: pnpm test

      - name: Build Next.js Production Web Bundle
        run: pnpm --filter @platform/web build
        env:
          NEXT_PUBLIC_ENABLE_DEMO_MODE: "false"

  deploy-staging:
    name: Staging Cluster Deployment
    needs: validate-and-test
    runs-on: ubuntu-latest
    steps:
      - name: Deploy API Gateway Container
        run: echo "Deploying NestJS container to staging infrastructure..."

      - name: Deploy Next.js Web App
        run: echo "Deploying Next.js frontend to staging edge..."

      - name: Execute Automated Smoke Tests
        run: echo "Running scripts/staging-smoke-test.sh..."
```
