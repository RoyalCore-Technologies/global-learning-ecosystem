# LEARNOVA — SOCIAL AND CREATOR CAPABILITY AUDIT (PHASE N.3)

**Date:** 2026-11-28  

- **Communities, Posts, Comments & Interactions:** Backed by `communities/`, `posts/`, `comments/`, `interactions/`, `bookmarks.controller.ts`, and `004`/`006` migrations (`18` + `10` + `6` + `10` API unit tests; `7` + `10` PGlite tests).
- **Creator Channels & Earnings:** `channels/` (`10` unit tests) and `GET /api/v1/monetization/creator/earnings` (`JwtAuthGuard` + `AUTHORIZED_COURSE_CREATOR_ROLES`).
- **Messaging:** HTTP persistence via `MessagesController` (`GET/POST /api/v1/messages/conversations*`), `JwtAuthGuard`, `ParseUUIDPipe`, `assertParticipant`, and `can_post_in_conversation`. No WebSocket/Realtime transport is implemented or claimed.
- **External Gap:** Creator payouts and live social feeds require staging Supabase and payment provider credentials (`BLK-02`, `BLK-05`).
