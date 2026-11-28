# LEARNOVA — MESSAGING PERSISTENCE AUDIT (PHASE K.1)

**Date:** 2026-11-28  
**Phase:** K.1 — Remaining Product Integration & Toolchain Closure  
**Blocker Addressed:** BLK-08 (Messaging Persistence)  
**Status:** Local API + Web Integration Implemented; Live Staging DB Verification Pending

---

## 1. Executive Summary

Prior to Phase K.1, `apps/web/app/messages/page.tsx` queried `GET /api/v1/channels?limit=20` (`ChannelsController`, which serves creator broadcast channels) and blocked message sending outside demo mode with `"Direct message sending requires live channel messaging persistence (not yet enabled in this build)."`.

Phase K.1 audited `packages/db/migrations/002_learnova_master_schema.sql` and `011_child_safety_and_privacy.sql` and confirmed that the relational messaging schema (`public.conversations`, `public.conversation_participants`, `public.messages`, and RPC `public.can_post_in_conversation`) already existed in the database layer, but had no NestJS module/controller/service exposing it.

---

## 2. Backend Implementation (`apps/api/src/messages/`)

| File | Purpose |
| :--- | :--- |
| [apps/api/src/messages/dto/send-message.dto.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/dto/send-message.dto.ts) | Validates `content` (`@IsString()`, `@IsNotEmpty()`, `@MaxLength(4000)`) and optional `reply_to_id` (`@IsUUID()`). |
| [apps/api/src/messages/messages.service.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.service.ts) | Implements `listConversations`, `getConversationMessages`, and `sendMessage` using `DatabaseService.getClient()`. |
| [apps/api/src/messages/messages.controller.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.controller.ts) | `@Controller('messages')` guarded by `@UseGuards(JwtAuthGuard)`: `GET conversations`, `GET conversations/:id`, `POST conversations/:id`. |
| [apps/api/src/messages/messages.module.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.module.ts) | Registers `MessagesController` and `MessagesService`, imported into `AppModule`. |
| [apps/api/src/messages/messages.service.spec.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/messages/messages.service.spec.ts) | 5 unit tests covering membership verification, minor-safety RPC rejection, message insertion, and DB failure handling. |

### Security & Child-Safety Controls
- **Authentication:** All endpoints require a valid JWT via `JwtAuthGuard` and extract `@CurrentUser()` (`user.id`).
- **Membership Enforcement:** `getConversationMessages` and `sendMessage` verify the caller exists in `conversation_participants` (`conversation_id`, `user_id`) and throw `ForbiddenException` otherwise.
- **Minor-Safety Gate:** `sendMessage` invokes Supabase RPC `can_post_in_conversation(conv_id, sender_id)` before inserting into `messages`, throwing `ForbiddenException` if blocked by minor/guardian policy.
- **Pagination:** `listConversations` and `getConversationMessages` bound `limit` to `1..50` and use `.range(from, to)`.

---

## 3. Frontend Integration (`apps/web/app/messages/`)

- Updated [apps/web/app/messages/page.tsx](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/messages/page.tsx):
  - When `!isDemoModeActive()`, loads conversations from `messages/conversations?limit=20`, loads thread history from `messages/conversations/${selectedConv.id}?limit=50`, and submits messages via `POST messages/conversations/${selectedConv.id}`.
  - Surfaces `401`/`403` errors cleanly without falling back to demo fixtures or simulating peer replies.
  - Retains demo fixtures and simulated peer replies strictly inside `isDemoModeActive()`.
- Updated [apps/web/app/messages/messages.spec.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/app/messages/messages.spec.ts) to test `messages/conversations`, thread fetch, `POST` send, and `403` error propagation.

---

## 4. Honest Boundaries & Remaining Staging Verification

- **No Real-Time WebSockets Claimed:** Persistence is HTTP request/response (`GET`/`POST`). Real-time WebSocket / Supabase Realtime subscriptions are not implemented in this phase.
- **Mocked Unit Tests Only:** `messages.service.spec.ts` (5/5 passing) and `messages.spec.ts` use mocked Supabase/fetch clients; live end-to-end verification against staging PostgreSQL/Supabase with RLS and `can_post_in_conversation` remains gated on staging activation.
