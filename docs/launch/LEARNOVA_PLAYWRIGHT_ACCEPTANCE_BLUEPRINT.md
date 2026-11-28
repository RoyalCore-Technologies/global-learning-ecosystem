# LEARNOVA — PLAYWRIGHT ACCEPTANCE BLUEPRINT (PHASE L.0)

**Date:** 2026-11-28  
**Current Repo State:** No `playwright.config.*` or Chromium binary is present locally (`NO_BROWSER`); **zero browser E2E tests have been executed**.

---

## 1. Missing Dependencies & Setup Commands

Run in a network-connected CI/staging runner:

```bash
pnpm add -Dw @playwright/test
pnpm exec playwright install chromium
```

---

## 2. Required Staging Browser Test Matrix

| Suite | Scenarios Covered |
| :--- | :--- |
| **Authentication & Session** | Sign in / sign out, expired JWT handling, unauthenticated redirect on protected routes (`/messages`, `/settings`, `/admin`) |
| **Messaging & Privacy** | Two authorized participants send/retrieve persisted messages; non-participant receives `403`; reload confirms DB persistence; `isSending` prevents double-submit |
| **Child Safety** | Minor (`TEEN`) blocked from unapproved adult DM (`403`); guardian consent redemption unblocks approved contact |
| **Data Export** | `GET /api/user/export` returns `401` unauthenticated and scoped user JSON when authenticated (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) |
| **Admin Telemetry** | `ADMIN` sees live counts on `/admin`; `STUDENT` receives `403`; failed telemetry renders `'Unavailable'` (never `0` or demo numbers) |
| **Error & Offline Handling** | Graceful `401`/`403`/`500` banners without demo fixture leakage |

**Verification Boundary:** Local `apps/web/**/*.spec.ts` tests use mocked `fetch`; they do **not** substitute for live Chromium execution against staging.
