# LEARNOVA — GLOBAL PRODUCT READINESS MATRIX (PHASE N.2)

**Date:** 2026-11-28  

| Product Area | Evidence Observed (`apps/api/src/` & `apps/web/app/`) | Classification |
| :--- | :--- | :--- |
| **Authentication & Profiles** | `auth/`, `profiles/`, `app/auth/*`, `app/settings/` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Courses & Learning Paths** | `courses/`, `enrollments/`, `app/courses/*`, `app/dashboard/` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Communities** | `communities/`, `posts/`, `comments/`, `interactions/`, `app/communities/*` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Messaging (HTTP Persistence)** | `messages/`, `app/messages/` (`002`, `011` PGlite verified; **no WebSockets**) | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Creator Tools** | `channels/`, `monetization/` (`creator/earnings`), `app/creator/` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **AI Learning Assistance** | `ai/`, `app/ai-assistant/` (falls back to local engine without `GEMINI_API_KEY`) | **PARTIALLY IMPLEMENTED** (live LLM key optional/untested) |
| **Search & Discovery** | `courses/`, `posts/`, `app/explore/` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Notifications** | `notifications/`, `app/notifications/` (`004`, `012`) | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Moderation & Reporting** | `moderation/`, `app/admin/` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Child Safety & Guardianship** | `safety/`, `app/guardian/`, `app/profile/safety/` (`011` PGlite verified) | **IMPLEMENTED BUT NOT LIVE-VERIFIED** (gated on `BLK-07`) |
| **Internationalization** | `012_global_localization.sql`, `lib/i18n/` (`translation-parity.spec.ts`) | **IMPLEMENTED AND LOCALLY VERIFIED** |
| **Storage & Media** | `adapters/` (R2 + malware scan boundary) | **BLOCKED BY EXTERNAL DEPENDENCY** (`BLK-05` live R2 + AV) |
| **Monetization** | `monetization/`, `010`/`013`, `app/pricing/`, `app/checkout/` | **BLOCKED BY EXTERNAL DEPENDENCY** (`BLK-05` sandbox webhooks) |
| **Admin & Analytics** | `GET /api/v1/reports/telemetry`, `app/admin/` | **IMPLEMENTED BUT NOT LIVE-VERIFIED** |
| **Accessibility & Responsive Design** | Tailwind responsive layouts + `dropdown-a11y.spec.ts` + `e2e/staging-acceptance.spec.ts` | **PARTIALLY IMPLEMENTED** (live Chromium E2E `BLK-10` pending) |
