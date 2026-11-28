# LEARNOVA — FRONTEND AUDIT
## Phase J Routes, Components, API Integration & State Review

**Document ID:** `LEARNOVA-FRONTEND-AUDIT-001`  
**Phase:** J — Complete Product-Wide Engineering Audit  
**Date:** November 27, 2026  

---

## 1. Route & API Integration Classification
- **API-Backed / Demo-Isolated Routes (24 routes):** `/explore`, `/posts/[slug]`, `/courses`, `/courses/[id]`, `/communities`, `/communities/[slug]`, `/communities/create`, `/creator`, `/dashboard`, `/ai-assistant`, `/notifications`, `/bookmarks`, `/profile/[username]`, `/profile/edit`, `/profile/safety`, `/guardian`, `/guardian/consent/redeem`, `/pricing`, `/checkout/success`, `/checkout/cancel`, `/auth/login`, `/auth/register`, `/api/user/export`, `/api/health`.
- **Local-Only / Simulated Pages Identified (3 pages):**
  1. `apps/web/app/messages/page.tsx`: Uses hardcoded `INITIAL_CONVERSATIONS` and `INITIAL_MESSAGES_MAP` instead of `apiClient` -> `/api/v1/channels`.
  2. `apps/web/app/admin/page.tsx`: Uses hardcoded `INITIAL_REPORTS` instead of `apiClient` -> `/api/v1/moderation/reports`.
  3. `apps/web/app/settings/page.tsx`: `handleSave()` toggles a local `saveSuccess` banner without persisting profile/safety updates via `PATCH /api/v1/profiles/me`.

## 2. State, Error Handling & Build Performance
- **Loading/Empty/Error/Unauthorized States:** Covered across `api-client.spec.ts`, `courses.spec.ts`, `creator.spec.ts`, `checkout.spec.ts`, and `fail-closed.spec.ts`.
- **Production Bundle:** `next build` compiles 32 routes (26 static + 6 dynamic) with `103 kB` shared First Load JS and `94.9 kB` Edge Middleware.
- **Concrete Fix Applied in Phase J:** Added `/admin`, `/guardian`, `/settings`, `/profile/edit`, and `/profile/safety` to `protectedRoutes` in `apps/web/lib/supabase/middleware.ts`, closing an edge-middleware protection gap.
