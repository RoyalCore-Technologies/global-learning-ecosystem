# Learnova — Phase 13 Bulk Execution Report

**Baseline:** `reconstruct/gh013-clean` @ `6353f6c45e9d5d8df408138bc22f4c4d0ec6a870` (`15` ahead, `0` behind `origin/main` @ `babc51c654dfa3648f077c53df243b9f8116f5ee`; `main` & `backup/pre-gh013-remediation` untouched at `e6aafa9a423a781675eab2b1d23357179aed504e`).

---

## Workstream B — Remote CI Readiness Matrix

| Workflow | Triggers | Services / Runtime | Permissions / Vars / Secrets | Production Deploy Risk | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.github/workflows/db-schema-drift.yml` | `push`/`pull_request` (`main`, `staging` DB/workflow paths) + `workflow_dispatch` | `postgres:16-alpine` (`pg_isready`), Node 20, pnpm 9, `postgresql-client` | `contents: read`; workflow-local `PG_URL` & `ALLOW_EPHEMERAL_PG_TEST=true`; **0 repo secrets** | None | **READY (NOT YET RUN ON GITHUB)** |
| `.github/workflows/api-container.yml` | `push` (`main`) + `pull_request` (API/workspace paths) | Docker Buildx (`apps/api/Dockerfile`, `push: false`), `/health` `200`, `SIGTERM` | `contents: read`; mock `SUPABASE_URL`/`SUPABASE_ANON_KEY`; **0 repo secrets** | None | **READY (NOT YET RUN ON GITHUB)** |
| `.github/workflows/staging.yml` | `push`/`pull_request` (`staging`) + `workflow_dispatch` | `pnpm audit --prod --audit-level=high`, `pnpm test`, `tsc`, `lint`, builds (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) | `contents: read`; GitHub Env `staging` (`staging-deploy-dry-run`); `vars.PLAYWRIGHT_BASE_URL` (gates `playwright-staging-e2e`); **0 repo secrets** | None (`staging-deploy-dry-run` is a pre-flight gate) | **READY (E2E GATED ON `vars.PLAYWRIGHT_BASE_URL`)** |

---

## Workstream C — Cloud Infrastructure Bulk Preparation (`10` Staging Services)
Reference template: `.env.staging.template` (safe placeholders only; never store live secrets in Git).

| Order | Service | Required Config Names & Safe Defaults | Verification / Health Check | Security & Network | Backup / Recovery | Est. Setup | Owner-Only Actions |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **DNS & TLS** | Staging `A`/`CNAME`/`CAA`, `NEXT_PUBLIC_ENABLE_HSTS=true` | `curl -IsS https://staging.<domain>` TLS 1.2+/1.3 + HSTS | Reject plain HTTP; staging subdomains only | Revert CNAME/TTL | 0.5d | Registrar/Cloudflare DNS & TLS setup |
| 1 | **Supabase (PG + Auth)** | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL` | `GET /health/ready` (`profiles` query, `2500ms` timeout) -> `200` | Dedicated `learnova-staging`; Auth redirects scoped to staging; TOTP MFA enabled; RLS/FORCE RLS | Supabase Pro PITR (`RPO <= 5m`, `RTO <= 60m`) + pre-migration snapshot | 0.5d | Create project, enable Pro/PITR, set Auth URLs, run `001`–`020` |
| 2 | **Upstash Redis** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true` | `/health/ready` `/ping` (`1500ms`) -> `200`; burst -> `429`; outage -> `503` | HTTPS REST only; set in API, Worker, **and** Vercel server env (`/api/user/export/rate-limiter.ts`) | Rotate token / switch region | 0.25d | Provision staging DB, populate vaults |
| 2 | **Cloudflare R2** | `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_BUCKET_{AVATARS,COURSES,SUBMISSIONS}`, `STORAGE_REQUIRED=true`, `PUBLIC_UPLOADS_ENABLED=false` | Presigned `PUT` + `CLEAN` `GET`; non-`CLEAN` `GET` denied | Staging-only R2 token; `60`–`900s` presigned TTL | R2 bucket versioning | 0.25d | Create buckets/CORS/versioning, issue scoped token |
| 2 | **ClamAV Scanner** | `MALWARE_SCANNER_URL`, `MALWARE_SCANNER_TOKEN`, `MALWARE_SCANNER_REQUIRED=true` | Scanner `/health` `200`; EICAR -> `INFECTED`; outage -> `SCAN_ERROR` | Private HTTPS + Bearer token; zero DB access | Restart container; replay `media_retry_jobs` | 0.5d | Deploy 1–2GB RAM ClamAV service, set vault token |
| 2 | **Resend Email** | `RESEND_API_KEY`, `EMAIL_FROM` | `email_outbox_jobs` (`019`) -> `SENT`; failure -> `DEAD_LETTERED` | Verified staging domain (`SPF`/`DKIM`); tokens never logged | Fix DNS/key & replay idempotently | 0.25d | Verify domain DNS, issue staging key |
| 2 | **Sentry** | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ENVIRONMENT=staging`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT=staging` | Synthetic error in Sentry `staging` with PII/tokens scrubbed | Ingest-only DSN; `scrubTelemetryPayload` active | Rotate DSN if leaked | 0.25d | Create Sentry project, set DSNs |
| 2 | **Isolated Code Lab** | `CODE_SANDBOX_URL`, `CODE_SANDBOX_TOKEN`, `CODE_SANDBOX_REQUIRED=true` | `CodeSandboxService.healthCheck()` + `/code-lab/evaluate`; outage -> `SANDBOX_UNAVAILABLE` | Rootless container, `--network=none`, read-only rootfs, no DB/R2 secrets, `5s` / `128MB` / `16KB` caps | Disable runner URL (`SANDBOX_UNAVAILABLE`) | 0.5d | Deploy isolated runner, set URL & token |
| 3 | **API & Worker Compute** | `NODE_ENV=production`, `API_PREFIX=api/v1`, `CORS_ORIGIN`, `CERTIFICATE_SIGNING_SECRET`, `FOUNDER_USER_ID`, `FOUNDER_REQUIRE_MFA=true` (implicit in prod), `PAYMENT_MODE=sandbox`, `PAYOUT_SIMULATION_ENABLED=false`, `APP_MODE=api\|worker`, `ENABLE_WEBHOOK_WORKER`, `ENABLE_BACKGROUND_QUEUES`, `BACKGROUND_QUEUES_REQUIRED=true` | API `/health`, `/health/live`, `/health/ready` -> `200`; Worker heartbeat + `SIGTERM` drain | Non-root `USER node`; `dist/main.js` (`APP_MODE=api`) vs `dist/worker.js` (`APP_MODE=worker`) | Image tag rollback | 0.5d | Provision API & Worker services, set vaults |
| 4 | **Vercel Web** | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `NEXT_PUBLIC_DEMO_MODE=false`, `CSP_MODE=report-only`, `NEXT_PUBLIC_SENTRY_DSN`, plus server-only Upstash vars | `GET /api/health` -> `200`; `/demo` inaccessible; security + CSP headers present | Never expose server secrets via `NEXT_PUBLIC_*` | Instant Vercel promotion revert | 0.25d | Connect Vercel project, set env, deploy |

---

## Workstream D — Database & Migration Readiness
- **Static / Local Verification (COMPLETE — LOCAL):** `node scripts/db/verify-migrations.mjs` verified `20` forward migrations (`001`–`020`) and `10` rollback scripts (`011`–`020`), with zero unpinned `SECURITY DEFINER` `search_path` functions. `@platform/db` (`18` files, `125` tests) passed on in-process PGlite.
- **Real PostgreSQL 16 Verification (EXTERNAL — NOT RUN):** `.github/workflows/db-schema-drift.yml` executes `001`–`020` and `scripts/db/postgres-concurrency-gate.mjs` (Tests `1`–`5`: advisory-locked payout reservation, `SKIP LOCKED` webhook claims, payout reversal, guardian consent races, non-null JWT RLS denial) against `postgres:16-alpine`. **Must pass on GitHub before hosted migrations.**
- **Hosted Execution Sequence (Owner-Authorized):**
  1. Enable Supabase PITR and capture a pre-migration snapshot (migrations `001`–`010` have **no** SQL rollback scripts; live recovery uses PITR).
  2. Apply `packages/db/migrations/001`–`020` sequentially via `psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f ...` (zero-downtime on fresh staging DB; maintenance window required if re-applied to populated DB).
  3. Verify `relrowsecurity = true` on sensitive tables, `0` unpinned `SECURITY DEFINER` functions, and `'FOUNDER'` in `public.user_role`.

---

## Workstream E — Security & Founder Readiness
- **Verified Local Boundaries:**
  - **Auth & RLS:** `JwtStrategy` validates `sub`, `aud === 'authenticated'`, `iss`, rejects `service_role`, extracts `aal` post-verification, and resolves roles from live DB. `SafetyController` and `ModerationController` forward `accessToken` to `DatabaseService.getClient(accessToken)`.
  - **Founder Pin & `aal2` MFA:** `resolveValidFounderPin()` fails closed on missing, malformed, or `00000000-0000-0000-0000-000000000000` `FOUNDER_USER_ID`. `isFounderMfaSatisfied()` enforces `aal === 'aal2'` in `NODE_ENV=production` or `FOUNDER_REQUIRE_MFA=true`.
  - **Least-Privilege Separation:** `AdminGuard` defaults to `ADMIN`-only; `FOUNDER` requires explicit `@AllowPinnedFounder` (`MODERATION_READ`, `MODERATION_RESOLVE`). `CreatorEligibilityService.assertIsActiveAdmin`, payout approvals/adjustments, and certificate revocation remain strictly `ADMIN`-only. Permanent `ENTERPRISE` entitlement requires valid pinned `FOUNDER_USER_ID` + live DB `FOUNDER`.
  - **Safety, AI & Payments:** `system_audit_logs` writes/queries match migration `002` (`actor_id`, `metadata`); `AiService.generateAssessment` enforces `SafetyPolicyService`; webhook HMAC-SHA256 + `300s` replay checks active; `PAYMENT_MODE=sandbox` & `can_receive_payouts=false` enforced.
- **Genuine Remaining Gaps (External / Post-Staging):** Live Supabase `aal2` TOTP enrollment, live PSP checkout/refund SDKs (currently local stubs), and background `EXPORT` privacy-request worker (sync `/api/user/export` exists).

---

## Workstream G — Public Launch Readiness
- **Missing Public Routes:** `/support`, `/contact`, `/about`, and `/cookies` do not exist yet (homepage footer and `PublicHeader` now link `/privacy` and `/terms`).
- **Legal & i18n Governance:** `/privacy` & `/terms` carry pre-launch draft banners (`REQUIRES LEGAL REVIEW`); `9` non-English translation catalogs carry `provisional-needs-human-review` (`ai-locales.ts` also omits `de, zh, ja, pt`).
- **Accessibility:** `Dialog` & `Drawer` now enforce `Tab`/`Shift+Tab` focus containment, nested `Escape`, and focus restoration (`focus-trap.ts`), **but** live Chromium `axe-core` / screen-reader verification has not run yet.
- **Payments & Monitoring:** Real `stripe` / `razorpay` checkout & refund SDKs are unimplemented (`PAYMENT_MODE=sandbox` stays active); `@sentry/node` & `@sentry/nextjs` SDKs are absent (REST `fetch` adapter active; `global-error.tsx` & `worker.ts` do not call it).
- **Mobile (Android / iOS):** `capacitor.config.ts` and `.well-known/` templates exist, **but** `@capacitor/*` packages, `android/`/`ios/` projects, OAuth deep links, raster PNG store icons, and real SHA-256 / Apple Team ID are pending.

---

## Workstream H — Consolidated Dependency-Aware Launch Schedule

| Phase | Workstream | Parallelizable? | Dependencies | Est. Working Days |
| :--- | :--- | :--- | :--- | :---: |
| **1. Git Sync & Remote CI** | Owner commits 28 entries, pushes `reconstruct/gh013-clean:main`, verifies 3 CI workflows | No (Critical Path) | Owner review & push | 0.5 day |
| **2. Staging Cloud Provisioning** | Provision 10 services & vaults (`Supabase` + `DNS` first, then `Redis/R2/ClamAV/Resend/Sentry/Code Lab` in parallel, then `API/Worker` -> `Vercel`) | Yes (Tier 2 services in parallel) | Phase 1 PG16 CI pass + owner billing | 2–3 days |
| **3. Hosted DB, Founder MFA & 20-Item Staging Acceptance** | Apply `001`–`020`, Founder + TOTP MFA + `FOUNDER_USER_ID` pin, 20-item matrix, `k6` load test (`scripts/load/staging-smoke-load.js`), `CSP_MODE=enforce`, PITR drill | Partial (E2E + load + smoke) | Phase 2 | 2–3 days |
| **4. Public Launch Closure (Legal, i18n, Web Polish, Optional Real PSP)** | Legal counsel sign-off, 9-locale native review, `/support`/`/contact`/`/cookies`, `axe-core` audit, `@sentry/*` + live alert webhooks, (plus real Stripe/Razorpay checkout/refund SDKs if paid tiers launch at Day 1) | Yes (Legal/i18n parallel with Phases 2–3) | Owner/legal/native reviewers | 5–10 days (parallelized; +3d if live PSP checkout required at launch) |
| **5. Public Web Cutover** | Production DNS/TLS, `CSP_MODE=enforce`, SLO monitoring | No (Critical Path) | Phases 3 & 4 | 1 day |
| **6. Mobile App Release (Separate Track)** | Install `@capacitor/*`, build `android/` & `ios/`, OAuth deep links, real `.well-known` IDs/SHA-256, Play/App Store review | After Phase 5 Web URL live | Public domain + Apple/Google accounts | 7–14 days (post-web or parallel late stage) |

- **Earliest Realistic Public Web Launch Window:** **~7–12 working days** from owner Git push (assuming legal/i18n reviews run in parallel with staging provisioning & acceptance, or faster if launching initially without live paid checkout).
- **Separate Android / iOS Launch Estimate:** **~7–14 working days** after public web domain/TLS cutover (including store review).
