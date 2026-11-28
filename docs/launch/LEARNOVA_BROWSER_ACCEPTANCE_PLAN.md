# LEARNOVA — BROWSER ACCEPTANCE PLAN
## Phase J.1 14-Journey Verification Matrix (Local vs. Live Staging)

**Document ID:** `LEARNOVA-BROWSER-ACCEPTANCE-001`  
**Phase:** J.1 — Critical Remediation & Integration Completion  
**Date:** November 27, 2026  

---

| # | User Journey | Local Automated Coverage | Live Staging Browser Verification (Pending Gate D) |
|---|---|---|---|
| 1 | Registration & Age-Gated Onboarding | `user-journeys.spec.ts`, `child-safety.spec.ts` | Verify real Supabase Auth signup + email confirmation |
| 2 | Login, Session Refresh & Fail-Closed Auth | `fail-closed.spec.ts`, `jwt.strategy.spec.ts` | Verify OAuth callback + cookie refresh + `/auth/login` |
| 3 | Profile View & Settings Persistence | `profile.spec.ts`, `settings.spec.ts` (`PATCH profiles/me`) | Verify profile edits persist across page reload |
| 4 | Minor Safety & Privacy Controls | `safety.spec.ts`, `minor-safety-regression.spec.ts` | Verify `is_private=true` lock for <18 accounts |
| 5 | Guardian Consent Dispatch & 72h Redemption | `guardian.spec.ts`, `safety.service.spec.ts`, `adapters.spec.ts` | Verify real Resend email link + token redemption |
| 6 | Explore Feed & Multilingual/RTL UI | `explore.spec.ts`, `i18n.spec.ts` (10 languages) | Verify responsive mobile/tablet/desktop + Arabic RTL |
| 7 | Knowledge Post Creation & Comments | `posts.service.spec.ts`, `comments.service.spec.ts` | Verify live post creation and comment thread |
| 8 | Course Catalog, Enrollment & Progress | `courses.spec.ts`, `learning-platform.spec.ts` | Verify lesson completion + certificate state |
| 9 | Creator Studio & Analytics | `creator.spec.ts`, `creator-ecosystem.spec.ts` | Verify live creator course publishing |
| 10 | Communities & Study Channels | `communities.spec.ts`, `community-wizard.spec.ts` | Verify community creation & membership |
| 11 | Academic Messaging (`/messages`) | `messages.spec.ts` (`GET /api/v1/channels` + `401`) | Verify channel list + minor DM restriction enforcement |
| 12 | Notifications & Bookmarks | `notifications.spec.ts`, `interactions.service.spec.ts` | Verify real-time notification read state |
| 13 | Moderation & Admin Queue (`/admin`) | `admin.spec.ts` (`GET/PATCH /api/v1/reports` + `403`) | Verify Admin vs. CSO queue isolation |
| 14 | Academic Data Export & Rate Limiting | `route.spec.ts` (Upstash `/eval`, `429`, `503`, SHA-256) | Verify live Upstash Redis rate limit + JSON download |
