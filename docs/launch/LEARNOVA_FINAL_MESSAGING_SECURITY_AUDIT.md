# LEARNOVA — FINAL MESSAGING SECURITY AUDIT (PHASE K.3)

**Date:** 2026-11-28  
**Path Audited:** `apps/web/app/messages/page.tsx` → `apiClient` → `JwtAuthGuard` → `MessagesController` → `MessagesService` → Supabase → PostgreSQL RLS & `can_post_in_conversation`

---

## 1. Security Control Verification

| Control | Implementation & Evidence | Status |
| :--- | :--- | :--- |
| **Authenticated Sender Identity** | `MessagesController` enforces class-level `@UseGuards(JwtAuthGuard)`; `@CurrentUser()` supplies `user.id` (never accepted from request body). | Implemented & Unit-Tested |
| **UUID Path Validation** | `@Param('id', ParseUUIDPipe)` rejects non-UUID conversation IDs with `400 Bad Request`. | Implemented & Unit-Tested |
| **Conversation Membership** | `assertParticipant` queries `conversation_participants` and throws `ForbiddenException`; RLS `conversations_select` and `messages_select` enforce `is_conversation_member`. | Implemented, Unit-Tested & PGlite-Tested |
| **Sender Spoofing Prevention** | `MessagesService.sendMessage` sets `sender_id: userId`; RLS `messages_insert_dynamic_safe` enforces `auth.uid() = sender_id`. | Implemented & PGlite-Tested |
| **No Alternate Bypass Paths** | Codebase grep across `apps/api/src/` confirms `MessagesController` (`@Controller('messages')`) is the sole `conversations` / `can_post_in_conversation` API surface. | Verified |
| **Minor-Safety Gate** | `sendMessage` invokes `can_post_in_conversation(p_conversation_id, p_sender_id)` (`SECURITY DEFINER STABLE SET search_path = public, pg_temp`; `REVOKE EXECUTE ... FROM PUBLIC`, `GRANT ... TO authenticated, service_role`); RLS `messages_insert_dynamic_safe` also enforces it in SQL. | Implemented, Unit-Tested & PGlite-Tested |
| **Pagination & Bounds** | `listConversations` orders by `joined_at DESC` (`limit` 1..50, `page >= 1`); `getConversationMessages` orders by `created_at ASC` (`limit` 1..100, `page >= 1`). | Implemented & Unit-Tested |
| **Duplicate Send & Concurrency** | Frontend `isSending` prevents accidental UI double-submits; it is a client-side UX guard only and does not claim distributed idempotency across concurrent API clients. | Implemented |
| **Rate Limiting & Error Hygiene** | Global `ThrottlerGuard` (`APP_GUARD` in `AppModule`); errors log server-side and return generic `InternalServerErrorException` messages without leaking DB internals. | Implemented |
| **Transport Scope** | HTTP request/response persistence only; **no WebSocket or Realtime transport is implemented or claimed**. | Verified |
