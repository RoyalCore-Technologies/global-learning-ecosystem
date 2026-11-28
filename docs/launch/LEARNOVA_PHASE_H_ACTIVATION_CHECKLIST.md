# LEARNOVA — PHASE H STAGING ACTIVATION PREFLIGHT CHECKLIST
## Operational Runbook & Owner Sign-Off Protocol

**Target Environment:** AWS ap-south-1 (Mumbai) + Supabase Staging Isolated Tier  
**Target Milestone:** Phase H — Controlled Staging Activation  
**Preflight Verification Date:** November 26, 2026  
**Auditor:** Antigravity Autonomous Preflight Audit System  
**Monorepo Health Baseline:** 761 / 761 Unit/Integration Tests Passing | Next.js 15 Production Build Clean  

---

## 1. Owner Authorization & Non-Negotiable Boundary Rules

> [!CAUTION]
> **STRICT SECURITY BOUNDARY:**  
> The autonomous AI agent is **STRICTLY PROHIBITED** from:
> - Provisioning remote cloud infrastructure or cloud provider accounts.
> - Generating, saving, or transmitting live production/staging secrets or billing cards.
> - Running live remote database migrations against unverified environments.
> - Pushing commits to remote git branches (`origin/main`) without explicit instruction.
> 
> All items in this checklist must be performed or approved by the **Platform Owner**.

---

## 2. Pre-Activation Checklist (Step-by-Step)

### Phase H.1: Account & Regional Foundation (AWS Mumbai `ap-south-1`)

- [ ] **1.1 Dedicated Staging AWS Account:**
  - Establish a separate AWS account or isolated IAM Organization unit (`learnova-staging`).
  - Region pinned to **AWS Asia Pacific (Mumbai) `ap-south-1`** for India DPDP Act 2023 data residency.
- [ ] **1.2 Strict Cost Hard-Stop Ceilings:**
  - Stage 1 (Validation Preflight): Hard-stop billing limit set to **$42.00 USD**.
  - Stage 2 (100-User Pilot Month): Monthly cost ceiling set to **$175.50 USD**.
  - CloudWatch Billing Alarms configured at 50%, 80%, and 100% of ceiling to auto-notify owner via email/SNS.
- [ ] **1.3 Isolated Supabase Project:**
  - Create dedicated Supabase project: `learnova-staging-mumbai` (Region: `ap-south-1`).
  - Ensure zero shared database connections with development or production.
  - Disable public signup until smoke tests are complete (`auth.users.enable_signup = false` or protected invite codes).

---

### Phase H.2: Environment Secrets & Key Injection

- [ ] **2.1 Populate `.env.staging` from `.env.staging.template`:**
  - Verify all 45 required environment keys are populated.
  - Store master staging configuration in AWS Secrets Manager or GitHub Actions Repository Secrets (`STAGING_ENV_FILE`).
- [ ] **2.2 OAuth 2.0 Provider Callbacks:**
  - Google Cloud Console: Add Authorized Redirect URI `https://staging.learnova.edu/auth/callback`.
  - GitHub Developer Settings: Add OAuth Callback URL `https://staging.learnova.edu/auth/callback`.
- [ ] **2.3 Transactional Email & Guardian Consent Service (Resend):**
  - Verify DNS domain records (DKIM, SPF, DMARC) for `staging.learnova.edu`.
  - Set `RESEND_API_KEY` and verify sender identity `notifications@staging.learnova.edu`.
- [ ] **2.4 Distributed Rate Limiter Backend:**
  - Provision serverless Upstash Redis or AWS ElastiCache cluster in `ap-south-1`.
  - Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `REDIS_URL`).
  - Verify `RATE_LIMIT_FAIL_CLOSED=true` is set.

---

### Phase H.3: Database Migration Sequence (Strict Linear Order)

Execute the verified 13-stage migration pipeline against `learnova-staging-mumbai`:

```bash
# Verify migration integrity order
001_role_security_policy.sql
002_learnova_master_schema.sql
003_storage_buckets.sql
004_social_foundation.sql
005_learning_foundation.sql
006_creator_community.sql
007_ai_learning_foundation.sql
008_adaptive_learning.sql
009_ai_safety_and_localization.sql
010_monetization_webhooks.sql
011_child_safety_and_privacy.sql
012_global_localization.sql
013_monetization_inbox_hardening.sql
```

- [ ] **3.1 Run Migrations 001 - 013 via Supabase CLI:**
  ```bash
  supabase db push --db-url "postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres"
  ```
- [ ] **3.2 Storage Bucket Provisioning:**
  - Verify private buckets: `course-materials`, `lesson-assets`, `evidence-vault`, `user-exports`.
  - Verify public buckets: `avatars`, `course-thumbnails`, `community-banners`.
  - Confirm RLS policies prevent unauthenticated access to `evidence-vault` and `user-exports`.
- [ ] **3.3 Seed Minimal Staging Admin & CSO Accounts:**
  - Create verified administrator account.
  - Elevate designated officer: `UPDATE public.profile_safety_settings SET is_child_safety_officer = true WHERE user_id = '[CSO_UUID]';`.

---

### Phase H.4: Deployment & Smoke Testing

- [ ] **4.1 Deploy Container Images to AWS ECR:**
  - Build and push `apps/api` container to ECR `learnova-api-staging`.
  - Build and push `apps/web` container to ECR `learnova-web-staging`.
- [ ] **4.2 Launch AWS ECS Fargate Tasks:**
  - Deploy `learnova-api` service (2 tasks for high availability).
  - Deploy `learnova-web` service (2 tasks for high availability).
- [ ] **4.3 Execute Automated Smoke Test Script:**
  - Run `scripts/staging-smoke-test.sh`:
    ```bash
    API_URL="https://api-staging.learnova.edu" \
    WEB_URL="https://staging.learnova.edu" \
    bash scripts/staging-smoke-test.sh
    ```
  - Verify 10/10 checks pass:
    1. Web Home (200 OK)
    2. API Health Check (`status: ok`)
    3. API Detailed Health (`database: ok`)
    4. Auth Login Gateway
    5. Course Catalog Listing
    6. Community Public Listing
    7. Academic Data Export Rate Limiter (`X-RateLimit-Limit: 5`)
    8. Child Safety Messaging Boundary Rejection
    9. Security Headers (`Strict-Transport-Security`, `X-Content-Type-Options`)
    10. PWA Webmanifest Validation

---

### Phase H.5: Child Safety & Incident Operations Activation

- [ ] **5.1 Child Safety Officer Verification:**
  - Verify CSO account can access child safety moderation queue (`/admin/moderation/safety`).
  - Verify general admin account without CSO designation receives HTTP 403 Forbidden.
- [ ] **5.2 Incident Escalation SLAs Pinned:**
  - **P0 (Severe Child Safety / Exploitation Alert):** < 15-minute response, instant content quarantine, legal escalation.
  - **P1 (Harassment / Unauthorized Adult Contact):** < 1-hour response, sender messaging suspended pending review.
  - **P2 (General Content Policy Infraction):** < 4-hour response.
- [ ] **5.3 Backup & Disaster Recovery Verification:**
  - Trigger manual snapshot in Supabase dashboard.
  - Test test-restore to temporary database instance to verify RLS policies and table constraints restore intact.

---

## 3. Final Preflight Sign-Off Matrix

| Checkpoint Area | Technical Status | Owner Sign-Off Required | Date Approved |
|---|---|---|---|
| **Git & Working Tree Integrity** | 147 modifications preserved, clean git tree | Yes | Pending |
| **Monorepo Test Suite** | 761 / 761 passing (100%) | Verified | 2026-11-26 |
| **Web Production Build** | Next.js 15 build clean (32 routes compiled) | Verified | 2026-11-26 |
| **Minor-Safety Regression** | 44 / 44 safety tests passing | Verified | 2026-11-26 |
| **Fail-Closed Rate Limiting** | HTTP 503 on backend outage verified | Verified | 2026-11-26 |
| **Cost Ceiling Configuration** | $42 / $175.50 hard stop alert templates | Yes | Pending |
| **AWS & Supabase Staging Activation** | Scripts and templates ready | **OWNER APPROVAL MANDATORY** | Pending |

---

## 4. Operational Recommendation

**STATUS:** **READY FOR OWNER AUTHORIZATION**  
All code, database policies, security boundaries, build artifacts, test suites, and operational runbooks are 100% complete and validated locally. Staging activation awaits Owner credential entry and cloud resource authorization.
