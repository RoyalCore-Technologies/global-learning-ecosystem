# LEARNOVA — ADMIN TELEMETRY SECURITY REPORT (PHASE K.2)

**Date:** 2026-11-28  
**Endpoint:** `GET /api/v1/reports/telemetry`  
**Frontend:** `apps/web/app/admin/page.tsx`

---

## 1. Security & Privacy Controls Verified

- **Route Ordering:** `@Get('telemetry')` is declared before `@Get(':id')` in [moderation.controller.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/moderation/moderation.controller.ts), preventing `'telemetry'` from matching `:id`.
- **Authorization:** Guarded by `@UseGuards(JwtAuthGuard, AdminGuard)`; non-admin callers receive `403 Forbidden`.
- **Aggregate-Only Data:** Queries use `{ count: 'exact', head: true }` on `profiles`, `courses`, `communities`, and `reports` (`status = 'PENDING'`). Zero row-level PII or private user records are selected or returned.
- **Fail-Honest Error Handling:** Any individual query error returns `null` for that metric (never `0` or fabricated KPI numbers), and [apps/web/app/admin/page.tsx](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/admin/page.tsx) renders `'Unavailable'` / `'Telemetry unavailable'`.

---

## 2. Verification Status

- **Mocked API Unit Tests:** [moderation.controller.spec.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/moderation/moderation.controller.spec.ts) (2/2 passed).
- **Mocked Web Tests:** [admin.spec.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/admin/admin.spec.ts) (3/3 passed).
- **Live Staging DB Verification:** Pending external Supabase activation.
