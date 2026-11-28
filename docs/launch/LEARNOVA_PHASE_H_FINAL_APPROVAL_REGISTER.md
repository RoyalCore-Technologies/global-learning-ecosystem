# LEARNOVA — PHASE H FINAL STAGING APPROVAL REGISTER
**Document ID:** `LEARNOVA-PHASE-H-APPROVAL-001`  
**Phase:** G.1 Fast Independent Verification  
**Target Milestone:** Phase H Staging Provisioning & Cloud Activation  
**Governance Boundary:** Non-Negotiable / Zero External Activation without Owner Sign-Off  
**Date:** November 2026

---

## 1. NON-NEGOTIABLE AUTHORIZATION BOUNDARY NOTICE

> [!CAUTION]
> **STRICT ZERO-EXECUTION NOTICE:**
> Under the governance rules of Learnova Phase G and Phase G.1:
> - **NO remote cloud projects, databases, buckets, or domains have been provisioned.**
> - **NO credit card charges, paid subscriptions, or billing accounts have been activated.**
> - **NO production or staging API keys, JWT secrets, or connection strings have been generated.**
> - **NO remote database migrations or DNS record updates have been dispatched.**
>
> All 9 operational tasks listed below are in a **PREPARED, AUDITED, AND BLOCKED STATE**. They will NOT be executed until the platform owner provides explicit authorization below.

---

## 2. ITEMIZED CLOUD OPERATION APPROVAL MATRIX

| Op # | Cloud Operation & Action | Provider / Platform | Estimated Monthly Cost | Required Permissions | Technical & Operational Risks | Rollback & Reversal Procedure | Required Owner Decision |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| **H-01** | **Provision Supabase Staging Database**<br>Deploy PostgreSQL instance in AWS `ap-south-1` (Mumbai) and apply migrations `001`-`013`. | Supabase Cloud | **$25.00 / mo** (Pro Plan) | Create project, manage database schema, configure GoTrue auth. | Migration syntax error or connection pool exhaustion under load. | Execute `013`, `012`, `011` rollback SQL scripts or destroy staging project. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-02** | **Provision Cloudflare R2 Staging Storage**<br>Create `learnova-staging-avatars`, `courses`, and `submissions` with S3 API keys. | Cloudflare R2 | **$0.00 / mo** (10GB free tier, zero egress) | Create R2 buckets, generate scoped S3 upload credentials. | Unauthorized file upload if presigned URL signing logic is misconfigured. | Delete staging buckets and revoke storage API tokens. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-03** | **Generate Staging Google Gemini AI Key**<br>Obtain Google Cloud API key for Socratic tutoring with spending quotas. | Google Cloud Platform | **~$10.00 - $18.00 / mo** (Usage-based) | Generate Gemini API access key with quota cap. | Unexpected token spike if student rate-limiting fails. | Delete API key; system automatically falls back to local academic engine. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-04** | **Configure Resend Transactional Email**<br>Verify staging sender domain (`staging.learnova.internal`) and obtain API key. | Resend | **$0.00 / mo** (Free: 3,000 emails/mo) | Domain DNS TXT verification, API key with send permissions. | Minor spam or deliverability bounce if emails sent to invalid addresses. | Delete API key and DNS verification records. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-05** | **Provision Upstash Serverless Redis**<br>Deploy TLS-encrypted Redis 7.0 database for rate limiting and session caching. | Upstash Redis | **$0.00 / mo** (Free tier: 10k commands/day) | Create Redis database and obtain REST/TCP connection token. | Rate limiting bypass if Redis instance becomes unreachable (fails closed). | Delete Redis database instance. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-06** | **Deploy Next.js Frontend to Vercel Staging**<br>Deploy Next.js 15 App Router to `staging.learnova.internal`. | Vercel | **$0.00 / mo** (Hobby) or **$20.00 / mo** (Pro) | Deploy repository branch `staging`, configure environment variables. | Exposure of staging URL to unauthorized public users if password protection omitted. | Delete Vercel staging deployment or enable Vercel Deployment Protection. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-07** | **Deploy NestJS API Gateway Container**<br>Build and deploy Docker container for API service on Fly.io / Railway. | Fly.io / Railway | **~$5.00 - $25.00 / mo** | Deploy container image, manage environment secrets. | Container crash loop or memory exhaustion. | Destroy container machine and revert to local daemon. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-08** | **Configure Sentry Telemetry Project**<br>Create Sentry staging project and obtain DSN with PII scrubbing enabled. | Sentry.io | **$0.00 / mo** (Developer Free) | Ingest error telemetry and performance traces. | Inadvertent logging of minor user details (mitigated by automated PII scrubbers). | Delete Sentry project DSN. | **[ ] APPROVED<br>[ ] REJECTED** |
| **H-09** | **Configure Staging DNS Subdomain**<br>Add CNAME records for `staging.learnova.internal` and `staging-api.learnova.internal`. | Domain Registrar / Cloudflare DNS | **$0.00** (Included in existing domain) | Add/modify DNS records at registrar. | Routing conflicts with existing web properties. | Delete CNAME records. | **[ ] APPROVED<br>[ ] REJECTED** |

---

## 3. BUDGET COMMITMENT SCENARIO SELECTION

Select the authorized staging budget scenario:

```
[ ] SCENARIO 1: Minimum-Cost Validation Environment (~$42.00 / month)
    - Target: Internal QA team, automated smoke tests, CI/CD validation.
    - Scope: Vercel Hobby + Railway $5 + Supabase Pro $25 + Cloudflare R2 ($0) + Gemini ($2) + Resend ($0)

[ ] SCENARIO 2: Recommended Institutional Pilot (500 Students) (~$175.50 / month)
    - Target: 3 partner schools, 500 students, 20 educators, 50 guardians.
    - Scope: Vercel Pro + Fly.io Dedicated + Supabase Pro + Compute + R2 + Gemini + Resend Pro + Sentry Team

[ ] SCENARIO 3: High-Capacity Multi-District Growth (~$720.00 / month)
    - Target: District-wide rollout (5,000 students, HA database, dedicated support).
```

---

## 4. FORMAL OWNER AUTHORIZATION BLOCK

```
Platform Owner / Executive Sponsor: _____________________________________

Signature: ______________________________________________________________

Date: ___________________________________________________________________

Authorized Operations: [ ] ALL (H-01 through H-09)   [ ] SPECIFIC: ______

Authorized Budget Cap: $_________________ / month
```
