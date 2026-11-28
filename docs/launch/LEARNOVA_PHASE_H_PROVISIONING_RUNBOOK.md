# LEARNOVA — PHASE H CONTROLLED PROVISIONING RUNBOOK
## Lane B Owner-Authorized Cloud Operations & Gate Execution Guide

**Document ID:** `LEARNOVA-PHASE-H-RUNBOOK-001`  
**Phase:** H — Controlled Staging Activation  
**Date:** November 26, 2026  
**Target Architecture:** Scenario 1 — Minimum-Cost Validation Environment (~$42.00/mo planning ceiling)  
**Primary Region:** `ap-south-1` (Mumbai) for India DPDP Act 2023 Data Residency  
**Authorization Status:** **AWAITING OWNER AUTHORIZATION (Gates B, C, and D)**  

---

## 1. Execution Lane Separation & Non-Negotiable Boundaries

- **Lane A (Autonomous Local Work — COMPLETE):** Local templates, migration validation, Dockerfiles, CI/CD workflows, smoke test scripts, fail-closed rate limiting, and demo isolation are verified locally.
- **Lane B (Owner-Authorized Cloud Operations — PENDING):** Account creation, billing activation, credential generation, DNS records, remote SQL migrations, and cloud deployments. **Lane A never triggers Lane B automatically.**
- **Lane C (Independent Verification — PENDING LIVE STAGING):** Security, privacy, child safety, browser acceptance, and backup/rollback verification against the live staging environment.

---

## 2. Gate B — Account & Billing Authorization Package

Before creating any paid resources or generating live credentials, the Platform Owner and Responsible Adult Account Holder must review and sign [LEARNOVA_GATE_B_OWNER_APPROVAL_PACKET.md](file:///home/noush/global-learning-ecosystem/docs/launch/LEARNOVA_GATE_B_OWNER_APPROVAL_PACKET.md).

### 2.1 Verified Provider & Cost Matrix (Scenario 1 Minimum-Cost Validation)

| Component | Provider & Tier | Region | Expected / Mo | Realistic Max Exposure | Verified Limits, Caps & Overage Behavior |
|---|---|---|---|---|---|
| **Web Frontend** | Vercel Hobby *(non-comm only)* OR Pro | Global / `bom1` | $0.00 *(or $20)* | $0.00 *(or $25 cap)* | Hobby pauses at 100 GB / 1M invocations (no overage bill, non-commercial only); Pro includes $20 credit + Spend Management cap |
| **API Gateway** | Railway Hobby *(Recommended over Fly.io)* | Nearest APAC | $5.00 | **$10.00 Hard Limit** | $5 is a credit, not a cap; **minimum Railway Hard Limit is $10/mo** (shuts down at 100%). Fly.io lacks hard spend caps |
| **Database & Auth** | Supabase Pro Plan (1 Micro) | `ap-south-1` (Mumbai) | $25.00 | $35.00 | Includes $10 compute credit. Spend Cap **ON** stops usage overages, **but does NOT cover Compute/add-ons** |
| **Object Storage** | Cloudflare R2 (Free Tier) | Auto / APAC | $0.00 | $2.00 | 10 GB-mo, 1M Class A, 10M Class B, $0 egress. Overages ($0.015/GB, $4.50/M A) round up; no native hard cap |
| **AI LLM Inference** | Google Gemini (Paid GCP Billing) | Global API | ~$2.00 | $10.00 | Free tier allows Google training/human review; Paid tier protects privacy + GCP budget alerts + `AI_FALLBACK_TO_LOCAL=true` |
| **Transactional Email** | Resend (Free Tier) | Global | $0.00 | $0.00 | 3,000/mo, **100/day** (midnight UTC reset). No overages; returns HTTP `429` when exceeded |
| **Cache & Rate Limit** | Upstash Redis (Free Tier) | `ap-south-1` (Mumbai) | $0.00 | $0.00 | 250 MB, 500k cmds/mo, no card required. `/api/user/export` fails closed (`HTTP 503`) if unavailable |
| **Error Monitoring** | Sentry (Developer Free) | US/EU | $0.00 | $0.00 | 1 user, 5k errors/mo, 5M spans; drops excess events. **Spike Protection = ON** |
| **TOTAL** | **Scenario 1 Validation** | — | **$32.00** *(or $52 Pro)* | **$57.00** *(or $82 Pro)* | Planning figure only — not an approved expenditure until Gate B packet is signed |

> [!WARNING]
> **Cost & Privacy Rules:** The ~$32–$52/month expected figure is a planning estimate, **not an approved expenditure**. Before provisioning, the Account Holder must enable **Supabase Spend Cap = ON**, **Railway Hard Limit = $10/mo**, **GCP Billing Budget Alerts ($5/$10)**, and **Sentry Spike Protection = ON**.

### 2.2 Gate B Provisioning Steps (Owner Executed — See Approval Packet for 8-Point Spec)
1. **Supabase (`ap-south-1`):** Create isolated project `learnova-staging-mumbai` on Micro compute with Spend Cap ON. Store `URL`, `anon`, `service_role`, `JWT Secret`, `DATABASE_URL` in GitHub `staging` Environment secrets (never in Git).
2. **Vercel:** Create `learnova-web-staging` (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `RATE_LIMIT_FAIL_CLOSED=true`). Use Pro if commercial/team staging.
3. **Railway:** Create `learnova-api-staging` (512MB) from `apps/api/Dockerfile` and immediately set **Workspace Hard Limit = $10/mo**.
4. **Cloudflare R2:** Create `learnova-staging-avatars`, `learnova-staging-courses`, `learnova-staging-submissions` with a bucket-scoped Object R/W token.
5. **Google Gemini:** Create GCP project `learnova-staging-ai` with billing linked (for data privacy), GCP budget alerts ($5/$10), and restricted `GEMINI_API_KEY`.
6. **Resend:** Verify staging domain DNS (`SPF`, `DKIM`, `DMARC`) and generate Sending-Only `RESEND_API_KEY`.
7. **Upstash Redis (`ap-south-1`):** Create `learnova-staging-redis` on Free Tier; copy `rediss://` `REDIS_URL`.
8. **Sentry:** Create `learnova-web-staging` and `learnova-api-staging` on Developer Free with Spike Protection ON and PII Data Scrubber ON.
9. **GitHub Environment Secrets:** Store all 45 keys from `.env.staging.template` in GitHub `staging` Environment with Required Reviewer = Project Owner.

**Gate B Rollback:** Delete newly created staging projects/buckets/keys; zero production impact, $0–$30 prorated cancellation.

---

## 3. Gate C — Database Authorization & Migration Sequence

**Stop Condition:** Do not execute remote SQL until Gate B is complete and Owner approves Gate C.

### 3.1 Verified 13-Migration Execution Order
All 13 migrations in `packages/db/migrations/` have been verified locally via PGlite (`@platform/db`: 97/97 tests passing):
1. `001_role_security_policy.sql`
2. `002_learnova_master_schema.sql`
3. `003_storage_buckets.sql`
4. `004_social_foundation.sql`
5. `005_learning_foundation.sql`
6. `006_creator_community.sql`
7. `007_ai_learning_foundation.sql`
8. `008_adaptive_learning.sql`
9. `009_ai_safety_and_localization.sql`
10. `010_monetization_webhooks.sql`
11. `011_child_safety_and_privacy.sql`
12. `012_global_localization.sql`
13. `013_monetization_inbox_hardening.sql`

### 3.2 Gate C Execution Steps (Owner Authorized)
1. Take pre-migration baseline snapshot in Supabase Dashboard.
2. Link local CLI to staging project and push migrations:
   ```bash
   supabase link --project-ref <STAGING_PROJECT_REF>
   supabase db push --dry-run
   supabase db push
   ```
3. Verify RLS enabled on all public tables and verify `profiles_select_public` does NOT exist (replaced by `profiles_select_privacy_aware`).
4. Configure Supabase Auth URL configuration:
   - Site URL: `https://<STAGING_WEB_DOMAIN>`
   - Redirect URLs: `https://<STAGING_WEB_DOMAIN>/auth/callback`
5. Seed initial staging Admin and separate Child Safety Officer (`is_child_safety_officer = true` in `public.profile_safety_settings`).

**Gate C Rollback:** Execute corresponding `*_rollback.sql` scripts in reverse order (`013` -> `011`) or restore Supabase Point-in-Time Recovery (PITR) snapshot.

---

## 4. Gate D — Deployment & DNS Authorization

**Stop Condition:** Do not deploy containers, publish Vercel preview/staging, or modify DNS until Gate C passes.

### 4.1 Gate D Execution Steps (Owner Authorized)
1. **API Container (`apps/api/Dockerfile`):** Deploy to Railway/Fly.io with staging environment secrets injected. Confirm `NODE_ENV=production` and `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
2. **Web Frontend (`apps/web`):** Deploy to Vercel staging branch with `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` and `RATE_LIMIT_FAIL_CLOSED=true`.
3. **DNS Cutover:** Point staging CNAME records in Cloudflare (`staging.<domain>` -> Vercel, `staging-api.<domain>` -> Railway/Fly.io) with Proxied SSL (Full Strict).
4. **Live Smoke Test Execution:**
   ```bash
   ./scripts/staging-smoke-test.sh https://staging.<domain> https://staging-api.<domain>
   ```
5. **Backup Restore Drill:** Trigger manual Supabase backup and verify restoration into a temporary branch/project.

**Gate D Rollback:** Revert Vercel deployment to previous build (instant), rollback Railway/Fly.io container release, or pause Cloudflare DNS proxy.
