# LEARNOVA — AUTHENTICATED EXPORT SECURITY REPORT
## Phase J.3 BLK-04 Remediation & Verification

**Document ID:** `LEARNOVA-EXPORT-SEC-001`  
**Phase:** J.3 — Critical Production Blocker Remediation  
**Date:** November 27, 2026  
**Blocker Status:** **RESOLVED LOCALLY (Verified via 17/17 Export Tests & Type/Build Checks)**  

---

## 1. Vulnerability Remediated (BLK-04)
- **Previous Defect:** `apps/web/app/api/user/export/route.ts` assigned `userId = 'authenticated-user'` for non-demo `Bearer` callers and assembled exports from `DEMO_POSTS`, `DEMO_ENROLLMENTS`, `DEMO_ADAPTIVE_DATA`, and `DEMO_COMMUNITIES`.
- **Remediation Applied:**
  - Removed hardcoded `'authenticated-user'` and demo fixture fallback for all non-demo requests.
  - Non-demo requests now verify Supabase configuration (`HTTP 503 AUTH_UNCONFIGURED` if missing/placeholder) and resolve `user.id` + `user.email` exclusively via `getSupabaseServerClient().auth.getUser()` (supporting both cookie sessions and `Authorization: Bearer <jwt>`).
  - Queries `profiles`, `course_enrollments`, `posts`, and `community_members` strictly scoped by `.eq('id', userId)` / `.eq('user_id', userId)` / `.eq('author_id', userId)`.
  - Database query errors return `HTTP 500 EXPORT_QUERY_FAILED` (never fabricated exports).
  - Demo fixtures are strictly isolated to explicitly enabled demo sessions (`demoActive && !demoExplicitlyDisabled`).
  - Preserved atomic Upstash Redis `/eval` rate limiting (5 req/hr, fail-closed `HTTP 503`), sanitized `Content-Disposition` filename, `no-store` caching, and `checksum_sha256` integrity checksum (not encryption).

## 2. Test Evidence (`apps/web/app/api/user/export/route.spec.ts`)
All **17 / 17 tests** pass, including:
- `HTTP 503 AUTH_UNCONFIGURED` when Supabase is missing in non-demo mode.
- `HTTP 401 UNAUTHORIZED` for invalid/forged `Bearer` JWTs.
- Authoritative user-scoped export + cross-user `.eq(..., 'user-auth-111')` isolation verification.
- Empty dataset handling (`[]` arrays).
- `HTTP 500 EXPORT_QUERY_FAILED` on database failure.
- Demo lockout when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
- Atomic Upstash `/eval` `429`, malformed JSON / timeout -> `503` fail-closed, and non-prod fallback.
