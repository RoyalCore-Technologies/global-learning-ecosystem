# LEARNOVA — STAGING ACTIVATION RUNBOOK
## Phase K.0 Exact Step-by-Step Activation Sequence (Gates B, C, D)

**Document ID:** `LEARNOVA-STAGING-RUNBOOK-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  

---

## 1. Pre-Activation (Online Engineering Prerequisite — BLK-01 & BLK-06)
1. In an online environment with `pnpm@9.15.9`:
   ```bash
   pnpm install --lockfile-only
   pnpm install --frozen-lockfile
   pnpm audit --prod
   pnpm --filter @platform/web lint
   ```
2. Verify zero critical/high unresolved vulnerabilities before proceeding to Gate B.

## 2. Gate B — Account Creation, Billing Caps & Secrets (Owner Authorized)
1. Sign `LEARNOVA_GATE_B_OWNER_APPROVAL_PACKET_FINAL.md`.
2. Provision isolated staging services in `ap-south-1` (Mumbai) and enable all hard spend caps (Supabase Spend Cap ON, Railway $10 Hard Limit, GCP $5/$10 Budget Alerts, Sentry Spike Protection ON).
3. Populate all variables from `.env.staging.template` (49 sanitized keys including `PAYMENT_MODE=sandbox`, `CORS_ORIGIN`, `UPSTASH_REDIS_REST_*`, `RATE_LIMIT_FAIL_CLOSED=true`, `MALWARE_SCANNER_URL/TOKEN`, `SENTRY_DSN`) into **GitHub Settings -> Environments -> `staging`** (Required Reviewer = Project Owner).

## 3. Gate C — Database Migrations & Auth Configuration (Owner Authorized)
1. Take baseline snapshot in Supabase Dashboard (`learnova-staging-mumbai`).
2. Run `supabase link --project-ref <REF> && supabase db push --dry-run && supabase db push` (migrations `001`–`013`).
3. Configure Supabase Auth Site URL & Redirect URLs (`https://staging.<domain>/auth/callback`).
4. Seed 1 Admin and 1 separate Child Safety Officer (`is_child_safety_officer = true`).

## 4. Gate D — Deployment, DNS & Acceptance Verification (Owner Authorized)
1. Deploy API container (`apps/api/Dockerfile`) to Railway and Web (`apps/web`) to Vercel (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`).
2. Configure Cloudflare DNS CNAMEs with SSL `Full (Strict)`.
3. Run live health & smoke tests: `./scripts/staging-smoke-test.sh https://staging.<domain> https://staging-api.<domain>`.
4. Execute PITR backup restore drill into temporary branch/project and run the 14-journey Playwright browser suite against live staging.
