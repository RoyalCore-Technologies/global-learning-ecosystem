# LEARNOVA — MASTER ROADMAP (SINGLE SOURCE OF TRUTH)

**Project:** Learnova — Where Knowledge Connects (`RoyalCore-Technologies/global-learning-ecosystem`)  
**Date:** 2026-11-28  
**Current Stage:** Stage 0 & Stage 1 (Local Git Checkpoint + Global Capability Audit Complete) → **Next:** Stage 2 (Networked CI & Dependency Closure)

---

## 1. Historical Milestones Preserved (Original Roadmap & H–N)

- **Original Foundation (M1–M6.1):** Role security (`001`), Master schema (`002`), Storage buckets (`003`), Social (`004`), Learning (`005`), Creator/Community (`006`), AI (`007`–`009`), Monetization (`010`).
- **Phases H–J (Hardening & Integration):** Child safety & privacy (`011`), Global localization (`012`), Monetization inbox hardening (`013`), Resend/R2/Sentry adapters, export route auth (`BLK-04` closed locally), settings/admin/messages wiring.
- **Phases K–N (Verification & Staging Prep):** Messaging persistence (`MessagesModule`, `BLK-08` closed locally), Admin telemetry (`GET /api/v1/reports/telemetry`), PGlite RLS/RPC tests (`messaging-rls.spec.ts`), `013` RPC `service_role` hardening, Playwright staging blueprint (`playwright.config.ts`, `e2e/staging-acceptance.spec.ts`), and CI workflow hardening (`.github/workflows/staging.yml`).

---

## 2. Dependency-Ordered Stages (0–7)

| Stage | Name | Status | Exit Gate |
| :---: | :--- | :--- | :--- |
| **0** | Repository & Project Control | **COMPLETE (Local Commit; Push Blocked Offline)** | Clean checkpoint commit on `main`, single Master Roadmap, Matrix, Dependency Graph, Blocker Register |
| **1** | Global Product Capability Audit | **COMPLETE (Local)** | 18 product areas audited against source/DB/tests; local gaps closed (`804` tests passing) |
| **2** | Engineering & Dependency Closure | **BLOCKED_EXTERNAL (Offline Runner)** | `pnpm-lock.yaml` repaired, `--frozen-lockfile`, `pnpm audit --prod`, ESLint + `pnpm lint`, Playwright Chromium install |
| **3** | Staging Infrastructure & Activation | **BLOCKED_EXTERNAL (Adult Approval)** | Adult-authorized Supabase (PITR + `001`–`013`), Redis, Resend, R2, Sentry, Malware Scanner, Sandbox Payments |
| **4** | Live Integration Verification | **BLOCKED_EXTERNAL (Requires Stage 3)** | Live Auth, DB/RLS, Storage, Email, Messaging, AI, Sandbox Webhooks, Creator flows verified |
| **5** | Browser Acceptance, Security & Perf | **BLOCKED_EXTERNAL (Requires Stage 2 & 4)** | Playwright desktop/mobile suite (`e2e/staging-acceptance.spec.ts`), recovery drill, security & perf tests pass |
| **6** | Independent Legal & Safeguarding Approval | **BLOCKED_EXTERNAL (Human Governance)** | Independent legal, privacy (GDPR/COPPA), child safeguarding, Terms/Privacy sign-off (`BLK-07`) |
| **7** | Production Readiness & Controlled Launch | **NOT_IMPLEMENTED (Requires Stage 5 & 6)** | Production infra, PITR, monitoring, owner deploy approval, controlled adult/pilot launch |
