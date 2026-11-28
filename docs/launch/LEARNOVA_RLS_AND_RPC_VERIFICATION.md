# LEARNOVA — RLS AND RPC VERIFICATION REPORT (PHASE K.2)

**Date:** 2026-11-28  
**Engine Tested Locally:** PGlite (PostgreSQL WASM) executing Migrations `001` through `011` in sequence  
**Live Supabase Status:** Pending external staging activation

---

## 1. Schema & Migration Verification

- **`002_learnova_master_schema.sql`:** Defines `public.conversations`, `public.conversation_participants` (unique `(conversation_id, user_id)`), and `public.messages` (`CHECK (char_length(content) >= 1 AND char_length(content) <= 10000)`), plus indexes `idx_conversations_updated`, `idx_conv_participants_user`, `idx_conv_participants_conv`, `idx_messages_conv_created`, and `idx_messages_sender`.
- **`011_child_safety_and_privacy.sql`:** Hardens `conversation_participants_insert_safe`, replaces `messages_insert` with `messages_insert_dynamic_safe`, and defines `public.can_post_in_conversation(p_conversation_id uuid, p_sender_id uuid)` as `SECURITY DEFINER STABLE SET search_path = public, pg_temp`.
- **Execution Grants:** `REVOKE EXECUTE ON FUNCTION public.can_post_in_conversation(uuid, uuid) FROM PUBLIC;` and `GRANT EXECUTE ... TO authenticated, service_role;`.

---

## 2. PGlite Acceptance Test Results (`packages/db/src/messaging-rls.spec.ts`)

| Test Case | Result | Verified Control |
| :--- | :--- | :--- |
| Two authorized participants persist & retrieve chronologically | **Passed** | `messages_select`, `messages_insert_dynamic_safe`, `ORDER BY created_at ASC` |
| Non-participant read & insert blocked | **Passed** | `conversations_select`, `messages_select`, `messages_insert_dynamic_safe` |
| Participant `sender_id` spoofing blocked | **Passed** | `auth.uid() = sender_id` check in `messages_insert_dynamic_safe` |
| Unapproved adult blocked from messaging minor; allowed after guardian approval | **Passed** | `can_post_in_conversation` RPC + `guardian_approved_contacts` |
| `anon` blocked from `can_post_in_conversation` | **Passed** | `REVOKE EXECUTE ... FROM PUBLIC` |
