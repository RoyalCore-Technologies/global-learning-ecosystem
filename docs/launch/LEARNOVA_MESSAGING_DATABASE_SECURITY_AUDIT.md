# LEARNOVA — MESSAGING & DATABASE SECURITY AUDIT (PHASE K.2)

**Date:** 2026-11-28  
**Scope:** `MessagesModule`, `MessagesController`, `MessagesService`, `SendMessageDto`, `app.module.ts`, `apps/web/app/messages/page.tsx`, migrations `002` & `011`

---

## 1. End-to-End Contract Verification

| Requirement | Verified Behavior | Source |
| :--- | :--- | :--- |
| Endpoint parity | `GET /api/v1/messages/conversations`, `GET /api/v1/messages/conversations/:id`, `POST /api/v1/messages/conversations/:id` match `apiClient('messages/conversations...')` | [messages.controller.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.controller.ts), [page.tsx](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/messages/page.tsx) |
| Authentication | Class-level `@UseGuards(JwtAuthGuard)` on `MessagesController` | [messages.controller.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.controller.ts) |
| Sender identity | `@CurrentUser()` (`user.id`) enforced; `SendMessageDto` only accepts `content` | [send-message.dto.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/dto/send-message.dto.ts) |
| Membership check | `assertParticipant(userId, conversationId)` queries `conversation_participants` and throws `ForbiddenException` | [messages.service.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.service.ts) |
| Minor-safety gate | `sendMessage` executes RPC `can_post_in_conversation(p_conversation_id, p_sender_id)` and throws `ForbiddenException` unless `true` | [messages.service.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.service.ts) |
| Validation & limits | `content` 1–10,000 chars (`SendMessageDto` matches DB `CHECK`); `limit` bounded `1..50` / `1..100`; `joined_at DESC` & `created_at ASC` ordering | [messages.service.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.service.ts) |
| Rate limiting | Global `ThrottlerGuard` registered via `APP_GUARD` in `AppModule` | [app.module.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/app.module.ts) |
| Demo isolation | Fixtures and simulated peer replies execute only when `isDemoModeActive()` is `true`; non-demo mode surfaces `401`/`403` errors | [page.tsx](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/messages/page.tsx) |
| Transport scope | HTTP request/response persistence only; **no WebSocket or Realtime subscription is implemented or claimed** | — |
