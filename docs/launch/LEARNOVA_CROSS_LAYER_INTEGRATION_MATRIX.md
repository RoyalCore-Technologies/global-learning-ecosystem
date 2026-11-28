# LEARNOVA — CROSS-LAYER INTEGRATION MATRIX (PHASE K.2)

**Date:** 2026-11-28  

| Feature / Route | Frontend (`apps/web`) | API Client | Backend Controller & Service | Database / Provider | Mocked Outside Demo Mode? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Messaging** (`/messages`) | `app/messages/page.tsx` (`isSending` lock, `currentUserId` `isSelf`) | `messages/conversations*` | `MessagesController` (`JwtAuthGuard`) → `MessagesService` | `conversations`, `conversation_participants`, `messages`, `can_post_in_conversation` | **No** (demo fixtures strictly inside `isDemoModeActive()`) |
| **Admin Ops** (`/admin`) | `app/admin/page.tsx` | `reports?limit=20`, `reports/telemetry` | `ModerationController` (`JwtAuthGuard`, `AdminGuard`) | `reports`, `profiles`, `courses`, `communities` | **No** (demo KPIs strictly inside `isDemoModeActive()`) |
| **Settings** (`/settings`) | `app/settings/page.tsx` | `profiles/me` | `ProfilesController` | `profiles` | **No** |
| **User Export** (`/api/user/export`) | Next.js Route Handler | Direct `GET /api/user/export` | `apps/web/app/api/user/export/route.ts` | Supabase user-scoped queries | **No** (demo fixtures require `isDemoModeActive()` or explicit demo flag) |
| **Guardian Consent** (`/guardian`) | `app/guardian/page.tsx` | `safety/*` | `SafetyController` → `SafetyService` | `guardian_consents` + `Resend` / mock adapter | **No** (local mock email adapter only when unconfigured) |
