# LEARNOVA — SECURITY AND PRIVACY GAP REPORT (PHASE N.3)

**Date:** 2026-11-28  

- **Gap Found & Closed in N.3:** `apps/web/app/messages/page.tsx` initialized `selectedConv` and `messagesMap` React state with `INITIAL_CONVERSATIONS[0]` and `INITIAL_MESSAGES_MAP` outside `isDemoModeActive()`. Fixed to initialize `null` and `{}` with a safe empty-selection guard and regression test in `apps/web/app/messages/messages.spec.ts`.
- **Previously Closed Controls Verified:** `013` `process_monetization_webhook` restricted to `service_role`; `MessagesController` `ParseUUIDPipe` + `JwtAuthGuard` + `can_post_in_conversation`; `ModerationController` `getTelemetry` guarded by `AdminGuard`; `/api/user/export` fail-closed auth.
- **Remaining External Gaps:** Live Supabase RLS verification (`BLK-02`), live Redis fail-closed rate limiting (`BLK-03`), live malware scanning (`BLK-05`), and legal/safeguarding sign-off (`BLK-07`).
