# LEARNOVA — GATE B OWNER & ACCOUNT-HOLDER APPROVAL PACKET
## Phase H.1 Account, Billing, Ownership & Security Authorization

**Document ID:** `LEARNOVA-GATE-B-APPROVAL-001`  
**Phase:** H.1 — Gate B Account & Billing Authorization Preparation  
**Date:** November 27, 2026  
**Execution Status:** **NOT EXECUTED — PREPARED FOR OWNER & ACCOUNT-HOLDER SIGN-OFF**  
**Primary Data Residency Region:** `ap-south-1` (Mumbai, India)  

> [!CAUTION]
> **NO ACCOUNTS CREATED / NO BILLING ACTIVATED:**  
> This packet is a pre-authorization brief. Zero cloud accounts, API keys, DNS records, or billing commitments have been created. All figures are based on verified published pricing as of November 2026 and must be reviewed by the authorized adult Account Holder and Platform Owner before Gate B begins.

---

## 1. Workstream 1 — Verified Provider Pricing, Limits & Maximum Exposure

### 1.1 Critical Risk Findings on "Free" & Low-Cost Tiers
1. **Vercel Hobby ($0) Commercial Restriction:** Vercel Hobby is strictly restricted to **personal, non-commercial use**. If Learnova staging is operated by a commercial entity, organization, or team, **Vercel Pro ($20/mo per seat)** is required by Vercel Terms of Service.
2. **Railway vs. Fly.io Cost-Control Comparison:**
   - **Railway Hobby ($5/mo)** includes $5 of usage credits, **not a $5 cap** — overages bill by the second, and Railway's **minimum configurable Hard Limit is $10/mo** (you cannot set a $5 hard limit).
   - **Fly.io** has **no built-in hard spend caps or native billing alerts**, and India (`bom`) outbound egress is **$0.12/GB** (6x NA/EU rates). **Recommendation:** Select **Railway** with a mandatory **$10/mo Hard Limit**.
3. **Supabase Spend Cap Excludes Compute:** Supabase Pro ($25/mo, includes $10 compute credit covering 1 Micro instance) turns Spend Cap **ON** by default for usage metrics (MAU, storage, egress, edge functions), **but Compute instances, extra disk/IOPS, and custom domains are NOT covered by the Spend Cap**.
4. **Google Gemini Free Tier Privacy Risk:** On the Google AI Studio Free Tier, **Google may use prompts, responses, and data for product improvement and human review**. Free Tier must **ONLY** be used with synthetic/dummy test data; any staging environment testing real user or minor-like data must link **Google Cloud Billing (Paid Tier)** with strict GCP budget alerts and app-level daily quotas.
5. **Cloudflare R2 & Upstash Redis:** Cloudflare R2 requires a payment method on file and rounds overages up to the next full GB/million operations with **no native hard cap**. Upstash Redis Free Tier requires no card and hard-caps at 500k commands/month.

### 1.2 Itemized Monthly & Maximum-Exposure Cost Table (Scenario 1 Validation)

| # | Provider & Recommended Tier | Region | Expected Monthly Cost | Realistic Max Exposure (With Controls) | Usage Limits & Overage Behavior |
|---|---|---|---|---|---|
| 1 | **Supabase** — Pro Plan (1 Micro Compute) | `ap-south-1` (Mumbai) | **$25.00** | **$35.00** | Includes $10 compute credit (1 Micro). Spend Cap ON blocks usage overages (MAU/egress/storage), but Compute/add-ons bill if manually scaled. |
| 2A | **Vercel** — Hobby *(Non-Commercial Solo QA Only)* | Global / `bom1` | **$0.00** | **$0.00** | 100 GB transfer, 1M invocations, 4 CPU-hrs. Hard-pauses on limit; $0 overage. *(Not allowed for commercial/team use).* |
| 2B | **Vercel** — Pro *(If Commercial / Team Staging)* | Global / `bom1` | *($20.00)* | *($25.00)* | Includes $20 usage credit + 1 TB transfer. Enable Spend Management cap at $25/mo. |
| 3 | **Railway** — Hobby Plan (API Container, 512MB) | `ap-southeast-1` / Nearest | **$5.00** | **$10.00** | $5 included usage credit; bills per second above $5. **Mandatory $10/mo Hard Limit** shuts down workloads at 100%. |
| 4 | **Cloudflare R2** — Standard Free Tier | Auto / APAC | **$0.00** | **$2.00** | 10 GB-mo, 1M Class A, 10M Class B, $0 egress. Overage: $0.015/GB, $4.50/M Class A, $0.36/M Class B (rounded up). |
| 5 | **Google Gemini** — Paid Tier (GCP Billing Linked) | Global API | **~$2.00** | **$10.00** | Paid tier excludes prompts from Google training. Enforces 10-min rolling spend limits; set GCP Budget Alert at $5/$10 + `AI_FALLBACK_TO_LOCAL=true`. |
| 6 | **Resend** — Free Tier | Global | **$0.00** | **$0.00** | 3,000 emails/mo, **100 emails/day** (midnight UTC reset). No overage billing; returns HTTP `429` when exceeded. |
| 7 | **Upstash Redis** — Free Tier | `ap-south-1` (Mumbai) | **$0.00** | **$0.00** | 1 DB, 250 MB, 500k cmds/mo, 10 GB bandwidth. No card required; if unavailable, `/api/user/export` fails closed (`HTTP 503`). |
| 8 | **Sentry** — Developer Free Tier | US/EU | **$0.00** | **$0.00** | 1 user, 5k errors/mo, 5M spans, 50 replays, 5 GB logs. Drops excess events; Spike Protection ON. |
| **TOTAL (Option A: Non-Commercial Solo QA)** | | | **$32.00 / mo** | **$57.00 / mo** | Within ~$42/mo expected baseline; $57/mo ceiling if all hard caps hit simultaneously. |
| **TOTAL (Option B: Commercial / Team Staging)** | | | **$52.00 / mo** | **$82.00 / mo** | Replaces Vercel Hobby ($0) with Vercel Pro ($20/mo + $25 Spend Management cap). |

*Sources verified Nov 2026: `supabase.com/pricing`, `vercel.com/pricing`, `docs.railway.com/reference/pricing`, `developers.cloudflare.com/r2/pricing`, `ai.google.dev/pricing`, `resend.com/pricing`, `upstash.com/pricing`, `sentry.io/pricing`.*

---

## 2. Workstream 2 — Account Ownership Matrix

All paid accounts, payment methods, and root credentials must be owned and controlled by an **appropriately authorized adult / legal account holder**.

| Role | Designated Person / Entity | Scope of Authority | Required Permissions & Constraints |
|---|---|---|---|
| **Responsible Account Holder** *(Authorized Adult)* | `[FILL: Legal Adult / Founder Name]` | Legal owner of all cloud accounts, payment cards, and billing agreements | Root account owner on Supabase, Vercel, Railway, Cloudflare, GCP/Gemini, Resend, Upstash, Sentry |
| **Billing Administrator** | `[FILL: Same as Account Holder or Finance Lead]` | Sets spend caps, hard limits, budget alerts, and reviews monthly invoices | Billing-only or Owner role; receives 50%/75%/90%/100% threshold alerts |
| **Project Owner** | `[FILL: Platform Owner Name]` | Approves Gate B/C/D transitions, GitHub `staging` environment deployments, and user access | GitHub Repo Admin + `staging` Environment Required Reviewer |
| **Technical Operator** | `[FILL: Lead Engineer / DevOps]` | Configures scoped CI/CD secrets, deploys staging, runs migrations/smoke tests | Least-privilege Developer/Member role (no billing card modification, no root account deletion) |
| **Recovery Contact** | `[FILL: Secondary Authorized Adult / Email]` | Account recovery, 2FA backup codes, and emergency incident escalation | Offline encrypted vault / hardware MFA backup; distinct from Technical Operator |

---

## 3. Workstream 3 — Security Preparation & Secret Hygiene

1. **Least-Privilege Credentials:**
   - **Supabase:** `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` stored **only** in GitHub `staging` Environment secrets and backend API runtime (never in `NEXT_PUBLIC_*` or frontend bundles).
   - **Cloudflare R2:** Create a bucket-scoped API token restricted to **Object Read & Write** on `learnova-staging-*` buckets only (no Account Admin or DNS edit permissions).
   - **Resend:** Create a **Sending-Access-Only** key scoped strictly to the verified staging domain.
   - **Google Gemini:** Restrict API key to **Generative Language API** only and bind to staging backend IP/server environment.
   - **Sentry:** Use public DSN (`NEXT_PUBLIC_SENTRY_DSN`) for client telemetry and scoped source-map upload auth token in CI only.
2. **GitHub Environments Secret Storage:**
   - Store all 45 staging keys in **GitHub Settings -> Environments -> `staging`**.
   - Enable **Required Reviewers** (Project Owner) and **Deployment Branches: `staging` only** so no PR or `main` commit can read staging secrets automatically.
3. **Key Rotation & Revocation:**
   - **Routine Rotation:** Every 90 days (or prior to Phase I promotion).
   - **Emergency Revocation:** Immediate revocation in provider console (< 15 minutes) followed by GitHub Environment secret update and container restart.
4. **Zero-Secret Hygiene & Staging Isolation:**
   - Secrets must **never** appear in Git commits, `.env.staging.template`, Next.js client bundles, application logs, audit reports, or chat.
   - Staging uses separate accounts/projects (`learnova-staging-*`) and `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` + `RATE_LIMIT_FAIL_CLOSED=true`.

---

## 4. Workstream 4 — Gate B Activation Sequence (8-Point Specification)

Execute only **after** Section 5 approvals are signed.

### Action B1 — Supabase (`ap-south-1` Mumbai)
1. **Provider & Account:** Supabase Organization owned by Responsible Account Holder.
2. **Resource:** Organization (Pro Plan) + Project `learnova-staging-mumbai` in `ap-south-1`.
3. **Permissions:** Org Owner to create project; copy `URL`, `anon`, `service_role`, `JWT Secret`, `DATABASE_URL`.
4. **Cost & Controls:** $25/mo base ($10 compute credit covers 1 Micro). Keep **Spend Cap = ON**; do **not** scale compute past Micro or add read replicas.
5. **Data Processed:** Staging user accounts, profiles, course/community metadata, minor-safety settings (synthetic/QA data only until legal review).
6. **Security Implications:** `service_role` bypasses RLS — strictly backend-only; enable MFA on Supabase Org.
7. **Verification:** Confirm project region = `ap-south-1`, Spend Cap = `ON`, and compute tier = `Micro`.
8. **Rollback/Deletion:** Pause or delete `learnova-staging-mumbai` project and downgrade Org to Free.

### Action B2 — Vercel (Web Frontend)
1. **Provider & Account:** Vercel account owned by Responsible Account Holder.
2. **Resource:** Project `learnova-web-staging` linked to `staging` branch (`apps/web`).
3. **Permissions:** Owner/Admin to link repo and set `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `RATE_LIMIT_FAIL_CLOSED=true`.
4. **Cost & Controls:** Hobby ($0, non-commercial solo QA only) OR Pro ($20/mo/seat + Spend Management cap at $25/mo).
5. **Data Processed:** SSR Next.js pages, `/api/user/export` route, public/session web requests.
6. **Security Implications:** Never expose server-only keys via `NEXT_PUBLIC_*`; disable Vercel Preview comments/logs on sensitive routes.
7. **Verification:** Confirm `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` in build env and Spend Management cap active (if Pro).
8. **Rollback/Deletion:** Delete Vercel project and revoke GitHub app installation.

### Action B3 — Railway (API Gateway Container)
1. **Provider & Account:** Railway Workspace owned by Responsible Account Holder.
2. **Resource:** Service `learnova-api-staging` built from `apps/api/Dockerfile` (512MB RAM).
3. **Permissions:** Workspace Owner to set billing limits and inject env vars.
4. **Cost & Controls:** Hobby ($5/mo base credit). **Mandatory:** Set Usage Hard Limit = **$10/mo** (minimum allowed) and email alerts at 75%/90%.
5. **Data Processed:** NestJS API requests, JWT validation, AI proxy, safety/moderation endpoints.
6. **Security Implications:** Enforce `NODE_ENV=production`, HTTPS-only ingress, and `env-validation.ts` startup checks.
7. **Verification:** Confirm Hard Limit = `$10` in Workspace Usage settings.
8. **Rollback/Deletion:** Remove service and cancel Hobby subscription.

### Action B4 — Cloudflare R2 (Object Storage)
1. **Provider & Account:** Cloudflare account owned by Responsible Account Holder.
2. **Resource:** 3 R2 buckets: `learnova-staging-avatars`, `learnova-staging-courses`, `learnova-staging-submissions`.
3. **Permissions:** R2 API Token scoped strictly to **Object Read & Write** on those 3 buckets only.
4. **Cost & Controls:** Free tier (10 GB, 1M Class A, 10M Class B, $0 egress). Set Cloudflare billing alert at $2/mo; enforce app upload size caps.
5. **Data Processed:** Course PDFs, avatars, staging submission test files (no untrusted public uploads until malware scanner active).
6. **Security Implications:** Keep `courses` and `submissions` buckets private (signed URLs only); enable CORS strictly for staging domain.
7. **Verification:** Confirm buckets exist and token fails if tested against non-staging buckets.
8. **Rollback/Deletion:** Revoke R2 API token and empty/delete all 3 buckets.

### Action B5 — Google Gemini API (AI Socratic Assistant)
1. **Provider & Account:** Google Cloud / Google AI Studio project owned by Responsible Account Holder.
2. **Resource:** Dedicated GCP project `learnova-staging-ai` with Generative Language API enabled and 1 scoped `GEMINI_API_KEY`.
3. **Permissions:** API key restricted to Generative Language API; GCP Billing Admin sets budget.
4. **Cost & Controls:** Link GCP Billing (so prompts are NOT used for training); set GCP Budget Alerts at $5 and $10/mo + RPM/RPD quota caps; keep `AI_FALLBACK_TO_LOCAL=true`.
5. **Data Processed:** Staging Socratic tutoring prompts (scrubbed of PII by `AiSafetyService`).
6. **Security Implications:** Paid tier prevents training-data retention; key must never reach `apps/web` client bundle.
7. **Verification:** Confirm key is backend-only (`apps/api`) and GCP budget alert is active.
8. **Rollback/Deletion:** Delete API key in Google Cloud Console and unlink billing.

### Action B6 — Resend (Transactional & Guardian Consent Email)
1. **Provider & Account:** Resend account owned by Responsible Account Holder.
2. **Resource:** Staging domain verification (`SPF`, `DKIM`, `DMARC`) + 1 Sending-Only API key.
3. **Permissions:** Sending access restricted to staging domain only.
4. **Cost & Controls:** Free Tier ($0/mo; 3,000/mo, 100/day hard cap with HTTP `429` stop and $0 overage).
5. **Data Processed:** Guardian consent invitation links (72h TTL) and account verification emails.
6. **Security Implications:** Never log raw consent tokens; enforce DKIM/SPF to prevent spoofing.
7. **Verification:** Confirm domain status = `Verified` and plan = `Free`.
8. **Rollback/Deletion:** Revoke API key and remove staging domain from Resend.

### Action B7 — Upstash Redis (`ap-south-1` Mumbai)
1. **Provider & Account:** Upstash account owned by Responsible Account Holder.
2. **Resource:** Serverless Redis database `learnova-staging-redis` in `ap-south-1` (TLS enabled).
3. **Permissions:** Database connection string (`rediss://...`) stored in GitHub `staging` secrets.
4. **Cost & Controls:** Free Tier ($0/mo, no card, 250 MB, 500k cmds/mo). `/api/user/export` fails closed (`HTTP 503`) if quota exhausted.
5. **Data Processed:** Rate-limiting counters and ephemeral cache keys (zero PII).
6. **Security Implications:** Enforce TLS (`rediss://`) and `RATE_LIMIT_FAIL_CLOSED=true`.
7. **Verification:** Confirm region = `ap-south-1` and plan = `Free`.
8. **Rollback/Deletion:** Delete Redis database in Upstash console.

### Action B8 — Sentry (Error Monitoring)
1. **Provider & Account:** Sentry account owned by Responsible Account Holder.
2. **Resource:** 2 projects (`learnova-web-staging`, `learnova-api-staging`) under Developer Free plan.
3. **Permissions:** DSNs for runtime; scoped CI token for source maps.
4. **Cost & Controls:** Developer Free ($0/mo; 1 user, 5k errors/mo; drops excess events with $0 overage). Confirm **Spike Protection = ON**.
5. **Data Processed:** Sanitized stack traces and error metadata (enable PII scrubbing in Sentry project settings).
6. **Security Implications:** Enable "Data Scrubber" to strip auth headers, cookies, and tokens from error payloads.
7. **Verification:** Confirm Spike Protection = `ON` and PII Data Scrubber = `ON`.
8. **Rollback/Deletion:** Delete projects in Sentry dashboard.

---

## 5. Workstream 5 — Per-Provider Gate B Approval Register

**Instructions:** The Responsible Adult Account Holder and Platform Owner must review and sign off each line item individually before any Gate B action is executed.

| Provider / Item | Tier & Region | Approved Ceiling | Account Owner | Credential Scope | Decision | Sign-Off & Date |
|---|---|---|---|---|---|---|
| **1. Supabase** | Pro (`ap-south-1`, Micro, Spend Cap ON) | **$35.00/mo** | `[ ] Confirmed` | `service_role` backend-only; MFA ON | `[ ] Approved  [ ] Rejected` | `_____________` |
| **2. Vercel** | `[ ] Hobby ($0 non-comm)` / `[ ] Pro ($20/seat)` | **`$0` / `$25.00/mo`** | `[ ] Confirmed` | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` | `[ ] Approved  [ ] Rejected` | `_____________` |
| **3. Railway** | Hobby (512MB, **Hard Limit $10**) | **$10.00/mo** | `[ ] Confirmed` | Backend API runtime only | `[ ] Approved  [ ] Rejected` | `_____________` |
| **4. Cloudflare R2** | Standard Free Tier (10 GB) | **$2.00/mo** | `[ ] Confirmed` | Scoped Object R/W on 3 staging buckets | `[ ] Approved  [ ] Rejected` | `_____________` |
| **5. Google Gemini** | Paid GCP Billing (Budget Alert $10) | **$10.00/mo** | `[ ] Confirmed` | Gen Language API only; backend-only | `[ ] Approved  [ ] Rejected` | `_____________` |
| **6. Resend** | Free Tier (100/day hard cap) | **$0.00/mo** | `[ ] Confirmed` | Sending-only on staging domain | `[ ] Approved  [ ] Rejected` | `_____________` |
| **7. Upstash Redis** | Free Tier (`ap-south-1`) | **$0.00/mo** | `[ ] Confirmed` | TLS `rediss://`; `FAIL_CLOSED=true` | `[ ] Approved  [ ] Rejected` | `_____________` |
| **8. Sentry** | Developer Free (Spike Protection ON) | **$0.00/mo** | `[ ] Confirmed` | DSN + PII Scrubber ON | `[ ] Approved  [ ] Rejected` | `_____________` |
| **9. GitHub Env** | `staging` Environment (45 keys) | **$0.00/mo** | `[ ] Confirmed` | Required Reviewer + `staging` branch only | `[ ] Approved  [ ] Rejected` | `_____________` |

**Overall Gate B Authorization:**
- **Selected Vercel Mode:** `[ ] Option A: Non-Commercial Solo QA ($32 expected / $57 max)` | `[ ] Option B: Commercial / Team Staging ($52 expected / $82 max)`
- **Responsible Adult Account Holder Signature:** `___________________________` **Date:** `____________`
- **Platform Owner Signature:** `___________________________` **Date:** `____________`
