# LEARNOVA — INTEGRATION COMPLETION MATRIX
## Phase J.1 Frontend-to-Backend & Database Recovery Status

**Document ID:** `LEARNOVA-INTEGRATION-MATRIX-001`  
**Phase:** J.1 — Critical Remediation & Integration Completion  
**Date:** November 27, 2026  

---

## 1. Completed Frontend/Backend Integrations (Workstream B)

| Screen | Backend Endpoint | Integration Details | States & Tests |
|---|---|---|---|
| **Messages** (`apps/web/app/messages/page.tsx`) | `GET /api/v1/channels` | Fetches channels via `apiClient('channels?limit=20')` when `isDemoModeActive()` is `false`; preserves demo fallback only when demo mode is enabled. | Loading, error, empty, and `401`/`403` unauthorized banners; verified in `messages.spec.ts` (3 tests). |
| **Admin** (`apps/web/app/admin/page.tsx`) | `GET /api/v1/reports`, `PATCH /api/v1/reports/:id/resolve` | Fetches moderation queue and persists `RESOLVED`/`DISMISSED` actions via `apiClient` (`ModerationController` uses `@Controller('reports')`); protected by `JwtAuthGuard` + `AdminGuard` + edge `middleware.ts`. | Loading, error, `401`/`403` non-admin rejection; verified in `admin.spec.ts` (3 tests). |
| **Settings** (`apps/web/app/settings/page.tsx`) | `GET /api/v1/profiles/me`, `PATCH /api/v1/profiles/me` | Hydrates `display_name`, `bio`, `is_private` on mount and persists updates via `PATCH profiles/me`; protected by `JwtAuthGuard` + edge `middleware.ts`. | Loading, saving, error, `401` unauthorized states; verified in `settings.spec.ts` (3 tests). |

## 2. Database Recovery & PITR Audit (Workstream E)
- **Rollback Script Coverage:** Migrations `011`, `012`, and `013` have dedicated `*_rollback.sql` files tested in PGlite (`@platform/db`). Migrations `001`–`010` do not have individual rollback SQL scripts and depend on Supabase Point-in-Time Recovery (PITR) / baseline snapshots.
- **Safe Restoration Drill (To Run After Gate C):**
  1. Trigger manual pre-migration snapshot in Supabase (`learnova-staging-mumbai`).
  2. Apply `supabase db push` (`001`–`013`).
  3. Restore snapshot to a temporary isolated branch/instance and verify `pg_policies` (`profiles_select_privacy_aware`) and `profile_safety_settings` constraints remain intact.
