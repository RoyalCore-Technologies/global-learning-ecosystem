# Learnova — Security & Privacy Acceptance

## 1. Control Verification Summary

| Domain | Mechanism | Status |
| :--- | :--- | :--- |
| **Auth & Fail-Closed Routes** | `apps/web/lib/supabase/middleware.ts` blocks `?demo=true` & demo cookies when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, and returns `503` on protected routes if Supabase is unconfigured in production. | `VERIFIED LOCALLY` |
| **Founder Exclusivity** | Migration `018` single-Founder DB constraint + `FounderGuard` (live DB `profiles.role === 'FOUNDER'`, `!is_banned`, `!is_tombstoned`, optional `FOUNDER_USER_ID`). | `VERIFIED LOCALLY` / Bootstrap `REQUIRES OWNER AUTHORIZATION` |
| **Database RLS & `SECURITY DEFINER`** | Migrations `001`–`019` audited by `verify-migrations.mjs` (pinned `search_path`, `FORCE ROW LEVEL SECURITY` on `019` queue tables, `REVOKE ALL` from `anon`/`authenticated`). | `VERIFIED LOCALLY` / PG16 `NOT VERIFIED` |
| **Rate Limiting** | `DistributedThrottlerStorage` (Upstash Redis REST Lua `/eval` with fail-closed support) + export rate limiter (`RATE_LIMIT_FAIL_CLOSED`). | `VERIFIED LOCALLY` |
| **HTTP Security Headers & CSP** | `apps/web/lib/security/headers.mjs`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, optional HSTS, `Content-Security-Policy-Report-Only` by default. | `VERIFIED LOCALLY` |
| **Child Safety & Guardian Consent** | Migration `017` + `SafetyService`: server-authoritative `CHILD`/`TEEN`/`ADULT`/`UNKNOWN` classification, fail-closed messaging, guardian consent lifecycle, reporter confidentiality. | `VERIFIED LOCALLY` |
| **Upload & Malware Gate** | `R2StorageAdapter` path traversal & MIME/size allowlist + `MediaRetryCoordinator` (`CLEAN` required for download; `INFECTED` -> `QUARANTINED`; `SCAN_ERROR` never becomes `CLEAN`). | `VERIFIED LOCALLY` / Live R2+ClamAV `BLOCKED BY EXTERNAL ACCESS` |
| **Logging & Redaction** | `sanitizeEmailError` and `WebhookInboxWorkerService.sanitizeErrorMessage` redact Bearer tokens, Stripe/Resend/Razorpay keys, JWTs, and emails. | `VERIFIED LOCALLY` |

## 2. Safe Transition to Enforced CSP
1. Keep `CSP_MODE=report-only` in staging during initial QA (current default in `headers.mjs`).
2. Add a CSP reporting endpoint or inspect browser console/network logs during staging E2E across all 10 locales and auth/checkout flows.
3. Confirm zero unintended violations, then set `CSP_MODE=enforce` and `NEXT_PUBLIC_ENABLE_HSTS=true` before production launch.

## 3. Closed & Remaining Security Items
- **R2 Presigned PUT Header Binding (`VERIFIED LOCALLY`):** `R2StorageAdapter.signPresignedUrl('PUT')` now binds `content-length;content-type;host` in `X-Amz-SignedHeaders` and `MediaController` (`/api/v1/media/*`) enforces ownership and `CLEAN` download gating.
- **Malware Scanner Fail-Closed Guard (`VERIFIED LOCALLY`):** `createMalwareScannerProvider()` now enforces `MALWARE_SCANNER_REQUIRED=true` in production.
- **Unbounded List Endpoints (`VERIFIED LOCALLY`):** `normalizePagination()` bounds `notifications`, `bookmarks`, and `channels`; `comments` capped at `200` per request. Remaining secondary endpoints should stay monitored under staging load tests.
