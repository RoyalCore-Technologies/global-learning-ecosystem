# LEARNOVA — ADMIN TELEMETRY COMPLETION REPORT (PHASE K.1)

**Date:** 2026-11-28  
**Phase:** K.1 — Remaining Product Integration & Toolchain Closure  
**Blocker Addressed:** BLK-08 (Admin Operational Telemetry)  
**Status:** Local API + Web Integration Implemented; Live Staging DB Verification Pending

---

## 1. Executive Summary

Prior to Phase K.1, `apps/web/app/admin/page.tsx` fetched `GET /api/v1/reports?limit=20` for moderation items, while the overview KPI cards displayed `'—'` with `'Live telemetry endpoint pending'` outside demo mode.

Phase K.1 implemented `GET /api/v1/reports/telemetry` in `ModerationController`, protected by `JwtAuthGuard` and `AdminGuard`, and wired `apps/web/app/admin/page.tsx` to display real database counts or explicit `'Unavailable'` states.

---

## 2. Backend Implementation (`apps/api/src/moderation/`)

- **Endpoint:** `GET /api/v1/reports/telemetry` in [apps/api/src/moderation/moderation.controller.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/moderation/moderation.controller.ts) (declared **above** `@Get(':id')` so `'telemetry'` is never captured as a report `:id`).
- **Guards:** `@UseGuards(JwtAuthGuard, AdminGuard)`.
- **Queries:** Runs parallel `{ count: 'exact', head: true }` queries via `DatabaseService.getClient()` against:
  - `profiles` (`activeUsers`)
  - `courses` (`totalCourses`)
  - `communities` (`totalCommunities`)
  - `reports` with `.eq('status', 'PENDING')` (`pendingReports`)
- **Fail-Honest Behavior:** If any individual count query returns an `error`, that field is returned as `null` rather than fabricating or falling back to static numbers.
- **Unit Tests:** Added [apps/api/src/moderation/moderation.controller.spec.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/moderation/moderation.controller.spec.ts) (2/2 passing) verifying exact counts and `null` propagation on partial DB errors.

---

## 3. Frontend Integration (`apps/web/app/admin/`)

- Updated [apps/web/app/admin/page.tsx](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/admin/page.tsx):
  - Fetches `reports?limit=20` and `reports/telemetry` in parallel via `Promise.allSettled` when `!isDemoModeActive()`.
  - Displays formatted live counts for `Active Scholars`, `Verified Curricula`, `Research Guilds`, and `Pending Safety Flags`, or `'Unavailable'` / `'Telemetry unavailable'` if null or errored.
  - Preserves demo figures (`12,480`, `48`, `142`) strictly inside `isDemoModeActive()`.
- Updated [apps/web/app/admin/admin.spec.ts](file:///wsl.localhost/Ubuntu/home\noush\global-learning-ecosystem\apps\web\app\admin\admin.spec.ts) to verify `reports/telemetry` fetch and `403 Forbidden` rejection for non-admin callers.

---

## 4. Honest Boundaries

- Unit tests use mocked Supabase and `fetch` clients; live count queries against staging data and RLS/service-role policies will be validated during staging activation.
