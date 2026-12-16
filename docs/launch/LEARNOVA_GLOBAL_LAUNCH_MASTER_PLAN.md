# Learnova — Global Launch Master Plan

**Repository:** `RoyalCore-Technologies/global-learning-ecosystem`  
**Status Classification:** **ENGINEERING READY, STAGING PENDING** (`VERIFIED LOCALLY`; real PostgreSQL 16 CI, staging E2E, legal review, and external provider activation pending).

---

## 1. Consolidated Architecture & Integration Map

| Subsystem | Actual Implementation | External Dependency | Status |
| :--- | :--- | :--- | :--- |
| **Web (`@platform/web`)** | Next.js 15 App Router, Supabase SSR middleware, 10-locale i18n + Arabic RTL, security headers (`CSP_MODE=report-only` default) | Vercel / CDN | `VERIFIED LOCALLY` |
| **API (`@platform/api`)** | NestJS modular monolith (`AppModule`), `ValidationPipe`, `ThrottlerGuard`, `/health` + `/health/live` + `/health/ready`, Swagger `/api/docs` | Container host (Docker `apps/api/Dockerfile`) | `VERIFIED LOCALLY` |
| **Workers (`dist/worker.js`)** | `WorkerModule` (`WebhookInboxWorkerService`: `APP_MODE=worker` + `ENABLE_WEBHOOK_WORKER=true`; `BackgroundQueueWorkerService`: `APP_MODE=worker` + `ENABLE_BACKGROUND_QUEUES=true`) | Dedicated worker container | `VERIFIED LOCALLY` |
| **Database (`@platform/db`)** | Supabase PostgreSQL (`@supabase/supabase-js` PostgREST/RPC; `DATABASE_URL` unused at runtime), migrations `001`–`019`, rollbacks `011`–`019`, PGlite tests | Supabase PostgreSQL 16 + GitHub Actions PG16 CI | `VERIFIED LOCALLY` / `NOT VERIFIED` (PG16) |
| **Auth & Founder** | Supabase JWT/JWKS, `FounderGuard` (live DB `profiles.role === 'FOUNDER'`, optional `FOUNDER_USER_ID`), server-authoritative age & guardian consent (`017`) | Supabase Auth + Owner Founder bootstrap + MFA | `VERIFIED LOCALLY` / `REQUIRES OWNER AUTHORIZATION` |
| **Email** | `SupabaseEmailOutboxStore` + `EmailOutboxCoordinator` + `ResendEmailAdapter` (`SafetyService.requestGuardianConsent()` now enqueues durably to `email_outbox_jobs`) | Resend + Supabase Auth SMTP | `VERIFIED LOCALLY` / `BLOCKED BY EXTERNAL ACCESS` |
| **Storage & Malware** | `R2StorageAdapter` (SigV4 with bound `Content-Type` & `Content-Length`), `MediaModule` (`/media/upload-url`, `/media/upload-complete`, `/media/download-url`), `MediaRetryCoordinator`, `HttpMalwareScannerAdapter` (`MALWARE_SCANNER_REQUIRED=true` + `CLEAN` gate fail-closed) | Cloudflare R2 + ClamAV | `VERIFIED LOCALLY` / `BLOCKED BY EXTERNAL ACCESS` |
| **Monetization** | `MonetizationService`, `CreatorLedgerService` (append-only `014`), `ManualAdjustmentService` (`015`), `PayoutService` (`016`, `can_receive_payouts=false`) | Stripe / Razorpay / Lemon Squeezy (all inactive) | `VERIFIED LOCALLY` / `REQUIRES OWNER AUTHORIZATION` |

---

## 2. Dependency-Ordered Launch Phases

1. **Phase A — Real PostgreSQL 16 CI (`VERIFIED WITH REAL POSTGRESQL`):** Commit/push on authorized machine and run `.github/workflows/db-schema-drift.yml` (migrations `001`–`019` + `postgres-concurrency-gate.mjs` Tests 1–5).
2. **Phase B — Staging Provisioning & Founder Bootstrap (`VERIFIED IN STAGING`):** Provision staging Supabase, Upstash Redis, R2, ClamAV, Resend, Sentry, API, Worker, and Web; apply `001`–`019`; run owner-only Founder bootstrap + TOTP MFA; validate CSP reports and flip `CSP_MODE=enforce`.
3. **Phase C — Legal, Privacy & Native i18n Sign-Off (`REQUIRES LEGAL REVIEW` / `REQUIRES HUMAN SIGN-OFF`):** Complete qualified legal review (Terms, Privacy, DPDP/GDPR/COPPA minor & guardian rules) and native-speaker sign-off for the 9 provisional non-English catalogs.
4. **Phase D — Production Cutover (`VERIFIED IN PRODUCTION`):** Provision dedicated production infrastructure (paid tiers, PITR backups, multi-AZ/replicated API, dedicated worker), apply `001`–`019`, bootstrap Founder, verify `/health/ready`, and keep payouts disabled until PSP/tax/legal approvals complete.
