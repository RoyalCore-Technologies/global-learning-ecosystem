# LEARNOVA — STAGING & PILOT INFRASTRUCTURE COST MODEL
**Document ID:** `LEARNOVA-COST-MODEL-001`  
**Phase:** G Controlled Staging Preparation  
**Currency:** USD ($)  
**Effective Date:** November 2026  
**Disclaimer:** All figures are architectural projections based on standard published provider pricing as of Q4 2026. These do not constitute commercial contractual quotes or guaranteed service rates.

---

## 1. THREE STAGING & PILOT COST SCENARIOS

```
+---------------------------------------------------------------------------------------------------+
| SCENARIO 1: Minimum-Cost Validation Environment (~$42 / month)                                    |
| Purpose: Developer staging, CI/CD validation, automated smoke tests, internal QA team (1-10 users)|
+---------------------------------------------------------------------------------------------------+
| SCENARIO 2: Recommended Institutional Pilot Environment (~$175 / month)                          |
| Purpose: Controlled pilot across 3 institutions (500 students, 20 educators, 50 guardians)        |
+---------------------------------------------------------------------------------------------------+
| SCENARIO 3: Higher-Capacity Growth Environment (~$720 / month)                                    |
| Purpose: Full multi-school rollout (5,000 students, 200 educators, 500 guardians, HA redundancy)   |
+---------------------------------------------------------------------------------------------------+
```

---

## 2. DETAILED BREAKDOWN ACROSS COST SCENARIOS

### Scenario 1: Minimum-Cost Validation Environment (Internal QA & CI/CD)
*Designed for zero wasted spend while testing all 14 user journeys and CI/CD pipelines.*

| Component | Provider & Tier | Fixed Cost / Mo | Usage-Based Cost / Mo | Total Monthly |
| :--- | :--- | :---: | :---: | :---: |
| **Web Frontend** | Vercel (Hobby Tier) | $0.00 | $0.00 (within 100GB edge bandwidth) | **$0.00** |
| **API Gateway** | Railway / Fly.io (Hobby / 1 Shared vCPU, 512MB RAM) | $5.00 | $0.00 | **$5.00** |
| **Database & Auth** | Supabase Pro Plan (Required for PITR & no pause) | $25.00 | $0.00 (within 8GB disk) | **$25.00** |
| **Object Storage** | Cloudflare R2 (Free Tier) | $0.00 | $0.00 (under 10GB, zero egress) | **$0.00** |
| **AI LLM Inference** | Google Gemini 2.0 Flash (Dev API key) | $0.00 | ~$2.00 (QA test queries) | **$2.00** |
| **Transactional Email** | Resend (Free Tier) | $0.00 | $0.00 (under 3,000 emails/mo) | **$0.00** |
| **Cache & Rate Limit** | Upstash Serverless Redis (Free Tier) | $0.00 | $0.00 (under 10k cmds/day) | **$0.00** |
| **Error Monitoring** | Sentry (Developer Free Tier) | $0.00 | $0.00 (under 5k errors/mo) | **$0.00** |
| **Cloudflare Security** | Cloudflare Free Plan | $0.00 | $0.00 | **$0.00** |
| **Scenario 1 Total** | — | **$30.00** | **~$12.00 (buffer)** | **~$42.00 / mo** |

---

### Scenario 2: Recommended Institutional Pilot Environment (500 Students, 20 Educators)
*Sized for the 3-school pilot with daily active learning, Socratic AI assistance, and guardian token redemption.*

#### Capacity & Usage Assumptions:
- **Active User Base:** 500 students + 20 educators + 50 guardians = 570 total users.
- **AI Tutoring Usage:** 15 Socratic queries per student per month = 7,500 total queries.
  - Average query context: 800 tokens input, 400 tokens output.
  - Total AI Tokens: 6,000,000 input tokens + 3,000,000 output tokens / month.
  - Gemini 2.0 Flash Pricing: $0.075 / 1M input ($0.45) + $0.30 / 1M output ($0.90) = **~$1.35/mo** base + margin buffer.
- **Transactional Emails:** 3 emails/student/mo + guardian consent dispatches = ~2,200 emails / month (covered by Resend tier).
- **Media Storage:** 50GB course PDFs and student submissions; zero egress fee with Cloudflare R2 ($0.75/mo storage).

| Component | Provider & Tier | Fixed Cost / Mo | Usage-Based Cost / Mo | Total Monthly |
| :--- | :--- | :---: | :---: | :---: |
| **Web Frontend** | Vercel Pro Plan (SLA, team collaboration) | $20.00 | $0.00 (within 1TB bandwidth) | **$20.00** |
| **API Gateway** | Fly.io (2 dedicated vCPUs, 2GB RAM container) | $25.00 | $5.00 (health check traffic) | **$30.00** |
| **Database & Auth** | Supabase Pro Plan + Compute Add-on (2 Core CPU) | $25.00 + $35.00 | $5.00 (extra IOPS / storage) | **$65.00** |
| **Object Storage** | Cloudflare R2 (100GB stored, zero egress) | $0.00 | ~$1.50 (storage beyond free 10GB) | **$1.50** |
| **AI LLM Inference** | Google Gemini 2.0 Flash + 1.5 Pro hybrid | $0.00 | ~$18.00 (volume tutoring + safety) | **$18.00** |
| **Transactional Email** | Resend Pro Plan (Reliable inbox delivery) | $20.00 | $0.00 (under 50,000 emails/mo) | **$20.00** |
| **Cache & Rate Limit** | Upstash Redis (Pay-as-you-go) | $0.00 | ~$5.00 (session rate-limiting) | **$5.00** |
| **Error Monitoring** | Sentry Team Plan (Alerts & performance tracing) | $26.00 | $0.00 | **$26.00** |
| **Security Edge** | Cloudflare Pro (Web Application Firewall rules) | $20.00 | $0.00 | **$20.00** |
| **Scenario 2 Total** | — | **$146.00** | **~$29.50** | **~$175.50 / mo** |

---

### Scenario 3: Higher-Capacity Growth Environment (5,000 Students, 200 Educators)
*Sized for platform expansion across multiple districts with High Availability (HA).*

| Component | Provider & Tier | Fixed Cost / Mo | Usage-Based Cost / Mo | Total Monthly |
| :--- | :--- | :---: | :---: | :---: |
| **Web Frontend** | Vercel Enterprise / Pro Scaled | $40.00 | $25.00 (edge functions + bandwidth) | **$65.00** |
| **API Gateway** | AWS ECS Fargate (2 Tasks, 4 vCPU, 8GB RAM, ALB) | $120.00 | $20.00 (ALB bandwidth) | **$140.00** |
| **Database & Auth** | Supabase Team Tier (4 Core Dedicated Compute + PITR) | $180.00 | $30.00 (storage + replica) | **$210.00** |
| **Object Storage** | Cloudflare R2 (1TB storage, zero egress fees) | $0.00 | $15.00 (1TB storage cost) | **$15.00** |
| **AI LLM Inference** | Google Gemini API (75,000 queries/mo) | $0.00 | ~$145.00 (volume Socratic tokens) | **$145.00** |
| **Transactional Email** | Resend Pro (50,000 emails) | $20.00 | $15.00 (overage tier) | **$35.00** |
| **Cache & Rate Limit** | Upstash Redis High Availability Tier | $40.00 | $10.00 | **$50.00** |
| **Error Monitoring** | Sentry Business Plan (APM, custom dashboards) | $60.00 | $0.00 | **$60.00** |
| **Security Edge** | Cloudflare Business Plan (PCI compliance, DDoS SLA)| $200.00 | $0.00 | **$200.00** |
| **Scenario 3 Total** | — | **$460.00** | **~$260.00** | **~$720.00 / mo** |

---

## 3. IMPORTANT EXCLUSIONS & RISK OVERAGE CONTROLS

1. **Third-Party Video Streaming:**
   - Pre-recorded course lectures hosted on Cloudflare Stream or Mux are estimated separately (~$5.00 / 1,000 minutes streamed).
   - In the initial pilot, video is embedded from verified educational sources (YouTube Unlisted / Vimeo) or stored as raw MP4 on Cloudflare R2 ($0 egress).
2. **AI Quota Hard-Caps:**
   - To eliminate unexpected invoice spikes, the backend enforces a hard monthly token quota per student account:
     - Free tier learners: Maximum 20 Socratic queries / day.
     - Pro tier learners: Maximum 100 Socratic queries / day.
     - When token budget is reached, queries gracefully fall back to Learnova's zero-cost Local Academic Engine.
