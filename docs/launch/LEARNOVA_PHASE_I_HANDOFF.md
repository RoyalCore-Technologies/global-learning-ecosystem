# LEARNOVA — PHASE I HANDOFF
## Full-Stack Production Hardening Roadmap & Staging Blockers

**Document ID:** `LEARNOVA-PHASE-I-HANDOFF-001`  
**Source Phase:** Phase H.2 — Local Staging Readiness & Integration Validation  
**Target Phase:** Phase I — Full-Stack Production Hardening & Pilot Readiness  
**Date:** November 27, 2026  

---

## 1. Entry Criteria for Phase I

Phase I must not begin production cutover until all Gate B–D blockers below are resolved, the Scenario 1 staging environment is deployed and verified live, and all 11 staging acceptance criteria in `LEARNOVA_STAGING_ACCEPTANCE_REPORT.md` pass.

---

## 2. Exact Remaining Blockers for Controlled Staging Activation

### Owner-Authorized Cloud & Billing Blockers (Gates B, C, D)
1. **Gate B Approval Packet Sign-Off:** Responsible Adult Account Holder and Platform Owner must sign [LEARNOVA_GATE_B_OWNER_APPROVAL_PACKET.md](file:///home/noush/global-learning-ecosystem/docs/launch/LEARNOVA_GATE_B_OWNER_APPROVAL_PACKET.md) (choosing Vercel Option A `$32/mo` non-commercial QA or Option B `$52/mo` commercial/team staging) and configure hard spending caps (Railway `$10` Hard Limit, Supabase Spend Cap `ON`, GCP Budget Alerts `$5/$10`).
2. **Cloud Resource & Secret Provisioning:** Provision isolated staging accounts/projects in `ap-south-1` (Supabase Pro, Railway, Vercel, Cloudflare R2, Paid GCP Gemini, Resend, Upstash Redis, Sentry) and inject secrets into GitHub `staging` Environment.
3. **Gate C Remote Database Migrations:** Execute `supabase db push` for migrations `001`–`013` against `learnova-staging-mumbai`, configure OAuth redirect URLs, and seed Admin + separate CSO (`is_child_safety_officer = true`).
4. **Gate D Deployment & Live Smoke Verification:** Deploy API + Web containers, configure Cloudflare DNS (`Full Strict`), run `./scripts/staging-smoke-test.sh`, and perform a live Supabase PITR backup restore drill.

### Technical Integration Gaps Identified in Phase H.2 (Must Be Wired Before Full Staging / Pilot Acceptance)
5. **Staging Env Parity in `env-validation.ts`:** `.env.staging.template` sets `NODE_ENV=production` alongside `STRIPE_SECRET_KEY=sk_test_*`, which `validatePaymentEnvironment()` rejects unless `PAYMENT_MODE=sandbox` is explicitly set (and `CORS_ORIGIN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_FAIL_CLOSED=true` are included).
6. **Transactional Email Adapter (`RESEND_API_KEY`):** `SafetyService` currently logs guardian consent dispatches rather than calling the Resend API; wire a Resend HTTP/SDK adapter before live guardian consent testing.
7. **Object Storage & Malware Scanning (`STORAGE_*`):** Cloudflare R2 keys in `.env.staging.template` have no active S3/R2 SDK consumer yet; wire R2/Supabase signed upload client and malware scanning before untrusted file uploads.
8. **Error Monitoring SDK (`NEXT_PUBLIC_SENTRY_DSN`):** Sentry DSN is templated, but `@sentry/nextjs` / `@sentry/node` are not yet initialized in `apps/web` or `apps/api`.
9. **Independent Legal & Safeguarding Review:** Formal review of DPDP Act 2023 (under-18), COPPA (<13), and UK AADC compliance is required before any real minors participate.

---

## 3. Verified Local Capabilities (Phase H.2 Baseline)

- **Monorepo Builds & Tests:** `apps/api` (`tsc`), `apps/web` (`next build`), and Vitest/PGlite suites across `@platform/types`, `@platform/db`, `@platform/api`, and `@platform/web`.
- **Demo Mode Isolation:** Hard-blocked across `demo-service.ts`, `middleware.ts`, and `/api/user/export/route.ts` whenever `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` or `NEXT_PUBLIC_DEMO_MODE=false`.
- **Upstash Redis REST Rate Limiter:** Real `fetch` pipeline adapter implemented in `apps/web/app/api/user/export/rate-limiter.ts` with verified fail-closed (`HTTP 503`) in production and graceful in-memory fallback in non-production.
- **Child Safety & Privacy Technical Controls:** 44/44 automated tests covering `CHILD` (<13) and `TEEN` (13–17) private defaults, adult-to-minor contact boundaries, 72h guardian consent TTL, revocation cascade, and `ChildSafetyOfficerGuard`.

---

## 4. Phase I Priority Workstreams (Post-Staging Acceptance)

1. **I1 — Scale Scenario 1 (~$32–$52/mo) -> Scenario 2 (~$175.50/mo)** for 3-school pilot (500 students, 20 educators, 50 guardians).
2. **I2 — Media Malware Scanning & Signed Upload Pipeline** (ClamAV / R2 webhook + MIME magic-byte inspection).
3. **I3 — Independent Legal, Privacy & Safeguarding Sign-Off** (DPDP Act 2023, COPPA, UK AADC, school delegation).
4. **I4 — Live Load, Chaos & Disaster Recovery Drills** (500-user k6 load test, Redis outage fail-closed test, timed PITR restore).
5. **I5 — Production Cutover & Pilot Onboarding** (Isolated `learnova-prod-mumbai` environment + trained CSO team).
