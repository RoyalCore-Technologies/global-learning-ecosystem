# LEARNOVA — SECURITY, PRIVACY & SAFEGUARDING AUDIT
## Phase J Complete Security Posture & Legal Boundary Review

**Document ID:** `LEARNOVA-SEC-PRIV-AUDIT-001`  
**Phase:** J — Complete Product-Wide Engineering Audit  
**Date:** November 27, 2026  

---

## 1. Authentication & Session Controls
- **Edge Middleware (`apps/web/lib/supabase/middleware.ts`):** Fails closed with `HTTP 503` on protected routes when production Supabase env vars are missing/placeholder. Phase J added `/admin`, `/guardian`, `/settings`, `/profile/edit`, and `/profile/safety` to `protectedRoutes`.
- **Demo Mode Lockout:** `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` or `NEXT_PUBLIC_DEMO_MODE=false` blocks `?demo=true` and `learnova_demo_active` cookies across `middleware.ts`, `demo-service.ts`, and `/api/user/export/route.ts`.

## 2. Minor Safety & Guardian Consent Enforcement
- **Under-18 Protections:** `CHILD` (<13) and `TEEN` (13–17) both forced to `is_private = true`; `UNKNOWN` defaults to `NOBODY` messaging; `can_send_direct_message_internal` enforces guardian approval (`CHILD`) or educational nexus (`TEEN`); `SafetyService` enforces 72h SHA-256 consent tokens and dispatches out-of-band via `EmailProviderAdapter` without logging raw tokens; `ChildSafetyOfficerGuard` enforces separation of duties from general admins (44/44 safety tests pass).
- **Legal Compliance Boundary:** Technical safeguards are **not** statutory legal compliance certification under India DPDP Act 2023, US COPPA, or UK AADC; independent legal and safeguarding counsel sign-off is mandatory before real minors participate.

## 3. Storage, Export, Rate Limiting & Telemetry
- **Rate Limiting:** Atomic Upstash Redis REST `/eval` Lua script with fail-closed `HTTP 503` in production (`RATE_LIMIT_FAIL_CLOSED=true`).
- **Export Security:** Sanitizes `userId` in `Content-Disposition`, enforces `no-store` caching, excludes secrets, and uses `checksum_sha256` strictly as an integrity checksum (not encryption).
- **Storage & Telemetry:** SigV4 presigned URLs, MIME/size/traversal validation, `MalwareScanStatus === 'CLEAN'` download gate, and recursive `scrubTelemetryPayload()` PII/secret redaction.

## 4. Open High-Priority Security / Supply-Chain Defect
- **OPEN (`pnpm-lock.yaml`):** Lockfile cannot be parsed by `pnpm@9.15.9` (`ERR_PNPM_BROKEN_LOCKFILE`), blocking `pnpm audit --prod` and `--frozen-lockfile` CI reproducibility.
