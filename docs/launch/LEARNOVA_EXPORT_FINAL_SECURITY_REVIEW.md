# LEARNOVA — EXPORT FINAL SECURITY REVIEW
## Phase J.4 Independent Verification of `/api/user/export`

**Document ID:** `LEARNOVA-EXPORT-FINAL-SEC-001`  
**Phase:** J.4 — Final Local Engineering Closure  
**Date:** November 27, 2026  

---

## 1. Independent Security Audit & Phase J.4 Fix
- **Vulnerability Found & Fixed (`x-bypass-export-ratelimit`):** Independent audit of `apps/web/app/api/user/export/route.ts` revealed that `req.headers.get('x-bypass-export-ratelimit') === 'true'` previously bypassed rate limiting in any environment. Restricted bypass strictly to `process.env.NODE_ENV === 'test'` and added a regression test in `route.spec.ts` confirming `NODE_ENV=production` enforces HTTP `429` even when the header is sent.
- **Authentication & Isolation Verified (Mocked Supabase in Unit Tests):**
  - Cookie (`sb-*`) and `Authorization: Bearer <jwt>` requests are verified via `getSupabaseServerClient().auth.getUser()`.
  - Anonymous requests without credentials return `401 UNAUTHORIZED`; unconfigured Supabase returns `503 AUTH_UNCONFIGURED`; DB query errors return `500 EXPORT_QUERY_FAILED` (never fabricated exports).
  - Queries (`profiles`, `course_enrollments`, `posts`, `community_members`) filter strictly by verified `user.id`.
- **Rate Limiting & Privacy:** Atomic Upstash Redis `/eval` Lua script (`INCR` + `TTL` + `EXPIRE`) with fail-closed `503` in production; `userId` sanitized in `Content-Disposition`; `checksum_sha256` is an integrity checksum (not encryption); zero tokens/secrets logged.
- **Verification Scope:** **18 / 18** tests pass in `route.spec.ts` using mocked Supabase/Upstash `fetch`; live Supabase GoTrue & Upstash Redis verification remains pending Gate B–D.
