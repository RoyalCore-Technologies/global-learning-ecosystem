# LEARNOVA — APPLICATION SECURITY FINAL REVIEW (PHASE L.1)

**Date:** 2026-11-28  

| Domain | Control Verified | Evidence | Live Staging Dependency |
| :--- | :--- | :--- | :--- |
| **JWT Authentication** | `JwtAuthGuard` (`AuthGuard('jwt')`) rejects missing/expired Supabase JWTs with `401`. | `jwt-auth.guard.ts`, `jwt.strategy.spec.ts` (23/23) | Live `SUPABASE_JWT_SECRET` |
| **Admin Authorization** | `AdminGuard` enforces `user.role === UserRole.ADMIN`, rejecting `STUDENT`/unauthenticated with `403`. | `admin.guard.ts`, `admin.guard.spec.ts` (4/4), `moderation.controller.spec.ts` (4/4) | Live admin role assignment |
| **Messaging & Child Safety** | `MessagesController` (`JwtAuthGuard`, `ParseUUIDPipe`), `assertParticipant`, `can_post_in_conversation` RPC, PGlite RLS `messages_insert_dynamic_safe`. | `messages.controller.spec.ts` (3/3), `messages.service.spec.ts` (5/5), `messaging-rls.spec.ts` (5/5) | Live Supabase RLS + Resend consent emails |
| **User Export Isolation** | `apps/web/app/api/user/export/route.ts` uses verified Supabase auth (`401` unauthenticated) and isolates demo fixtures inside `isDemoModeActive()`. | `route.spec.ts` (18/18) | Live Supabase session cookies/tokens |
| **Rate-Limit Fail-Closed** | Global `ThrottlerGuard` (`APP_GUARD`); Redis limiter configured to fail closed in production. | `app.module.ts`, `resilience.spec.ts` (28/28) | Live `REDIS_URL` |
| **Storage Access** | R2-compatible adapter with upload size/MIME validation and malware-scan integration boundary. | `adapters.spec.ts` (9/9) | Live R2 bucket + live malware scanner |
| **Logging & Error Hygiene** | Server errors log details internally and return sanitized `400`/`401`/`403`/`500` responses; Sentry filters PII. | `messages.service.ts`, `moderation.controller.ts` | Live `SENTRY_DSN` |
