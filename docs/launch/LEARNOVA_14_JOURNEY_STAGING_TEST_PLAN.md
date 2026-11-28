# LEARNOVA — 14-JOURNEY STAGING TEST PLAN
## Phase K.0 Preconditions, Test Accounts, Steps, Security Assertions & Evidence

**Document ID:** `LEARNOVA-14-JOURNEY-PLAN-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  

---

**Online Playwright Setup (Pending Network + Gate D):**
```bash
pnpm --filter @platform/web add -D @playwright/test && npx playwright install chromium
```

| # | Journey | Test Account | Steps & Expected Result | Security / Failure Criteria | Evidence & Scope |
|---|---|---|---|---|---|
| 1 | **Registration & Age Onboarding** | Synthetic Adult & Teen QA | Register via `/auth/register`, declare birth month -> Teen forced `is_private=true` | Fail if `?demo=true` bypasses auth or <18 is public | Screenshot + DB `age_bracket` (Live Staging) |
| 2 | **Login & Fail-Closed Session** | Adult QA | Sign in via `/auth/login`, visit `/dashboard` -> 200 OK; clear session -> redirect/401 | Fail if protected route renders without JWT | Network trace (Live Staging; contract tested locally) |
| 3 | **Profile & Settings (`/settings`)** | Adult QA | Edit `display_name`/`bio`, save -> `PATCH /api/v1/profiles/me` 200 OK, persists on reload | Fail if unauthenticated `PATCH` succeeds | API response + reload check (Live Staging) |
| 4 | **Minor Safety (`/profile/safety`)** | Synthetic Teen QA | Attempt to set `is_private=false` -> blocked by DB trigger `42501` | Fail if minor profile becomes public | Error toast + DB check (PGlite local + Live Staging) |
| 5 | **Guardian Consent (`/guardian`)** | Synthetic Child + Parent QA | Child requests consent -> Parent receives Resend email -> redeems within 72h -> revokes | Fail if token returned to child or works after revoke | Resend log + DB `status` (Live Staging) |
| 6 | **Explore, Search & i18n/RTL** | Anonymous / Adult QA | Search `/explore`, switch to `ar` -> RTL `dir="rtl"` & Arabic strings render | Fail if English fallback leaks or layout breaks | Mobile/Desktop screenshots (Live Staging) |
| 7 | **Content Creation & Comments** | Adult QA | Create post, add comment -> `201 Created`, appears in feed | Fail if XSS payload executes | Post URL + DOM check (Live Staging) |
| 8 | **Courses & Learning Progress** | Adult QA | Enroll in course, complete lesson -> progress updates | Fail if unauthorized user accesses paid content | Progress % check (Live Staging) |
| 9 | **Creator Studio (`/creator`)** | Educator QA | Create draft course/lesson -> `201 Created` | Fail if `STUDENT` role accesses creator publish | Role `403` check (Live Staging) |
| 10 | **Communities (`/communities`)** | Adult QA | Create community via wizard, join/leave -> updates membership | Fail if non-member posts in private community | Community slug check (Live Staging) |
| 11 | **Messaging (`/messages`)** | Adult & Child QA | Load `/messages` -> `GET /api/v1/channels`; adult DM to unapproved child -> blocked | Fail if unapproved adult messages `CHILD` | `can_send_direct_message=false` (Live Staging) |
| 12 | **Notifications & Bookmarks** | Adult QA | Bookmark post, check `/notifications` -> unread badge updates | Fail if cross-user notifications leak | API payload check (Live Staging) |
| 13 | **Moderation & CSO (`/admin`)** | Admin QA + CSO QA | General Admin sees `/reports` (non-CSO); only CSO accesses `child-safety/queue` | Fail if general Admin reads CSO queue (`must be 403`) | `403` vs `200` logs (Live Staging) |
| 14 | **Export & Rate Limit (`/api/user/export`)** | Adult QA | Call export -> `200` + `checksum_sha256`; 6th call -> `429` | Fail if `x-bypass-export-ratelimit` works or other user's data appears | JSON diff + `429` headers (Unit local + Live Staging) |
