# LEARNOVA — ADMIN TELEMETRY FINAL AUDIT (PHASE K.3)

**Date:** 2026-11-28  
**Endpoint:** `GET /api/v1/reports/telemetry` ([moderation.controller.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/moderation/moderation.controller.ts))  
**Frontend:** [apps/web/app/admin/page.tsx](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/admin/page.tsx)

---

## 1. Security & Integrity Findings

- **Auth & Role Guard:** `@UseGuards(JwtAuthGuard, AdminGuard)` is verified on `ModerationController.prototype.getTelemetry`; `AdminGuard` requires `user.role === UserRole.ADMIN` and throws `ForbiddenException` for `STUDENT` or unauthenticated callers.
- **Route Precedence:** `@Get('telemetry')` is declared before `@Get(':id')` so `'telemetry'` is never treated as a report ID.
- **Aggregate-Only Output:** Executes `{ count: 'exact', head: true }` on `profiles`, `courses`, `communities`, and `reports` (`status = 'PENDING'`). Zero row-level records, emails, usernames, or message contents are queried or returned.
- **Genuine `0` vs Unavailable (`null`):** Query errors return `null` (never `0` or static fallback numbers), while genuine zero counts return `0`. Frontend renders `'Unavailable'` / `'Telemetry unavailable'` for `null` or rejected requests.
- **Tests:** `moderation.controller.spec.ts` (4/4 passed) and `admin.spec.ts` (3/3 passed) verify guard metadata, `AdminGuard` rejection, `0` vs `null` handling, and `403` client propagation. Live staging DB verification remains pending.
