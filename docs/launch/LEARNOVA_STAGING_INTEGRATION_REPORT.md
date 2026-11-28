# LEARNOVA — STAGING INTEGRATION REPORT
## Workstreams H1–H6 Local Integration Readiness & Adapter Verification

**Document ID:** `LEARNOVA-STAGING-INTEGRATION-001`  
**Phase:** H — Controlled Staging Activation  
**Date:** November 26, 2026  
**Status:** **Lane A Local Integration Complete | Lane B Cloud Integration Pending Owner Authorization**  

---

## 1. Executive Summary

This report documents the technical integration state of Learnova's backend (`@platform/api`), frontend (`@platform/web`), database (`@platform/db`), and shared types (`@platform/types`) in preparation for staging activation. All local adapters, environment validation, fail-closed guards, and demo-mode isolation boundaries are implemented and verified. External cloud integrations remain **unconnected** pending Owner execution of Gates B–D.

---

## 2. Workstream Integration Status

### H1 — Infrastructure & Environment Configuration
- **Template Inventory:** `.env.staging.template` defines 45 sanitized configuration keys across 10 sections (Runtime, Supabase, Feature Flags, Cloudflare R2 Storage, Gemini AI, Resend Email, Upstash Redis, Sentry, Stripe Test Sandbox, Child Safety).
- **Secrets Hygiene:** Zero live secrets, API keys, or credentials exist in the repository.
- **Cost & Region Alignment:** Configured for `ap-south-1` (Mumbai) under Scenario 1 (~$42/mo planning estimate).

### H2 — Database & Authentication Integration
- **Migration Pipeline:** 13 SQL migrations (`001` through `013`) plus rollback scripts (`011`, `012`, `013`) verified locally on PGlite (`@platform/db`).
- **Supabase Auth & JWT:** `apps/api/src/config/env-validation.ts` validates required Supabase URL, Anon Key, Service Role Key, and JWT Secret at startup.
- **RLS & Privacy Boundaries:** Verified `profiles_select_privacy_aware`, `can_send_direct_message`, `redeem_guardian_consent_token`, `revoke_guardian_consent`, and `execute_user_privacy_tombstone`.

### H3 — Backend & Frontend Integration + Demo Isolation
- **Demo Mode Isolation Hardening (Completed in Phase H):**
  - Updated `apps/web/lib/demo/demo-service.ts` (`isDemoModeActive()`) and `apps/web/app/api/user/export/route.ts` (`handleExport()`) so that when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` or `NEXT_PUBLIC_DEMO_MODE=false` (as configured in `.env.staging.template` and `.github/workflows/staging.yml`), **demo mode is strictly locked out** — even if `?demo=true` is appended to URLs or stored in `sessionStorage`.
  - Verified with new unit test in `apps/web/app/api/user/export/route.spec.ts` returning HTTP `401 UNAUTHORIZED`.
- **Rate Limiter Fail-Closed Policy:**
  - `/api/user/export` uses decoupled `rate-limiter.ts` enforcing 5 requests/hour and returning HTTP `503 RATE_LIMITER_UNAVAILABLE` with `Retry-After: 60` when distributed rate limiting fails under strict policy.
- **Builds Verified:**
  - `apps/api`: `tsc -p tsconfig.build.json` compiled cleanly (0 errors).
  - `apps/web`: `next build` compiled cleanly (32 routes, 0 errors).

### H4 — AI, Email & Media Adapters
- **AI Provider (`apps/api/src/ai/`):**
  - `AcademicAiProvider` integrates Google Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.0-flash`) with `AI_FALLBACK_TO_LOCAL=true` graceful fallback to the local Socratic engine when provider keys are absent or quotas are hit.
  - `AiSafetyService` enforces age-appropriate guardrails (`CHILD`, `TEEN`, `ADULT`, `UNKNOWN`).
  - Client-side code never receives `GEMINI_API_KEY`.
- **Email & Guardian Consent (`apps/api/src/safety/safety.service.ts`):**
  - Generates 32-byte cryptographic consent tokens, stores only SHA-256 hashes, enforces 72-hour expiration, and queues out-of-band dispatch to `guardian_email` (ready for Resend adapter upon Gate B key injection).
- **Media Storage (`packages/db/migrations/003_storage_buckets.sql` & `.env.staging.template`):**
  - Bucket isolation separates public avatars/thumbnails from private `course-materials`, `evidence-vault`, and `user-exports`.
  - *Note for Lane B/C:* Malware scanning on user-uploaded submissions is planned via Cloudflare R2 / worker hook before public pilot; staging must restrict untrusted binary uploads until scanner hook is active.

### H5 — CI/CD, Monitoring & Smoke Tests
- **GitHub Actions (`.github/workflows/staging.yml`):**
  - Least-privilege `permissions: contents: read`.
  - Runs `pnpm install --frozen-lockfile`, `pnpm test`, and `pnpm --filter @platform/web build` with `NEXT_PUBLIC_ENABLE_DEMO_MODE: "false"`.
  - Deployment job gated behind `environment: staging` requiring manual Owner approval.
- **Smoke Test Suite (`scripts/staging-smoke-test.sh`):**
  - Verified in `DRY_RUN=true` mode (6/6 probes pass). Ready to execute against live staging URLs after Gate D.

### H6 — Security & Child Safety Integration
- **Under-18 Coverage:** `CHILD` (<13) and `TEEN` (13–17) both forced to `is_private = true`; `UNKNOWN` defaults to `is_private = true` and `messaging_permission = 'NOBODY'`.
- **CSO Separation of Duties:** `ChildSafetyOfficerGuard` blocks general `ADMIN` accounts lacking `is_child_safety_officer = true`.
- **Legal Review Gate:** Technical controls are verified; formal legal and safeguarding counsel review remains mandatory before any real minors participate in staging or pilot.
