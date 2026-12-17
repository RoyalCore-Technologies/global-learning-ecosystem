# Learnova — Final Launch Risk Register & Operational Acceptance Review

**Repository:** `/home/noush/global-learning-ecosystem`
**Branch / Local `HEAD`:** `main` @ `7181fca91779003e3cdfbb0266527c78f1d17181`
**Date:** December 17, 2026

---

## 1. Operational Risk Assessment (`13` Areas)
*(Unit tests and PGlite verify code/schema logic locally, not live cloud security or multi-region runtime behavior.)*

| # | Area | Classification | Local Evidence | Remaining Live Risk / Gap |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **Auth, Sessions & Recovery** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `jwt.strategy.ts`, `auth.controller.spec.ts`, `/auth/*` routes, `demo-regression.spec.ts` | Live Supabase Auth email delivery, redirect URLs, and JWT refresh/expiry require staging. |
| 2 | **Founder Authorization** | `LOCALLY VERIFIED` + `OWNER/LEGAL APPROVAL REQUIRED` | `FounderGuard`, `RoleSecurityService`, `founder.guard.spec.ts`, `founder.controller.spec.ts` | Offline `018` Founder bootstrap + TOTP MFA enrollment are strictly owner-only on staging. |
| 3 | **Child Safety, Guardian & Moderation** | `LOCALLY VERIFIED` + `STAGING REQUIRED` + `OWNER/LEGAL APPROVAL REQUIRED` | `011`/`017` RLS & RPCs, `p3-trust-safety.spec.ts`, `guardian-email-outbox.spec.ts`, `moderation.controller.spec.ts` | Live Resend guardian-consent drain + qualified legal review of minor/guardian terms. |
| 4 | **Database RLS & Rollback Limits** | `LOCALLY VERIFIED` + `CI REQUIRED` + `STAGING REQUIRED` | `verify-migrations.mjs` (`001`–`019`, `011`–`019` rollbacks), `17` PGlite files (`124` tests) | `001`–`010` have no SQL rollback (PITR required); real PG16 CI (`db-schema-drift.yml`) `NOT RUN`. |
| 5 | **Durable Queues & Webhook Retries** | `LOCALLY VERIFIED` + `CI REQUIRED` + `STAGING REQUIRED` | `015`/`019` `SKIP LOCKED`, `queue-stores-integration.spec.ts`, `email-outbox.spec.ts` | Multi-session PG16 lock behavior (`db-schema-drift.yml`) & live worker drain `NOT RUN`. |
| 6 | **Media Storage & Malware Scanning** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `R2StorageAdapter` SigV4 + `CLEAN` gate, `HttpMalwareScannerAdapter` `SCAN_ERROR`, `adapters.spec.ts` | Live R2 bucket CORS/versioning & live ClamAV EICAR quarantine `NOT RUN`. |
| 7 | **Code Lab Isolation** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `UnavailableCodeSandboxAdapter` fail-closed, `HttpCodeSandboxAdapter` limits, `GET /courses/code-lab/health` | External Firecracker/gVisor `--network=none` runner provisioning & live `SANDBOX_UNAVAILABLE` test `NOT RUN`. |
| 8 | **Payment Ledger & Payout Controls** | `LOCALLY VERIFIED` + `OWNER/LEGAL APPROVAL REQUIRED` | `PAYMENT_MODE=sandbox`, `can_receive_payouts=false`, `manual-adjustment.service.spec.ts`, `payout-architecture.spec.ts` | Live PSP, KYC, tax, and legal approvals required before ever enabling payouts. |
| 9 | **Distributed Rate Limiting** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `DistributedThrottlerStorage` Lua `/eval`, `distributed-throttler.storage.spec.ts` (`7/7`) | Live Upstash multi-replica `429` & outage `503` fail-closed test `NOT RUN`. |
| 10 | **Logging, Monitoring & Alerts** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `SentryTelemetryAdapter` PII scrubbing, `LEARNOVA_OPS_ALERT_DEFINITIONS.md` | Runtime `@sentry/*` SDK wiring deferred; live Sentry/alert routing awaits staging DSNs. |
| 11 | **Backup, PITR & Disaster Recovery** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `LEARNOVA_BACKUP_AND_DISASTER_RECOVERY.md` (`RPO<=5m`, `RTO<=60m`) | Supabase Pro PITR restore drill `NOT RUN` (requires live staging DB). |
| 12 | **CSP, HSTS & Security Headers** | `LOCALLY VERIFIED` + `STAGING REQUIRED` | `headers.mjs`, `headers.spec.ts` (`5/5`), `CSP_MODE=report-only` | Live browser Report-Only violation audit across all staging routes before `CSP_MODE=enforce`. |
| 13 | **Privacy Deletion & Retention** | `LOCALLY VERIFIED` + `OWNER/LEGAL APPROVAL REQUIRED` | `POST safety/privacy-requests` (30-day cooling-off), `GET /api/user/export`, `/privacy` draft | Automated post-30-day worker cron for `execute_user_privacy_tombstone` deferred; legal review pending. |

---

## 2. Failure & Recovery Matrix (`10` Scenarios)
All failure/recovery procedures are documented and verified against code boundaries in `LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md` and `LEARNOVA_BACKUP_AND_DISASTER_RECOVERY.md`:
1. **DB Migration Failure:** Stop on `ON_ERROR_STOP=1` -> restore pre-migration Supabase PITR snapshot (never run destructive `*_rollback.sql` blindly on live data; `001`–`010` have no SQL rollback).
2. **API / Worker Outage:** API `/health/live` & `/health/ready` trigger orchestrator restart/image rollback; Worker drains via `SIGTERM`, stale `015`/`019` leases auto-recover via `FOR UPDATE SKIP LOCKED`.
3. **Redis Unavailable:** `REDIS_REQUIRED=true` + `RATE_LIMIT_FAIL_CLOSED=true` -> fails closed with HTTP `503` (never silently disables throttling in prod/staging).
4. **Storage Unavailable:** `STORAGE_REQUIRED=true` -> fails closed at API startup; R2 bucket versioning protects objects.
5. **Malware Scanner Unavailable:** `HttpMalwareScannerAdapter` returns `SCAN_ERROR` -> `MediaRetryCoordinator` retries; downloads stay blocked (`canDownload` requires `CLEAN`).
6. **Code Lab Runner Unavailable:** Returns `SANDBOX_UNAVAILABLE` (`isolatedRunner: false`); **never** executes untrusted code inside NestJS.
7. **Webhook Delivery Failure:** `payment_webhook_events` retries with exponential backoff -> `DEAD_LETTER`; replay safely via idempotency keys after fix.
8. **Email Provider Failure:** `email_outbox_jobs` retries with backoff -> `DEAD_LETTERED` after `maxAttempts=5`; `sanitizeEmailError` redacts tokens/PII.
9. **Backup Restoration:** Supabase Pro PITR (`RPO <= 5m`, `RTO <= 60m`) validated via staging restore drill before production cutover.
10. **Security Incident & Credential Rotation:** `auth.admin.signOut`, `is_banned=true`, rotate `SUPABASE_SERVICE_ROLE_KEY` / R2 / `CODE_SANDBOX_TOKEN` / `UPSTASH_REDIS_REST_TOKEN`, audit `system_audit_logs`, escalate minor incidents to `CHILD_SAFETY_OFFICER_EMAILS`.

---

## 3. External Integration Contract & Public Safeguards
- **10-Service Order & Contracts:** Defined in `LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md` (`(1) DNS/TLS & Supabase Pro -> (2) Upstash Redis, R2, ClamAV, Resend, Sentry, Code Lab Runner -> (3) API & Worker Compute -> (4) Vercel Web`), with `.env.staging.template` reconciled (`[PUBLIC]` vs `[SERVER-ONLY SECRET - VAULT]`). Zero external integrations are claimed live.
- **Public Safeguards Verified:** `/privacy` and `/terms` display prominent **Pre-Launch Draft Notice** banners and placeholder emails (`safety@learnova.edu`, `support@learnova.edu`); `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` in prod/staging; `PAYMENT_MODE=sandbox` & `can_receive_payouts=false`; Founder bootstrap/MFA is owner-only; 9 non-English catalogs remain marked `provisional-needs-human-review`.

---

## 4. Prioritized Remaining Gates
| Priority | Gate | Required Acceptance Evidence | Authorized Role | Unlocks |
| :---: | :--- | :--- | :--- | :--- |
| **Gate 1** | **GH013 Owner Resolution** | GitHub Push Protection review approved (`"It's used in tests"` or key revoked) | Repository Owner | Commit Groups A/B/C + `git push origin main` |
| **Gate 2** | **Git Sync & Remote CI** | `git push origin main` succeeds; `db-schema-drift.yml` (PG16), `api-container.yml`, `staging.yml` green on pushed SHA | Repository Owner | Staging infrastructure provisioning & `001`–`019` migrations |
| **Gate 3** | **Staging Provisioning, `001`–`019` & Founder MFA** | 10 staging services active; `001`–`019` applied; `COUNT(FOUNDER)=1` + TOTP MFA; `/health/ready` `200` | Owner / Infra Operator | 20-item staging acceptance execution |
| **Gate 4** | **Staging Acceptance, CSP & PITR Drill** | `20/20` matrix items `PASS`; `CSP_MODE=enforce` clean; Playwright + k6 (`p95<500ms`) + PITR restore `PASS` | Owner / QA | Pre-production governance sign-offs |
| **Gate 5** | **Legal & Human i18n Sign-Off** | Legal approval of `/privacy`, `/terms`, minor/guardian flows; native-speaker sign-off on 9 non-English locales | Qualified Legal Counsel & Native Reviewers | Production deployment authorization |

---

## 5. Definitive Verdict
**`READY FOR STAGING AFTER SYNC`**
*(Local engineering, public UX, security boundaries, and `71`-file sync manifests are verified `PASS`; public production launch remains **`BLOCKED`** until Gates 1–5 pass.)*
