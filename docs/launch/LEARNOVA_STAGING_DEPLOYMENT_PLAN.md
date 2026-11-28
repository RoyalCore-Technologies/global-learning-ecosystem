# LEARNOVA — STAGING DEPLOYMENT READINESS PLAN
**Document ID:** `LEARNOVA-OPS-STAGE-001`  
**Target Environment:** Staging / Pre-Production Sandbox  
**Compliance Standards:** OWASP ASVS L2, COPPA, India DPDP Act 2023, GDPR Article 8, SOC2 Type 1 Readiness  
**Target Architecture:** Multi-tier decoupled (Next.js 14 Web UI + NestJS 10 API Gateway + Supabase PostgreSQL 15 + Cloudflare R2 / CDN)  
**Status:** READY FOR OPERATIONAL GATING & HUMAN APPROVAL  

---

## EXECUTIVE SUMMARY

This document establishes the authoritative operational staging deployment plan for **Learnova — Where Knowledge Connects**. It bridges the gap between local verified monorepo implementation (723 passing Vitest suites, 25 Next.js compiled routes) and a fully networked, cloud-hosted staging environment.

In accordance with strict operational boundaries:
- **No production cloud migrations or live credential changes are executed autonomously.**
- Every external infrastructure dependency, security surface, and external vendor binding is cataloged with concrete configuration requirements, effort estimates, and explicit approval flags (`YES` / `NO`).

---

## 1. SUPABASE PROJECT CONFIGURATION & ENVIRONMENT SEPARATION

### Existing Implementation
- Database layer designed in `@platform/db` using PostgreSQL 15 schemas, Row-Level Security (RLS) definers, and Supabase client bindings.
- Local mock / PGlite in-memory harness handles local testing and client-side demo runs.
- Schema definitions isolate tenant profiles, roles, permissions, communities, enrollments, and monetization transactions.

### Missing Infrastructure
- Isolated Supabase Staging Project (e.g., `learnova-staging-db` hosted in AWS `ap-south-1` or `eu-central-1`).
- Network allowlist restricting PostgreSQL port `5432`/`6543` connection pooler to staging API gateway egress IPs.
- Point-in-time recovery (PITR) and daily automated snapshot retention policy.

### Required Configuration
- **Supabase Project Settings:**
  - Compute tier: Medium / Large (2 vCPU, 4GB RAM minimum for staging load verification).
  - Connection Pooler: Transaction mode enabled on port `6543` (PgBouncer) with pool size 25.
  - SSL enforcement: `sslmode=require` mandatory.
- **Environment Separation Schema:**
  - `DEV`: Local developer sandbox / PGlite in-memory database.
  - `STAGING`: Dedicated Supabase instance `learnova-staging.supabase.co` with seed datasets (no real PII).
  - `PROD`: Completely distinct Supabase organization, isolated VPC peering, strictly segregated keys.

### Security Considerations
- Zero trust between environments: dev/staging database credentials must never share Supabase organizations or IAM access tokens.
- Anonymous key (`SUPABASE_ANON_KEY`) restricted to public queries governed by strict RLS. Service role key (`SUPABASE_SERVICE_ROLE_KEY`) restricted strictly to the NestJS backend API environment variables, never bundled into Next.js client bundles.

### Dependencies
- Cloud Supabase organization creation and IAM role setup.
- Project provisioned with PostgreSQL 15+ extension support (`pgcrypto`, `uuid-ossp`).

### Estimated Effort
- **2 to 3 hours** (Account setup, project provisioning, network access rules).

### Explicit Human Approval Required
- **YES** (Requires cloud organization billing authorization, project creation, and secret provisioning).

---

## 2. DATABASE MIGRATION INVENTORY & EXECUTION ORDER

### Existing Implementation
Thirteen sequential, deterministic SQL migration scripts located in `packages/db/migrations/`:
1. `001_role_security_policy.sql` — RBAC roles, security definers, system user enumeration.
2. `002_learnova_master_schema.sql` — Core users, profiles, courses, modules, lessons, enrollments.
3. `003_storage_buckets.sql` — Storage bucket configuration for avatars, media, course assets.
4. `004_social_foundation.sql` — Social feed, posts, comments, reactions, bookmarks, follows.
5. `005_learning_foundation.sql` — Lesson progress, quiz submissions, mastery levels, certificates.
6. `006_creator_community.sql` — Community spaces, channels, discussion threads, creator tiers.
7. `007_ai_learning_foundation.sql` — AI tutor sessions, cognitive state vectors, interaction logs.
8. `008_adaptive_learning.sql` — Spaced repetition (SM-2), concept dependency graphs, diagnostic tests.
9. `009_ai_safety_and_localization.sql` — Prompt shielding logs, content moderation tags, locale mappings.
10. `010_monetization_webhooks.sql` — Webhook idempotency ledger, transaction records, creator earnings.
11. `011_child_safety_and_privacy.sql` — Age gating, parental consent tracking, minor ward relationships.
12. `012_global_localization.sql` — Multilingual resource tables, locale fallbacks, translation cache.
13. `013_monetization_inbox_hardening.sql` — Replay-resistant webhook idempotency and transactional locks.

### Missing Infrastructure
- Automated migration runner pipeline (e.g., Supabase CLI or Flyway/Prisma migrate CI/CD runner).
- Staging migration test harness verifying rollback and forward idempotency on a clean staging database.

### Required Configuration
- Migration execution runbook:
  ```bash
  # Supabase CLI migration deployment command
  supabase db push --db-url "postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres?sslmode=require"
  ```
- Verification query executing post-migration check:
  `SELECT version, name, applied_at FROM _migrations ORDER BY version ASC;`

### Security Considerations
- Migrations must be run with the administrative migration user only during deployment windows.
- Row-Level Security (RLS) must be enabled on every table without exception (`ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;`).
- No DDL operations allowed by runtime application users.

### Dependencies
- Section 1 (Supabase project provisioning).

### Estimated Effort
- **1.5 hours** (Execution, schema inspection, index validation, RLS policy audit).

### Explicit Human Approval Required
- **YES** (Approval to execute SQL against the newly provisioned staging database instance).

---

## 3. AUTHENTICATION, SESSION & JWT INTEGRATION

### Existing Implementation
- Dual auth support designed: Supabase GoTrue Auth alongside custom NestJS JWT verification.
- `FAIL_CLOSED=true` security architecture in `@platform/api` (all unauthenticated requests are rejected by default with HTTP 401).
- Multi-role authorization guard enforcing RBAC (`LEARNER`, `CREATOR`, `EDUCATOR`, `PARENT`, `MODERATOR`, `ADMIN`).
- Next.js client middleware handling token refresh, cookie-based session persistence, and route protection.

### Missing Infrastructure
- Supabase Staging Auth GoTrue server configuration.
- Custom domain email sender / SMTP for Magic Links and OTP authentication.
- Third-party OAuth 2.0 staging credentials (Google OAuth staging client ID/secret, GitHub staging OAuth app).

### Required Configuration
- **Supabase Auth Config:**
  - JWT Expiry: 3600 seconds (1 hour).
  - Refresh Token Lifetime: 30 days.
  - Multi-Factor Authentication (MFA): Enabled (TOTP support).
  - Site URL: `https://staging.learnova.org`
  - Redirect URLs: `https://staging.learnova.org/auth/callback`, `http://localhost:3000/auth/callback` (staging developer testing).
- **Backend API Config:**
  - `JWT_SECRET`: 64-character cryptographically random secret string.
  - `SUPABASE_JWT_SECRET`: Staging Supabase GoTrue JWT signature key.
  - `FAIL_CLOSED`: `true`

### Security Considerations
- JWT tokens signed with asymmetric RSA or strong HMAC SHA-256 keys.
- Cookies configured with `HttpOnly; Secure; SameSite=Lax`.
- Refresh token rotation enabled with automatic reuse detection (compromise triggers immediate session termination).

### Dependencies
- Section 1 (Supabase project) and Section 10 (Staging domain & SSL).

### Estimated Effort
- **2 to 3 hours** (GoTrue provider setup, OAuth app registration, staging cookie testing).

### Explicit Human Approval Required
- **YES** (OAuth provider console setup, secret generation, and security configuration).

---

## 4. API & FRONTEND DEPLOYMENT ARCHITECTURE

### Existing Implementation
- Monorepo structure managed with pnpm workspaces:
  - `apps/web`: Next.js 14 App Router, React 18, Tailwind CSS, 25 production-compiled routes.
  - `apps/api`: NestJS 10 REST & WebSocket API Gateway, fast modular controllers, Swagger OpenAPI.
- Production build verified: `pnpm build` passes with zero TypeScript or bundling errors across all packages.

### Missing Infrastructure
- Production-grade containerization or serverless runtime:
  - **Option A (Containerized):** Dockerfiles + Kubernetes / AWS ECS / Render / Fly.io for NestJS API.
  - **Option B (Serverless):** Vercel staging deployment for `apps/web` + Railway / Render / AWS App Runner for `apps/api`.
- Reverse Proxy / Ingress: Cloudflare or Nginx routing `staging.learnova.org` (Web) and `api.staging.learnova.org` (API).
- Health check endpoints (`/health/liveness`, `/health/readiness`).

### Required Configuration
- **Next.js Web Environment (`apps/web/.env.production`):**
  - `NEXT_PUBLIC_API_URL=https://api.staging.learnova.org`
  - `NEXT_PUBLIC_SUPABASE_URL=https://[PROJECT-REF].supabase.co`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY=[STAGING-ANON-KEY]`
  - `NEXT_PUBLIC_APP_ENV=staging`
  - `NEXT_PUBLIC_DEMO_MODE=false`
- **NestJS API Environment (`apps/api/.env.production`):**
  - `PORT=4000`
  - `NODE_ENV=staging`
  - `CORS_ORIGIN=https://staging.learnova.org`
  - `DATABASE_URL=postgresql://...`
  - `FAIL_CLOSED=true`

### Security Considerations
- Cross-Origin Resource Sharing (CORS) restricted strictly to `https://staging.learnova.org` (no wildcards `*`).
- HTTP security headers enforced via Next.js and NestJS Helmet:
  - `Content-Security-Policy` (CSP)
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`

### Dependencies
- Container registry (Docker Hub / AWS ECR / GitHub Packages) and Hosting Platform authorization.

### Estimated Effort
- **4 to 6 hours** (Docker packaging, CI/CD GitHub Actions staging workflow, ingress configuration).

### Explicit Human Approval Required
- **YES** (Selecting hosting vendor, infrastructure provisioning, and billing approval).

---

## 5. SECURE MEDIA STORAGE CONFIGURATION

### Existing Implementation
- Storage migration `003_storage_buckets.sql` defines 4 functional buckets:
  1. `avatars` (Public read, authenticated write, max 2MB, JPEG/PNG/WebP).
  2. `course-media` (Public/subscriber read, creator write, max 100MB, images/audio/video).
  3. `community-assets` (Member read, creator/moderator write, max 20MB).
  4. `assignment-submissions` (Strictly private, student/educator RLS only, max 50MB, PDF/ZIP).
- Storage service layer supports pre-signed upload URLs and MIME-type validation.

### Missing Infrastructure
- Staging Cloud Storage target: Supabase Storage or Cloudflare R2 / AWS S3 staging bucket.
- ClamAV or serverless anti-malware scanning pipeline for user-uploaded binaries.
- CDN distribution for high-throughput course media delivery (Cloudflare CDN cache).

### Required Configuration
- Storage bucket quota rules:
  - Global staging upload cap: 50GB total storage pool.
  - Rate limiting on presigned URL generation: 30 requests / minute / user.
- CORS configuration on storage buckets:
  - Allowed Origins: `https://staging.learnova.org`
  - Allowed Methods: `GET`, `PUT`, `POST`
  - Max Age: 3600 seconds.

### Security Considerations
- Direct public access disabled on `assignment-submissions` and sensitive user records. Access governed exclusively by short-lived pre-signed download URLs (validity 15 minutes).
- Filename sanitization to prevent path traversal (`../`) and random UUID file key assignment.
- SVG upload sanitization to prevent Stored XSS attacks.

### Dependencies
- Section 1 (Supabase Storage) or Cloudflare R2 staging bucket credentials.

### Estimated Effort
- **2 hours** (Bucket provisioning, RLS policies, CORS, upload size enforcement).

### Explicit Human Approval Required
- **YES** (Storage provider selection and S3/R2 credential generation).

---

## 6. AI PROVIDER CONFIGURATION & FALLBACK BEHAVIOR

### Existing Implementation
- `AiService` in `@platform/api` with adaptive learning prompt construction.
- Dual-mode architecture:
  - **Live Mode:** Connects to Google Gemini 2.0 Flash / Gemini 1.5 Pro via Google Generative AI SDK.
  - **Socratic Fallback Engine:** Deterministic rule-based pedagogical engine providing structured guidance, scaffolded hints, and concept reinforcement when AI providers are unavailable or offline.
- Prompt-shielding and injection prevention layer (`009_ai_safety_and_localization.sql`) that scrubs system prompts and intercepts adversarial inputs.

### Missing Infrastructure
- Dedicated Google Cloud Platform (GCP) staging service account / API Key for Gemini with billing quotas.
- Redis staging cluster (e.g., Upstash Redis) for token rate-limiting and conversation context caching.

### Required Configuration
- **API Environment Variables:**
  - `GEMINI_API_KEY=[STAGING-GCP-GEMINI-KEY]`
  - `GEMINI_MODEL=gemini-2.0-flash`
  - `AI_FALLBACK_ENABLED=true`
  - `AI_MAX_TOKENS_PER_USER_DAILY=100000`
  - `AI_RATE_LIMIT_RPM=20`

### Security Considerations
- Outbound AI queries scrubbed of Student PII (names, emails, phone numbers, location data) before reaching LLM endpoints.
- Minor student accounts (under 13 / 16) have additional prompt constraints enforcing age-appropriate explanations and strict content boundaries.
- Circuit breaker: If Gemini API latency exceeds 4000ms or returns HTTP 429/500, the system automatically degrades to the local Socratic Fallback Engine without disrupting user experience.

### Dependencies
- GCP Project with Gemini API enabled and quota alerts configured.

### Estimated Effort
- **1.5 hours** (API key provisioning, rate limit parameter tuning, circuit breaker verification).

### Explicit Human Approval Required
- **YES** (GCP billing authorization and Gemini API key generation).

---

## 7. EMAIL VERIFICATION & GUARDIAN-CONSENT DELIVERY

### Existing Implementation
- Database schema `011_child_safety_and_privacy.sql` establishes `parental_consents`, tracking guardian email, verification token, consent status (`PENDING`, `VERIFIED`, `EXPIRED`, `REVOKED`), and consent timestamp.
- Out-of-band email verification workflows designed for child accounts and high-risk password resets.

### Missing Infrastructure
- Staging Email Delivery Provider: Resend, SendGrid, or AWS SES configured with a verified staging sending domain (e.g., `notifications@staging.learnova.org` or `sandbox-mail.learnova.org`).
- Inbound webhook endpoint verifying bounce and delivery receipt notifications.

### Required Configuration
- **Staging Email Configuration:**
  - `EMAIL_PROVIDER=resend` (or `sendgrid` / `mock`)
  - `EMAIL_API_KEY=[STAGING-KEY]`
  - `EMAIL_FROM=Learnova Staging <verify@staging.learnova.org>`
  - `GUARDIAN_CONSENT_EXPIRY_HOURS=48`
- **Email Templates:**
  - `guardian_consent_request.html` — DPDP Act & COPPA compliant notice specifying data collected, parental rights, and a one-time verification link.
  - `learner_email_verification.html` — Account activation token.
  - `security_alert.html` — New device / suspicious login notification.

### Security Considerations
- Consent verification tokens must be cryptographically secure (256-bit entropy) with single-use consumption and 48-hour expiration.
- Guardian email addresses cannot be modified by child accounts.
- DKIM, SPF, and DMARC records must be configured on the sending domain to prevent email spoofing and delivery failures.

### Dependencies
- DNS access for the staging domain to configure SPF/DKIM TXT records.

### Estimated Effort
- **3 hours** (Domain DNS verification, email provider setup, template rendering tests).

### Explicit Human Approval Required
- **YES** (Email provider account creation, domain DNS record modification).

---

## 8. CHILD-SAFETY, MODERATION & INCIDENT ESCALATION

### Existing Implementation
- Dedicated Admin & Moderator Center implemented at `apps/web/app/admin/` with tabbed navigation:
  - Moderation Queue (Reported posts, comments, community infractions).
  - Child Safety & Parental Consent Audit Log.
  - System Security & Admin Escalation.
- Schema `011_child_safety_and_privacy.sql` enforces parental consent gating for minor learners.
- Toxicity classification and automated flagging hooks integrated into social feed and community services.

### Missing Infrastructure
- On-call notification bridge (e.g., PagerDuty, Opsgenie, or Slack/Discord Incident Webhook) for critical child-safety escalations.
- Automated media scanning integration (e.g., AWS Rekognition or PhotoDNA) for uploaded community imagery.

### Required Configuration
- **Moderation Environment Variables:**
  - `MODERATION_AUTO_QUARANTINE_THRESHOLD=0.85` (Flags with confidence >85% automatically hidden pending review).
  - `CHILD_SAFETY_ESCALATION_WEBHOOK=https://hooks.slack.com/services/...`
  - `CHILD_SAFETY_OFFICER_EMAIL=safety-staging@learnova.org`
  - `DPDP_GRIEVANCE_OFFICER_CONTACT="Grievance Officer, Learnova Inc."`

### Security Considerations
- Immediate quarantine of content flagged under child-endangerment categories.
- Immutable audit log of all moderation actions (reviewer ID, action taken, timestamp, justification).
- Minor profiles are forced private by default (no direct messaging from non-guardians, no public profile indexing).

### Dependencies
- Slack / Discord / PagerDuty webhook for staging notification alerts.

### Estimated Effort
- **2 hours** (Webhook integration, notification testing, moderation queue verification).

### Explicit Human Approval Required
- **YES** (Designation of staging safety officer and escalation webhook destination).

---

## 9. MONITORING, LOGS, BACKUPS & RECOVERY

### Existing Implementation
- Structured JSON logging across NestJS controllers and Next.js middleware.
- Request correlation IDs (`X-Request-ID`) propagated across frontend API calls and backend logs.
- Health check endpoints providing service uptime and database connectivity status.

### Missing Infrastructure
- Centralized Log Management: Datadog, Better Stack (Logtail), or Grafana Loki.
- Application Performance Monitoring (APM) & Error Tracking: Sentry for both `apps/web` and `apps/api`.
- Automated Backup Strategy: Supabase Daily PITR backup + automated S3 off-site SQL dump.

### Required Configuration
- **Sentry Configuration:**
  - `SENTRY_DSN_WEB=https://[KEY]@o[ORG].ingest.sentry.io/[PROJECT-WEB]`
  - `SENTRY_DSN_API=https://[KEY]@o[ORG].ingest.sentry.io/[PROJECT-API]`
  - `SENTRY_ENVIRONMENT=staging`
  - `SENTRY_TRACES_SAMPLE_RATE=0.2` (20% sampling for staging performance profiling)
- **Backup Objectives:**
  - Recovery Point Objective (RPO): < 4 hours.
  - Recovery Time Objective (RTO): < 1 hour.
  - Automated staging disaster recovery drill script (`scripts/ops/verify-backup-restore.sh`).

### Security Considerations
- PII scrubbing enabled in Sentry SDK (passwords, auth tokens, guardian emails, credit card data excluded from error payloads).
- Backups encrypted at rest with AES-256 (KMS-managed keys).

### Dependencies
- Sentry organization and project provisioning.

### Estimated Effort
- **2 to 3 hours** (Sentry SDK integration, alert rule setup, log aggregation pipeline).

### Explicit Human Approval Required
- **YES** (Sentry / Monitoring service account creation and token generation).

---

## 10. DOMAIN, HTTPS, ENVIRONMENT VARIABLES & CHECKS

### Existing Implementation
- Comprehensive `.env.example` file specifying every system variable, port, secret format, and provider toggle.
- Standard Next.js and NestJS configuration readers with runtime Zod schema validation.

### Missing Infrastructure
- Staging subdomains registered and pointed to staging load balancers / CDN:
  - `staging.learnova.org` (Web Frontend)
  - `api.staging.learnova.org` (Backend API)
  - `cdn.staging.learnova.org` (Asset Delivery)
- Automated SSL/TLS certificates (Let's Encrypt / Cloudflare Edge SSL, TLS 1.3 enforced).

### Required Configuration
- **DNS Records (Cloudflare or Route 53):**
  - `CNAME staging.learnova.org -> cname.vercel-dns.com` (or staging server IP)
  - `CNAME api.staging.learnova.org -> app-runner.staging.learnova.org`
  - `A / AAAA` records with Cloudflare proxy enabled (DDoS protection, WAF rules).
- **Environment Variable Secret Management:**
  - Secrets stored in GitHub Actions Secrets / Doppler / AWS Secrets Manager.
  - Staging deployment script executes pre-flight sanity check verifying all 32 required environment variables are non-empty before starting services.

### Security Considerations
- HTTP Strict Transport Security (HSTS) enabled with `includeSubDomains`.
- Disallow indexing on staging: `X-Robots-Tag: noindex, nofollow` on all staging web responses.
- HTTP Basic Auth or Cloudflare Zero Trust Access gate guarding staging from unauthorized public browsing during initial QA.

### Dependencies
- Domain registrar access (`learnova.org`) and DNS zone management.

### Estimated Effort
- **2 hours** (DNS configuration, SSL certificate issuance, zero-trust access gate).

### Explicit Human Approval Required
- **YES** (DNS record changes and domain registrar authorization).

---

## 11. PRIVACY DOCUMENTATION & AGE-APPROPRIATE CONTROLS

### Existing Implementation
- Full documentation suite authored in `docs/`:
  - `docs/security/PRIVACY_POLICY.md` (DPDP Act, COPPA, GDPR Article 8 compliance).
  - `docs/security/TERMS_OF_SERVICE.md`.
  - `docs/security/CHILD_SAFETY_POLICY.md` (Parental consent framework, guardian rights).
- Role-based age gating logic in registration flow (`apps/web/app/auth/` and `apps/web/app/onboarding/`).

### Missing Infrastructure
- Staging consent revocation workflow automated testing tool.
- Automated data export ("Download My Data") and data erasure ("Right to Be Forgotten") async job queue.

### Required Configuration
- **Legal Compliance Flags:**
  - `AGE_OF_MAJORITY_DEFAULT=18` (India DPDP Act standard)
  - `COPPA_AGE_THRESHOLD=13` (US standard)
  - `GDPR_AGE_THRESHOLD=16` (EU standard)
  - `DATA_RETENTION_INACTIVE_DAYS=730` (2 years for inactive non-minor accounts)
  - `MINOR_AUDIT_LOG_RETENTION_DAYS=1825` (5 years statutory compliance)

### Security Considerations
- Data erasure execution completely purges or cryptographically anonymizes learner PII while preserving aggregate learning mastery analytics.
- Parental verification records are strictly segregated and accessible only by compliance officers.

### Dependencies
- Legal council sign-off on published staging terms and privacy statements.

### Estimated Effort
- **1.5 hours** (Configuration verification, data deletion endpoint validation).

### Explicit Human Approval Required
- **NO** (Implementation matches approved legal specifications; human review only required if policy texts change).

---

## 12. END-TO-END STAGING ACCEPTANCE TEST CHECKLIST

### Existing Implementation
- Monorepo Vitest suite: **723 / 723 passing automated tests**.
- Next.js production build: **25 / 25 routes compiled cleanly**.
- 14 core user journeys documented and verified in `docs/design/LEARNOVA_USER_JOURNEYS.md` and `FINAL_LIVE_ACCEPTANCE_AUDIT.md`.

### Missing Infrastructure
- Playwright / Cypress automated end-to-end (E2E) test suite targeted at `https://staging.learnova.org`.
- Synthetic smoke test running every 15 minutes to verify core user journeys in staging.

### Required Configuration
- **Staging Acceptance Test Execution Script (`scripts/test-staging-e2e.sh`):**
  - Journey 1: New Learner Registration & Age Gate Routing.
  - Journey 2: Guardian Consent Email Dispatch & Verification Token Claim.
  - Journey 3: Course Catalog Browse, Filtering & Enrollment.
  - Journey 4: Interactive Lesson Player, Code Runner & Progress Sync.
  - Journey 5: AI Learning Companion Real-time Socratic Dialogue & Circuit Breaker.
  - Journey 6: Social Feed Post Creation, Rich Media Attachment & Moderation Check.
  - Journey 7: Community Creation, Space Channels & Real-time Discussion.
  - Journey 8: Creator Course Authoring, Module Drag-and-Drop & Asset Upload.
  - Journey 9: Monetization Checkout Sandbox (Stripe / Razorpay sandbox test cards).
  - Journey 10: Admin Moderation Queue Incident Action & Audit Log Verification.

### Security Considerations
- Test accounts in staging must use dedicated `@test.learnova.org` synthetic emails.
- Automated tests must run in isolated test tenant sandboxes without polluting staging analytics.

### Dependencies
- Complete staging deployment of Sections 1 through 10.

### Estimated Effort
- **4 to 6 hours** (Playwright test scenario implementation, CI/CD pipeline integration).

### Explicit Human Approval Required
- **NO** (Automated QA procedure; sign-off on test results is required prior to production promotion).

---

## COMPREHENSIVE EFFORT & DEPENDENCY SUMMARY

| Phase | Section | Dependencies | Estimated Effort | Approval Required |
|:---|:---|:---|:---:|:---:|
| **Infra** | 1. Supabase Project Configuration | Cloud Organization | 2-3 hrs | **YES** |
| **Data** | 2. Database Migration Inventory (001–013) | Section 1 | 1.5 hrs | **YES** |
| **Auth** | 3. Authentication & JWT Integration | Sections 1, 10 | 2-3 hrs | **YES** |
| **App** | 4. API & Frontend Deployment | Docker / Host | 4-6 hrs | **YES** |
| **Storage** | 5. Secure Media Storage (R2/S3) | Cloud Storage | 2 hrs | **YES** |
| **AI** | 6. AI Provider (Gemini + Socratic) | GCP Project | 1.5 hrs | **YES** |
| **Comm** | 7. Email & Guardian Consent Delivery | DNS / Email Host | 3 hrs | **YES** |
| **Safety** | 8. Child-Safety & Incident Escalation | Webhook / Pager | 2 hrs | **YES** |
| **Ops** | 9. Monitoring, Logs & Sentry | Sentry Account | 2-3 hrs | **YES** |
| **Net** | 10. Domain, HTTPS & Network Gate | DNS Registrar | 2 hrs | **YES** |
| **Policy** | 11. Privacy Documentation Controls | Legal Specs | 1.5 hrs | **NO** |
| **QA** | 12. End-to-End Staging Acceptance | Sections 1–10 | 4-6 hrs | **NO** |
| **TOTAL** | **Full Staging Go-Live Readiness** | — | **27.5 – 36 hrs** | — |

---

## OWNER APPROVAL CHECKLIST
*(Decisions requiring explicit Project Owner sign-off before cloud provisioning)*

- [ ] **Approval 1: Supabase Staging Project Creation**
  - Authorize provisioning a dedicated Supabase staging project in `ap-south-1` / `eu-central-1` and running SQL migrations `001` through `013`.
- [ ] **Approval 2: Google Cloud Platform (Gemini AI API) Provisioning**
  - Authorize staging GCP API key creation for Gemini 2.0 Flash / 1.5 Pro with a \$50/month staging quota cap.
- [ ] **Approval 3: Email Transport Provider Selection**
  - Approve provider selection (Resend vs SendGrid) and authorize adding DNS TXT/CNAME records to `learnova.org` for guardian-consent delivery.
- [ ] **Approval 4: Cloud Media Storage Provider Selection**
  - Approve Cloudflare R2 vs AWS S3 for user uploads, course media, and assignment attachments.
- [ ] **Approval 5: Hosting Architecture & Staging Domain Allocation**
  - Approve hosting platform (Vercel + Railway/Render or AWS ECS/Docker) and authorize provisioning subdomains `staging.learnova.org` and `api.staging.learnova.org`.
- [ ] **Approval 6: Sentry & Ops Monitoring Workspace Creation**
  - Approve Sentry workspace creation for frontend and backend error telemetry.

---
*Authored by Antigravity Engineering Orchestration Engine for Learnova — Where Knowledge Connects.*
