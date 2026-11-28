# LEARNOVA — STAGING DEPLOYMENT APPROVAL REGISTER
**Document ID:** `LEARNOVA-APPROVAL-REG-001`  
**Phase:** G Controlled Staging Preparation  
**Target Milestone:** Staging Provisioning Authorization  
**Authorization Boundary:** Strict Zero-Execution / Awaiting Owner Decision  
**Date:** November 2026

---

## 1. NON-NEGOTIABLE AUTHORIZATION BOUNDARY NOTICE

> [!IMPORTANT]
> In strict accordance with the core governance boundaries of Learnova Phase G:
> - **ZERO remote cloud accounts have been created.**
> - **ZERO paid services, subscriptions, or credit card authorizations have been executed.**
> - **ZERO live API credentials, JWT secrets, or tokens have been generated or committed.**
> - **ZERO remote database migrations or DNS alterations have been triggered.**
>
> Every external cloud operation documented below is currently **HELD in a PREPARED state** and requires explicit written authorization from the platform owner prior to execution.

---

## 2. EXTERNAL OPERATION APPROVAL REGISTER

| Item # | External Action Description | Target Provider / Platform | Estimated Monthly Cost | Scope of Permissions Required | Technical & Operational Risks | Rollback & Reversal Procedure | Required Owner Decision |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| **OP-01** | **Provision Staging Supabase Project**<br>Deploy PostgreSQL database in AWS `ap-south-1` (Mumbai) and apply 13 migrations. | Supabase (Managed Cloud) | **$25.00 / mo** (Pro Tier with PITR) | Create project, manage database schema, configure auth providers. | Migration failure or connection pool exhaustion under load. | Drop staging project or execute `011`, `012`, `013` rollback SQL scripts. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-02** | **Provision Staging Cloudflare R2 Buckets**<br>Create `learnova-staging-avatars`, `courses`, and `submissions` with S3 API keys. | Cloudflare R2 | **$0.00 / mo** (10GB free tier, zero egress) | Manage R2 buckets and generate presigned URL credentials. | Unauthorized file upload if presigned URL signing logic is misconfigured. | Delete staging buckets and revoke storage API tokens. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-03** | **Generate Staging Gemini AI Key**<br>Obtain Google Cloud API key for Socratic tutoring with spending quotas. | Google Cloud Platform | **~$10.00 - $18.00 / mo** (Usage-based) | Generate Gemini API access key with quota cap. | Unexpected token spike if rate-limiting fails. | Delete API key; system automatically falls back to local academic engine. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-04** | **Configure Resend Transactional Email**<br>Verify staging sender domain (`staging.learnova.internal`) and obtain API key. | Resend | **$0.00 / mo** (Free: 3,000 emails/mo) | Domain DNS TXT verification, API key with send permissions. | Minor spam or deliverability bounce if emails sent to invalid addresses. | Delete API key and DNS verification records. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-05** | **Provision Upstash Serverless Redis**<br>Deploy TLS-encrypted Redis 7.0 database for rate limiting and session caching. | Upstash Redis | **$0.00 / mo** (Free tier: 10k commands/day) | Create Redis database and obtain REST/TCP connection token. | Rate limiting bypass if Redis instance becomes unreachable (fails closed). | Delete Redis database instance. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-06** | **Deploy Next.js Frontend to Vercel Staging**<br>Deploy Next.js 15 App Router to `staging.learnova.internal`. | Vercel | **$0.00 / mo** (Hobby) or **$20.00 / mo** (Pro) | Deploy repository branch `staging`, configure environment variables. | Exposure of staging URL to unauthorized public users if password protection omitted. | Delete Vercel staging deployment or enable Vercel Deployment Protection. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-07** | **Deploy NestJS API Gateway Container**<br>Build and deploy Docker container for API service on Fly.io / Railway. | Fly.io / Railway | **~$5.00 - $25.00 / mo** | Deploy container image, manage environment secrets. | Container crash loop or memory exhaustion. | Destroy container machine and revert to local daemon. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-08** | **Configure Sentry Telemetry Project**<br>Create Sentry staging project and obtain DSN with PII scrubbing enabled. | Sentry.io | **$0.00 / mo** (Developer Free) | Ingest error telemetry and performance traces. | Inadvertent logging of minor user details (mitigated by automated PII scrubbers). | Delete Sentry project DSN. | **[ ] APPROVED<br>[ ] REJECTED** |
| **OP-09** | **Configure Staging DNS Subdomain**<br>Add CNAME records for `staging.learnova.internal` and `staging-api.learnova.internal`. | Domain Registrar / Cloudflare DNS | **$0.00** (Included in existing domain) | Add/modify DNS records at registrar. | Routing conflicts with existing web properties. | Delete CNAME records. | **[ ] APPROVED<br>[ ] REJECTED** |

---

## 3. ESTIMATED AGGREGATED MONTHLY BUDGET COMMITMENT

| Scenario | Estimated Monthly Recurring Cost | Upfront Provisioning Fees |
| :--- | :---: | :---: |
| **Minimum-Cost Staging Validation (QA Only)** | **~$42.00 / month** | **$0.00** |
| **Recommended Institutional Pilot (500 Students)** | **~$175.50 / month** | **$0.00** |

---

## 4. FORMAL OWNER SIGN-OFF BLOCK

Execution of any external cloud action listed in Section 2 is strictly conditioned upon signature authorization below:

```
Platform Owner / Authorized Executive: __________________________________

Signature: ______________________________________________________________

Approval Date: __________________________________________________________

Approved Operations: [ ] ALL   [ ] SPECIFIC ITEMS: _____________________

Special Conditions or Cost Caps: ________________________________________
```
