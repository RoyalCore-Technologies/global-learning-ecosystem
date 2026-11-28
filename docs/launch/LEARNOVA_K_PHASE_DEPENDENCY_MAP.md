# LEARNOVA — PHASE K DEPENDENCY MAP
## Critical Path from Local Readiness to Controlled Staging & Pilot

**Document ID:** `LEARNOVA-K-DEP-MAP-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  

---

```
[Local Engineering Complete (Phase K.0)]
       │
       ├──► [BLK-01 & BLK-06: Online Env w/ pnpm@9.15.9]
       │         ├─ pnpm install --lockfile-only
       │         ├─ pnpm install --frozen-lockfile
       │         ├─ pnpm audit --prod
       │         └─ pnpm --filter @platform/web lint + Playwright install
       │
       ├──► [BLK-02 Gate B: Adult Account Holder Sign-Off]
       │         └─ Create ap-south-1 accounts, set hard spend caps, inject GitHub staging secrets
       │
       ▼
[Gate C: Remote SQL Migrations (001–013) + Supabase Auth URLs + Admin/CSO Seed]
       │
       ▼
[Gate D: Deploy API (Railway) + Web (Vercel) + Malware Worker (BLK-05) + DNS]
       │
       ├──► [Run staging-smoke-test.sh (6/6) + PITR Restore Drill]
       ├──► [Run 14-Journey Playwright Staging Acceptance (BLK-07)]
       │
       ▼
[BLK-03: Independent Legal & Safeguarding Counsel Sign-Off (DPDP 2023 / COPPA / UK AADC)]
       │
       ▼
[Controlled Institutional Pilot Launch]
```
