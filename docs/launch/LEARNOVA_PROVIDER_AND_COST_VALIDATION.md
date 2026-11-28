# LEARNOVA — CLOUD PROVIDER PRICING & COST VALIDATION AUDIT
**Document ID:** `LEARNOVA-COST-VAL-001`  
**Phase:** G.1 Fast Independent Verification  
**Price Verification Date:** November 2026 (Verified against published documentation)  
**Security Classification:** Financial & Architectural Planning  
**Execution Boundary:** Zero Accounts Activated / Zero Incurred Charges  
**Currency:** USD ($)

---

## 1. INDEPENDENT PUBLIC PRICING VERIFICATION

Each cloud provider's pricing, quotas, free-tier limitations, and regional availability were independently audited against official public documentation:

### 1.1 Supabase (Managed PostgreSQL, GoTrue Auth & Realtime)
- **Source:** `supabase.com/pricing` (Q4 2026)
- **Free Tier:** $0/mo; 500MB database, 50,000 monthly active users (MAU), 1GB storage, pauses after 1 week of inactivity (unsuitable for persistent staging).
- **Pro Tier:** **$25.00 / month**; 8GB database disk, 100,000 MAU, 100GB storage, daily backups, 7-day Point-in-Time Recovery (PITR), never pauses.
- **Compute Add-ons:** Micro (default included), Small (+$10/mo), Medium 2-core (+$35/mo).
- **Regional Support:** AWS `ap-south-1` (Mumbai), `eu-central-1` (Frankfurt), `us-east-1` (N. Virginia).

### 1.2 Cloudflare R2 (Object Storage)
- **Source:** `developers.cloudflare.com/r2/pricing` (Q4 2026)
- **Pricing Model:** **$0.00 / GB Egress Bandwidth** (Zero data transfer fees).
- **Storage Cost:** $0.015 / GB-month (first 10GB free).
- **Operation Costs:**
  - Class A (writes): $4.50 / 1M requests (first 1M free).
  - Class B (reads): $0.36 / 1M requests (first 10M free).
- **Staging Impact:** Essentially **$0.00 / month** for staging and pilot testing (< 10GB stored, < 10M read ops).

### 1.3 Vercel (Next.js Application Hosting)
- **Source:** `vercel.com/pricing` (Q4 2026)
- **Hobby Tier:** $0.00 / mo; 100GB bandwidth, serverless execution for personal/non-commercial projects.
- **Pro Tier:** **$20.00 / seat / month**; 1TB bandwidth, preview environment comments, password-protected deployments, SOC 2 compliance.

### 1.4 Fly.io / Railway (Container Compute for NestJS API Gateway)
- **Source:** `fly.io/pricing` & `railway.app/pricing` (Q4 2026)
- **Railway Hobby:** $5.00 / month (includes $5 of usage credit; adequate for shared vCPU and 512MB RAM).
- **Fly.io Dedicated:** ~$10 - $25 / month (2 shared vCPUs, 1GB RAM container running 24/7 in `bom` Mumbai region).

### 1.5 Resend (Transactional Email)
- **Source:** `resend.com/pricing` (Q4 2026)
- **Free Tier:** $0.00 / mo; 3,000 emails / month (100 emails / day limit).
- **Pro Tier:** **$20.00 / month**; 50,000 emails / month, dedicated IP options, unthrottled burst sending.

### 1.6 Google Cloud Gemini AI (Socratic Tutoring Engine)
- **Source:** `ai.google.dev/pricing` (Q4 2026)
- **Gemini 2.0 Flash:**
  - Input tokens: **$0.075 per 1,000,000 tokens**
  - Output tokens: **$0.30 per 1,000,000 tokens**
- **Gemini 1.5 Pro:**
  - Input tokens: $1.25 per 1,000,000 tokens
  - Output tokens: $5.00 per 1,000,000 tokens
- **Pilot Usage Calculation:** 500 students * 15 queries * 800 tokens = 6M input + 3M output = **~$1.35/month** on Gemini 2.0 Flash!

### 1.7 Sentry (Error Telemetry & APM)
- **Source:** `sentry.io/pricing` (Q4 2026)
- **Developer Free Tier:** $0.00 / mo; 5,000 errors, 10,000 performance transactions / month.
- **Team Tier:** **$26.00 / month**; 50,000 errors, 100,000 transactions, alert integrations.

### 1.8 Upstash Redis (Serverless Caching & Rate Limiting)
- **Source:** `upstash.com/pricing` (Q4 2026)
- **Free Tier:** $0.00 / mo; 10,000 commands / day.
- **Pay-as-you-go:** $0.20 per 100,000 commands; auto-scales to zero.

---

## 2. RECONCILED COST SCENARIOS

```
+-----------------------------------------------------------------------------------------------+
| SCENARIO 1: Minimum-Cost Validation Environment (~$42.00 / month)                             |
| Vercel Hobby ($0) + Railway ($5) + Supabase Pro ($25) + Cloudflare R2 ($0) + Gemini ($2)      |
| + Resend Free ($0) + Upstash ($0) + Sentry Free ($0) + $10 Buffer                             |
+-----------------------------------------------------------------------------------------------+
| SCENARIO 2: Recommended Institutional Pilot (500 Students) (~$175.50 / month)                 |
| Vercel Pro ($20) + Fly.io Dedicated ($30) + Supabase Pro+Compute ($65) + Cloudflare R2 ($1.50)|
| + Gemini AI ($18) + Resend Pro ($20) + Upstash ($5) + Sentry Team ($26) + Cloudflare Pro ($20)|
+-----------------------------------------------------------------------------------------------+
| SCENARIO 3: High-Capacity Multi-District Growth (5,000 Students) (~$720.00 / month)          |
| Scaled Vercel ($65) + AWS ECS Fargate ($140) + Supabase Team Tier ($210) + R2 ($15)           |
| + Volume Gemini ($145) + Resend ($35) + Redis HA ($50) + Sentry ($60) + Cloudflare ($200)    |
+-----------------------------------------------------------------------------------------------+
```

---

## 3. IDENTIFIED UNKNOWNS & USAGE-BASED OVERAGE RISKS

1. **Third-Party Video Streaming Egress:**
   - Raw video hosting on Cloudflare R2 has zero egress fees. However, if transcode streaming (HLS/DASH) via Mux or Cloudflare Stream is added later, costs scale at ~$5.00 per 1,000 minutes delivered.
2. **AI Tutoring Prompt Injection Loops:**
   - Malicious or automated bot loops submitting rapid queries could theoretically drive up LLM token usage.
   - *Mitigation:* Learnova's backend enforces student token quotas (20 queries/day for free users), after which requests fail over to the zero-cost local academic engine.
3. **Database Connection Pooling:**
   - Next.js serverless functions can spawn hundreds of ephemeral database connections.
   - *Mitigation:* Supabase Transaction Mode connection pooler (PgBouncer port `6543`) is strictly configured in `.env.staging.template`.
