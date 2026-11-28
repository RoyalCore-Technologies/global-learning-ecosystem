# LEARNOVA — GATE B OWNER APPROVAL PACKET (FINAL)
## Phase K.0 Complete Account, Billing, Security & Legal Authorization Package

**Document ID:** `LEARNOVA-GATE-B-FINAL-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  
**Execution Status:** **NOT EXECUTED — PREPARED FOR AUTHORIZED ADULT ACCOUNT-HOLDER SIGN-OFF**  

> [!IMPORTANT]
> **Cost Estimate Disclaimer:** All dollar figures below are **planning estimates** derived from published provider pricing tiers as of Q4 2026 (not official commercial quotes). Do not activate billing until the Responsible Adult Account Holder signs each line item and enables hard spend caps.

---

## 1. Provider Accounts, Ownership & Cost/Overage Safeguards

| Service | Tier & Region | Planning Estimate / Mo | Max Exposure (With Caps) | Account Owner & Credential Scope | Overage & Risk Safeguard | Decision |
|---|---|---|---|---|---|---|
| **Supabase** | Pro (`ap-south-1`, 1 Micro) | ~$25.00 | ~$35.00 | Adult Account Holder; `service_role` backend-only; MFA ON | Spend Cap **ON** (blocks usage overages, **does NOT cover Compute/add-ons**; keep 1 Micro) | `[ ] Approved` |
| **Vercel** | `[ ] Hobby ($0 non-comm)` / `[ ] Pro ($20/seat)` | `$0` / `~$20.00` | `$0` / `~$25.00` | Adult Account Holder; `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` | Hobby is **non-commercial only** (hard-pauses); Pro requires $25 Spend Management cap | `[ ] Approved` |
| **Railway** | Hobby (512MB, APAC) | ~$5.00 | **$10.00 Hard Limit** | Adult Account Holder; `NODE_ENV=production` | $5 is credit only; **set mandatory $10 Hard Limit** (workloads stop at 100%) | `[ ] Approved` |
| **Cloudflare R2** | Standard Free (10 GB) | $0.00 | ~$2.00 | Adult Account Holder; bucket-scoped R/W token only | $0 egress; overages round up; enable $2 billing alert + file size caps | `[ ] Approved` |
| **Google Gemini** | Paid GCP Billing | ~$2.00 | **$10.00 Budget Cap** | Adult Account Holder; API-restricted `GEMINI_API_KEY` | **Free tier trains on prompts**; Paid tier + $5/$10 GCP budget alerts + `AI_FALLBACK_TO_LOCAL=true` | `[ ] Approved` |
| **Resend** | Free Tier (100/day) | $0.00 | $0.00 | Adult Account Holder; sending-only key on staging domain | Hard-stops with HTTP `429` at 100/day or 3,000/mo; $0 overage | `[ ] Approved` |
| **Upstash Redis** | Free Tier (`ap-south-1`) | $0.00 | $0.00 | Adult Account Holder; TLS + REST token in GitHub `staging` | 500k cmds/mo; `/api/user/export` fails closed (`503`) if unavailable | `[ ] Approved` |
| **Sentry** | Developer Free | $0.00 | $0.00 | Adult Account Holder; PII Data Scrubber ON | 5k errors/mo; drops excess; **Spike Protection = ON** | `[ ] Approved` |
| **Malware Worker** | Internal Container / R2 Hook | $0–$5.00 | Included in Railway/Cloud | Adult Account Holder; `MALWARE_SCANNER_TOKEN` | Fails closed (`SCAN_ERROR` blocks downloads) until deployed | `[ ] Approved` |

- **Total Option A (Non-Commercial Solo QA):** **~$32.00/mo** expected | **~$57.00/mo** max with hard caps.
- **Total Option B (Commercial / Team Staging):** **~$52.00/mo** expected | **~$82.00/mo** max with hard caps.

## 2. Backup, Migration, DNS & Legal Prerequisites
- **Database Backup & Recovery:** Supabase Pro daily backups + PITR; migrations `001`–`010` rely on PITR restore (`011`–`013` have `*_rollback.sql`).
- **DNS & Deployment:** Staging uses isolated subdomain (`staging.<domain>` / `staging-api.<domain>`) behind Cloudflare SSL `Full (Strict)` and GitHub `staging` Environment manual approval.
- **Legal & Safeguarding Gate:** **No real minors** may participate in staging until qualified counsel signs off on DPDP Act 2023 (<18), COPPA (<13), and UK AADC.

**Authorized Adult Account Holder Signature:** `______________________` **Date:** `__________`  
**Platform Owner Signature:** `______________________` **Date:** `__________`
