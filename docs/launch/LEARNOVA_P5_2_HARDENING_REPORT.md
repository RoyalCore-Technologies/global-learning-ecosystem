# Learnova — P5.2 Hardening Report
**API Readiness, Distributed Rate Limiting, Worker Isolation & Next.js Edge Hardening**

**Milestone:** P5.2 — Local Code-Only Infrastructure Hardening  
**Date:** December 11, 2026  
**Branch / HEAD:** `main` @ `04fd7517fb6e7556fd02fa5ded039da18b51fb10`  
**Overall Verdict:** **PASS (LOCAL IMPLEMENTATION & VERIFICATION)**

---

## 1. Initial & Final Git State
- **Branch:** `main`
- **HEAD:** `04fd7517fb6e7556fd02fa5ded039da18b51fb10`
- **Worktree Baseline:** `199` entries at P5.2 start → `214` entries at completion (`15` added/modified files/tests/docs for P5.2; all pre-existing working-tree changes preserved intact; zero commits, resets, stashes, pushes, or merges).

---

## 2. Exact Files Changed / Added (P5.2)

### Modified (13)
- `apps/api/package.json` (`start:worker` script)
- `apps/api/src/app.module.ts` (`ThrottlerModule.forRootAsync` with `DistributedThrottlerStorage`)
- `apps/api/src/main.ts` (`APP_MODE=worker` HTTP guard, `validateRedisEnvironment()`, `health/live` & `health/ready` global-prefix exclusions)
- `apps/api/src/config/env-validation.ts` (`validateRedisEnvironment()`)
- `apps/api/src/health/health.module.ts` (imports `DatabaseModule`)
- `apps/api/src/health/health.service.ts` (`getHealth()` liveness + coalesced bounded `getReadiness()`)
- `apps/api/src/health/health.controller.ts` (`@SkipThrottle()`, `GET /health`, `GET /health/live`, `GET /health/ready`)
- `apps/api/src/health/health.controller.spec.ts` (`8` tests)
- `apps/api/src/messages/messages.controller.ts` (stricter `@Throttle` limits on direct initiation & sending)
- `apps/api/src/moderation/moderation.controller.ts` (stricter `@Throttle` limit on report submission)
- `apps/api/src/auth/auth.controller.ts` (`@Throttle` limit on `GET /auth/me`)
- `apps/api/src/monetization/webhook-inbox-worker.service.ts` (`APP_MODE=worker` isolation + bounded graceful shutdown drain)
- `apps/web/next.config.mjs` (`poweredByHeader: false`, restrictive `images.remotePatterns`, `headers()`)

### Added (7)
- `apps/api/src/common/rate-limit/distributed-throttler.storage.ts`
- `apps/api/src/common/rate-limit/distributed-throttler.storage.spec.ts` (`6` tests)
- `apps/api/src/worker.module.ts`
- `apps/api/src/worker.ts`
- `apps/api/src/monetization/webhook-inbox-worker.lifecycle.spec.ts` (`6` tests)
- `apps/web/lib/security/headers.mjs`
- `apps/web/lib/security/headers.spec.ts` (`5` tests)
- `docs/launch/LEARNOVA_P5_2_HARDENING_REPORT.md` (this report)

---

## 3. Health Architecture & Test Results — **PASS**

- **Liveness (`GET /health` and `GET /health/live`):** Synchronous, `@SkipThrottle()`, checks only Node/NestJS process health (`status: 'ok'`, uptime, memory). Uncoupled from PostgreSQL and Redis so container orchestrators do not restart healthy instances during transient dependency outages.
- **Readiness (`GET /health/ready`):** Coalesces concurrent requests (`inFlightReadiness`) and checks:
  - **Database (Mandatory in production / when configured):** Bounded `2500ms` (`HEALTH_DB_TIMEOUT_MS`) minimal `profiles` query via `DatabaseService.getAdminClient()`. In non-production when `SUPABASE_URL` is unconfigured/placeholder, reports `skipped_unconfigured` and returns `200 OK` so local dev stays usable. In production or on configured DB failure/timeout, returns `503 Service Unavailable` with zero credentials, URLs, or exception strings exposed.
  - **Redis (Optional unless `REDIS_REQUIRED=true`, `RATE_LIMIT_FAIL_CLOSED=true`, or `NODE_ENV=production` with Redis configured):** Bounded `1500ms` (`HEALTH_REDIS_TIMEOUT_MS`) `/ping` check against Upstash REST. Fails readiness (`503`) when required; reports `degraded` (`200`) in non-prod fail-open.
- **Verification:** `apps/api/src/health/health.controller.spec.ts` — **8/8 tests passed**.

---

## 4. Distributed Rate Limiting & Outage Behavior — **PASS (Local Test Double)** / **PARTIAL (Live Redis Pending P5.4)**

- **Implementation:** `DistributedThrottlerStorage` implements `@nestjs/throttler@6.8.0`'s `ThrottlerStorage` interface using atomic Upstash Redis REST `/eval` Lua scripts (no incompatible external dependencies added).
- **Endpoint Policies:**
  - Global default: `120` requests / `60s`.
  - Direct conversation creation (`POST /messages/conversations/direct`): `20` requests / `60s`.
  - Message send (`POST /messages/conversations/:id`): `30` requests / `60s`.
  - Safety report submission (`POST /reports`): `15` requests / `60s`.
  - Identity lookup (`GET /auth/me`): `60` requests / `60s`.
- **Outage & Environment Behavior:**
  - **Production / `RATE_LIMIT_FAIL_CLOSED=true`:** Throws `503 ServiceUnavailableException` when Redis fails or times out (`1500ms`) — never silently degrades to unrestricted in-memory limits.
  - **Local Development / Unconfigured Redis:** Uses NestJS `ThrottlerStorageService` in-memory store unless `REDIS_REQUIRED=true`.
  - **`validateRedisEnvironment()`:** Enforces paired `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, `https://` in production, and placeholder rejection.
- **Verification:** `apps/api/src/common/rate-limit/distributed-throttler.storage.spec.ts` — **6/6 tests passed** (simulating two independent API replicas sharing an Upstash test double). *Live multi-node Upstash Redis verification remains pending P5.4 cloud provisioning.*

---

## 5. Background Worker Isolation — **PASS**

- **Strict Activation Gate:** `WebhookInboxWorkerService.shouldStartBackgroundPoller()` requires **both** `APP_MODE=worker` and `ENABLE_WEBHOOK_WORKER=true` (and `NODE_ENV !== 'test'`). Default API replicas (`APP_MODE` unset or `api`) never start background pollers even if `ENABLE_WEBHOOK_WORKER=true`.
- **Dedicated No-Port Entrypoint:** `apps/api/src/worker.ts` + `WorkerModule` (`start:worker`) boots via `NestFactory.createApplicationContext()` with zero HTTP ports or public routes exposed; `main.ts` rejects startup if `APP_MODE=worker`.
- **Graceful Shutdown:** `onModuleDestroy()` stops the interval timer immediately and awaits any in-flight `processPendingBatch()` promise up to `WORKER_SHUTDOWN_TIMEOUT_MS` (`10s` default).
- **Preservation:** Retains migration `015` `claim_pending_webhook_events` lease / `SKIP LOCKED` semantics, `can_receive_payouts=false`, and simulation-only payout isolation.
- **Verification:** `apps/api/src/monetization/webhook-inbox-worker.lifecycle.spec.ts` — **6/6 tests passed**.

---

## 6. Security Headers & CSP Rollout — **PASS**

- **Headers (`apps/web/lib/security/headers.mjs` + `apps/web/next.config.mjs`):**
  - `X-Powered-By` disabled (`poweredByHeader: false`).
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`.
  - `Strict-Transport-Security: max-age=31536000` emitted **only** when `NODE_ENV=production` and `NEXT_PUBLIC_ENABLE_HSTS=true` on non-localhost origins (omits `includeSubDomains` and `preload` until domain-wide confirmation).
- **CSP Rollout Decision:** Defaults to **`Content-Security-Policy-Report-Only`** (`'self'`, `'unsafe-inline'` for Next.js 15 App Router static hydration, no `'unsafe-eval'` in production, scoped `supabase` / `api` / `media` origins, `frame-ancestors 'none'`, `object-src 'none'`). Switches to enforced `Content-Security-Policy` when `CSP_MODE=enforce` is set once nonce middleware & violation reporting are active in staging.

---

## 7. Image Host Restrictions — **PASS**

- `buildRemoteImagePatterns()` restricts `next/image` remote hosts strictly to configured `NEXT_PUBLIC_SUPABASE_URL` (`/storage/v1/object/public/**` & `/storage/v1/object/sign/**`), configured `NEXT_PUBLIC_MEDIA_CDN_URL` / `STORAGE_PUBLIC_URL` (`https:` in production), and `http://localhost` in non-production. Broad wildcard host patterns (`*`, `**`) and placeholder URLs are rejected.
- **Verification:** `apps/web/lib/security/headers.spec.ts` — **5/5 tests passed**.

---

## 8. P2 / P3 / P4 Regression Results — **PASS**

All P2 financial/payout/ledger safeguards (`can_receive_payouts=false`, dual-admin RPC fail-closed, `016` state machine), P3 child-safety/guardian/messaging matrix/RLS controls (`017`), and P4 10-locale / Arabic RTL / dictionary parity suites ran unmodified and passed completely.

---

## 9. Exact Verification Commands & Test Totals

| Gate | Command | Result |
| :--- | :--- | :--- |
| Typechecks | `pnpm --filter @platform/api exec tsc --noEmit` / `@platform/web` / `@platform/db` | Exit `0` |
| Monorepo Lint | `pnpm lint` (`turbo run lint`) | `3/3` tasks passed (`0` errors; `14` pre-existing `no-unused-vars` warnings in legacy `.spec.ts` files) |
| Production Build | `rm -rf apps/web/.next && pnpm build` | Exit `0` (Next.js `15.5.29` built cleanly with headers & `remotePatterns`) |
| `@platform/types` | `pnpm --filter @platform/types test` | **5 files, 37 tests passed** |
| `@platform/api` | `pnpm --filter @platform/api test` | **40 files, 460 tests passed** |
| `@platform/web` | `pnpm --filter @platform/web test` | **49 files, 303 tests passed** |
| `@platform/db` | `pnpm --dir packages/db test` | **15 files, 118 tests passed** |
| **Combined Tests** | **All 4 Workspace Suites** | **109 files, 918 tests passed, 0 failed, 0 skipped** |
| Diff Hygiene | `git diff --check -- <P5.2 modified files>` | Exit `0` |

---

## 10. Remaining Risks, External Dependencies & Deferred Work

- **BLOCKED (External Provisioning):** Live Supabase PostgreSQL, Upstash Redis cluster, Cloudflare R2 buckets, and domain TLS remain unprovisioned until P5.4 adult-authorized cloud setup.
- **DEFERRED (Scheduled for P5.3):** Real multi-session PostgreSQL `READ COMMITTED` concurrency testing (local DB tests run on single-session PGlite).
- **DEFERRED (Scheduled for P5.4/P5.6):** Live CSP violation reporting endpoint (`report-to` / Sentry) prior to flipping `CSP_MODE=enforce`, plus domain-wide HSTS `includeSubDomains` verification.

---

## 11. Final Verdict

- **P5.2 Local Engineering Acceptance:** **PASS** (API liveness/readiness, distributed Redis throttling abstraction, worker process isolation, and Next.js edge/image hardening are locally implemented, built, and verified with `918/918` passing tests and zero external activations).
