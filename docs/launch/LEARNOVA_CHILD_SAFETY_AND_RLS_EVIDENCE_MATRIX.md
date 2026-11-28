# LEARNOVA — CHILD SAFETY & RLS EVIDENCE MATRIX (PHASE K.3)

**Date:** 2026-11-28  

| Control / Policy | Implemented | Unit-Tested (Mocked) | Real SQL / PGlite Tested | Live Staging Tested |
| :--- | :--- | :--- | :--- | :--- |
| `conversations_select` & `messages_select` (`is_conversation_member`) | Yes (`002`) | Yes (`messages.service.spec.ts`) | Yes (`messaging-rls.spec.ts` 5/5) | Pending |
| `messages_insert_dynamic_safe` (`auth.uid() = sender_id` + membership + `can_post_in_conversation`) | Yes (`011`) | Yes (`messages.service.spec.ts`) | Yes (`messaging-rls.spec.ts`) | Pending |
| `can_post_in_conversation` (`SECURITY DEFINER`, `SET search_path = public, pg_temp`, `REVOKE FROM PUBLIC`) | Yes (`011`) | Yes (`messages.service.spec.ts`) | Yes (`messaging-rls.spec.ts`, `child-safety.spec.ts` 16/16) | Pending |
| Teen `GUARDIAN_APPROVED` & `guardian_approved_contacts` enforcement | Yes (`011`) | Yes (`safety.service.spec.ts`, `minor-safety-regression.spec.ts`) | Yes (`messaging-rls.spec.ts`, `child-safety.spec.ts`) | Pending |
| Guardian consent out-of-band token lifecycle | Yes (`011` + `SafetyService`) | Yes (`safety.service.spec.ts` 16/16) | Yes (`child-safety.spec.ts`) | Pending |
| Demo-mode isolation (`isDemoModeActive()`) | Yes (web routes + export) | Yes (`demo-regression.spec.ts`, `route.spec.ts`) | N/A | Pending |

### PGlite Migrations Executed
`messaging-rls.spec.ts` and `child-safety.spec.ts` execute migrations `001` through `011` in exact sequence against PGlite PostgreSQL WASM, exercising `conversations`, `conversation_participants`, `messages`, `profiles`, `profile_safety_settings`, `guardian_approved_contacts`, and `can_post_in_conversation` under `SET ROLE authenticated` / `SET ROLE anon` with `request.jwt.claim.sub`.
