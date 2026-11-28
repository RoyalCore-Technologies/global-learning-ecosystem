# LEARNOVA — CLOUD PROVIDER COMPARISON & ARCHITECTURAL SELECTION
**Document ID:** `LEARNOVA-CLOUD-001`  
**Phase:** G Controlled Staging Preparation  
**Target Milestone:** Controlled Institutional Pilot (Q1 2027)  
**Security Boundary:** Evaluative / Local Analysis (Zero Accounts Activated)  
**Date:** November 2026

---

## 1. EXECUTIVE SUMMARY & DECISION CRITERIA

Learnova is an academic, knowledge-first social and learning ecosystem designed to serve a global student population with strict child safety (COPPA), data sovereignty (India DPDP Act 2023), academic record privacy (FERPA), and data protection (GDPR) mandates.

To support staging deployment and the upcoming 500-student controlled pilot without unnecessary financial overhead, each cloud infrastructure component was evaluated against six core criteria:
1. **Security & Data Governance:** Row-Level Security (RLS), SOC 2 Type II, ISO 27001, GDPR DPA, DPDP compliance, and zero-trust credential isolation.
2. **Regional Latency & Multi-Region Support:** Availability in India/APAC (`ap-south-1` Mumbai) and Europe/US to minimize latency for primary educational cohorts.
3. **Cost Efficiency & Free Tier Viability:** Ability to run a low-cost staging environment with minimal fixed overhead and predictable usage tiers.
4. **Developer Experience & Ecosystem Synergy:** First-class Next.js App Router and NestJS TypeScript compatibility.
5. **Vendor Lock-in & Portability:** Open standards (PostgreSQL, S3-compatible APIs, standard Redis, containerized Node.js).
6. **Graceful Fallback & High Availability:** Automated failover, offline-capable fallbacks, and resilient error recovery.

---

## 2. DETAILED PROVIDER COMPARISON MATRIX

### 2.1 Database & Authentication (PostgreSQL + RLS + Auth)

| Provider | Core Strengths | Weaknesses & Risks | Regional Availability | Monthly Cost (Staging / Pilot) | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Supabase (Managed PostgreSQL)** | Native Row-Level Security, built-in GoTrue Auth (PKCE/OAuth), PostgREST, pgvector for semantic search, real-time replication. | Fixed connection pooling limits on lower tiers; vendor-specific GoTrue wrapper. | Global (AWS regions incl. `ap-south-1` Mumbai, `eu-central-1` Frankfurt, `us-east-1`). | **Free Tier** ($0) / **Pro Tier** ($25/mo) with daily backups & PITR. | **RECOMMENDED** |
| **AWS RDS PostgreSQL + Cognito** | Industry-standard reliability, fine-grained VPC security, dedicated enterprise support. | Substantially higher setup complexity; Cognito DX is notoriously cumbersome; no native Supabase client synergy. | All AWS regions globally. | ~$55 - $80/mo (db.t4g.small + Cognito costs). | Alternative for Enterprise Scale |
| **Neon / PlanetScale** | Serverless branching, instant scale-to-zero. | Neon lacks built-in full-featured Auth engine; PlanetScale shifted away from MySQL open-core; higher latency cold-starts. | US/EU primary; limited APAC edge nodes. | ~$20 - $40/mo. | Not Recommended |

**Selection Rationale:** Supabase provides an exact match for Learnova's 13 structured PostgreSQL migrations, pgvector semantic search, and Row-Level Security policies. Placing the Supabase instance in AWS `ap-south-1` (Mumbai) directly optimizes latency for initial Indian academic cohorts while complying with DPDP requirements.

---

### 2.2 Object & Media Storage (Course Materials, Avatars, Transcripts)

| Provider | S3 API Compatibility | Egress Bandwidth Pricing | Security & Encryption | Staging / Pilot Cost | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Cloudflare R2** | 100% S3 API Compatible (`@aws-sdk/client-s3`). | **$0.00 / GB (Zero Egress Fees)** across all regions. | AES-256 server-side encryption, custom domains, pre-signed upload URLs. | **$0/mo** (Free: 10GB storage, 1M write ops, 10M read ops). | **RECOMMENDED** |
| **AWS S3** | Industry standard reference implementation. | **$0.09 / GB egress** (bandwidth quickly escalates on video & assets). | IAM policies, KMS encryption, bucket versioning, Object Lock. | ~$15 - $35/mo depending on student video downloads. | Legacy / High Egress Cost |
| **Wasabi** | S3 compatible, low base cost ($6.99/TB). | Requires minimum storage duration (90 days) and delete fees. | SOC 2, HIPAA compliant. | Minimum $6.99/mo commit. | Secondary Alternative |

**Selection Rationale:** Cloudflare R2 eliminates the unpredictable egress bandwidth bills that cripple educational platforms distributing course videos, PDFs, and student submissions. Its 100% S3 API compatibility ensures zero code changes are required in `@platform/api`.

---

### 2.3 Application Hosting (Next.js Frontend & NestJS API Gateway)

| Architecture Strategy | Frontend Tier (Next.js 15) | Backend API Tier (NestJS API) | Strengths | Staging / Pilot Cost | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Option A: Hybrid Edge + Container (Recommended)** | **Vercel** (Global Edge CDN, SSR optimized, zero-config App Router). | **Railway / Fly.io / Render** (Isolated Docker container with persistent WebSocket gateway). | Ideal separation of concerns; best Next.js performance; long-running processes isolated on container. | Vercel Hobby ($0) + Railway ($5/mo) = **~$5 - $25/mo**. | **RECOMMENDED** |
| **Option B: Unified Container Cluster** | AWS ECS Fargate or Fly.io (Frontend + API in containers). | AWS ECS Fargate (2 tasks). | Single infrastructure provider; no Vercel serverless function execution limits. | ~$45 - $90/mo (ECS Fargate + ALB). | Overkill for Staging |
| **Option C: Single VPS (Monolith)** | Hetzner Cloud / DigitalOcean Droplet (Docker Compose). | Docker Compose on same node. | Very cheap fixed cost ($12/mo). | Single point of failure; manual SSL maintenance; no automated edge caching. | Development Only |

**Selection Rationale:** Vercel provides world-class SSR caching, Edge image optimization, and instant preview environments for the Next.js frontend. The NestJS API Gateway runs cleanly as a Docker container on Fly.io or Railway, ensuring full WebSocket support for future real-time collaboration.

---

### 2.4 Transactional Email & Guardian Verification

| Provider | Delivery Engine | Guardian Consent SLA | Regional & Security Compliance | Staging / Pilot Cost | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Resend** | Modern developer-first email platform, native React Email templates. | Exceptional deliverability to inbox; rapid token dispatch (< 2s). | GDPR compliant, SOC 2, dedicated IP options. | **Free Tier:** 3,000 emails/mo (100 emails/day); **Pro:** $20/mo (50,000 emails). | **RECOMMENDED** |
| **SendGrid (Twilio)** | Mature enterprise transactional platform. | Deliverability can vary on shared IPs; legacy UI and complex API. | Full enterprise compliance. | Free: 100 emails/day; Essentials: $19.95/mo. | Viable Alternative |
| **AWS SES** | Lowest cost per email ($0.10 per 1,000 emails). | Requires production sandbox clearance; high initial setup friction. | Full AWS regional compliance. | ~$1 - $2/mo (after sandbox exit). | Production Scale Alternative |

**Selection Rationale:** Resend provides native React Email components that match Learnova's Tailwind design system. Its 3,000 free monthly emails easily accommodate the 500-student pilot (guardian token verification, password resets, enrollment notices).

---

### 2.5 Artificial Intelligence Engine (Socratic Learning & Tutoring)

| Provider & Model | Context Window & Multilingual Calibration | Cost per 1M Input Tokens | Cost per 1M Output Tokens | Safety & System Instructions | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Google Gemini 2.0 Flash / 1.5 Pro** | **1M+ tokens context**; unmatched accuracy in Hindi, Telugu, Arabic, and Indian curriculum taxonomy. | **$0.075** (Flash) / **$1.25** (Pro) | **$0.30** (Flash) / **$5.00** (Pro) | Native `systemInstruction` support; built-in safety filters; local academic engine fallback. | **RECOMMENDED** |
| **OpenAI GPT-4o-mini** | 128k context; good general multilingual support. | $0.15 | $0.60 | Standard system role; higher cost for long course module contexts. | Secondary Alternative |
| **Anthropic Claude 3.5 Sonnet** | 200k context; excellent reasoning and code analysis. | $3.00 | $15.00 | Excellent nuance; significantly higher cost for high-volume student tutoring. | Evaluation / Pro Tier |

**Selection Rationale:** Google Gemini 2.0 Flash offers the lowest latency, lowest cost ($0.075/1M input), largest context window (1M+ tokens), and superior performance in non-Latin scripts (Hindi Devanagari, Telugu, Arabic). Learnova's `AcademicAiProvider` already implements automatic fallback to the local academic engine when offline.

---

### 2.6 Error Monitoring, Telemetry & APM

| Provider | Crash Reporting | Performance Tracing | Privacy / PII Filtering | Staging Cost | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Sentry** | Full-stack Next.js + NestJS SDKs, source map resolution. | Distributed tracing, Web Vitals, API latency histograms. | Automated PII scrubbers (strips passwords, emails, auth headers). | **Developer Free:** 5,000 errors, 10k transactions/mo. | **RECOMMENDED** |
| **Datadog** | Comprehensive infrastructure + APM. | Real-time dashboards. | Heavy agent requirement. | Minimum $15/host/mo. | Too Expensive for Staging |
| **LogRocket** | Session replay with network logs. | Frontend focused. | Risk of recording minor user sessions (COPPA concerns). | Free tier limited. | Rejected on Privacy Grounds |

---

### 2.7 In-Memory Cache, Rate Limiting & WebSocket Pub/Sub

| Provider | Protocol | Latency & Scaling | Multi-Tenant Key Isolation | Staging Cost | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Upstash Serverless Redis** | Redis 7.0 standard (REST + TCP). | < 10ms edge latency; auto-scales to zero. | Prefixed key namespaces (`staging:ratelimit:*`, `staging:session:*`). | **Free Tier:** 10,000 commands/day; Pay-as-you-go ($0.20/100k cmds). | **RECOMMENDED** |
| **AWS ElastiCache Redis** | Dedicated Redis instance. | < 2ms inside VPC. | Manual cluster management. | Minimum ~$18/mo (t4g.micro). | Overkill for Staging |

---

## 3. RECOMMENDED STAGING DEPLOYMENT BLUEPRINT

```
[ DNS & Security Edge ]        Cloudflare DNS + WAF (Free Tier / Custom Domain)
[ Web Frontend ]               Vercel Hobby Tier ($0/mo) -> https://staging.learnova.internal
[ Backend API Gateway ]        Fly.io / Railway Container ($5/mo) -> https://staging-api.learnova.internal
[ Database & Auth ]            Supabase Pro ($25/mo) -> AWS ap-south-1 (Mumbai) with daily backups
[ Object Storage ]             Cloudflare R2 ($0/mo base, 10GB free, $0 egress)
[ AI Tutoring ]                Google Gemini 2.0 Flash (~$10/mo estimated pilot usage)
[ Transactional Email ]        Resend Free Tier ($0/mo, up to 3,000 emails/mo)
[ Telemetry & Observability ]  Sentry Developer Tier ($0/mo)
[ In-Memory Cache ]            Upstash Redis Free Tier ($0/mo)
---------------------------------------------------------------------------------------------------------
TOTAL ESTIMATED STAGING COST:  ~$40.00 / month (100% isolated, highly scalable, zero contract lock-in)
```
