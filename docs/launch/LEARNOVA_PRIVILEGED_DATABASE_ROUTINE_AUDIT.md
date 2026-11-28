# LEARNOVA — PRIVILEGED DATABASE ROUTINE AUDIT (PHASE L.1)

**Date:** 2026-11-28  
**Scope:** All `SECURITY DEFINER` functions, RPCs, `REVOKE`/`GRANT EXECUTE` statements, and triggers in migrations `001`–`013`

---

## 1. Privileged Function & RPC Inventory

| Function | Migration | `search_path` | Execution Grants | Purpose / Safety |
| :--- | :---: | :--- | :--- | :--- |
| `prevent_unauthorized_role_assignment()` | `001` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `supabase_admin` | Trigger preventing role self-escalation |
| `is_platform_admin(uuid)` | `002` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `authenticated`, `service_role`, `supabase_admin` | Recursion-safe RLS helper |
| `is_conversation_member(uuid, uuid)` | `002` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `authenticated`, `service_role`, `supabase_admin` | Recursion-safe RLS helper |
| `is_community_member(uuid, uuid)` | `002` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `authenticated`, `service_role`, `supabase_admin` | Recursion-safe RLS helper |
| `update_updated_at_column()` | `002` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `supabase_admin` | Trigger timestamp updater |
| `handle_new_user()` | `002` / `012` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `supabase_admin` | Sanitizes onboarding role (`STUDENT`/`BEGINNER`) & BCP-47 lang |
| `prevent_unauthorized_channel_verification()` | `002` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `supabase_admin` | Trigger protecting creator channel verification |
| `prevent_audit_log_tampering()` | `002` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `supabase_admin` | Trigger enforcing immutable audit logs |
| `bootstrap_initial_admin(text, text)` | `002` | `public, auth, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `service_role`, `supabase_admin` | One-time admin bootstrap (no `authenticated` grant) |
| `sync_post_stats()`, `create_social_notification()` | `004` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `service_role`, `authenticated` | Trigger functions |
| `sync_course_progress()`, `sync_course_enrollment_count()` | `005` | `public, pg_temp` | Trigger functions | Course progress & enrollment counters |
| `sync_community_member_count()`, `sync_channel_subscriber_count()` | `006` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `postgres`, `authenticated`, `service_role`, `supabase_admin` | Trigger functions |
| `handle_new_user_safety_settings()`, `enforce_minor_privacy_defaults()`, `prevent_child_safety_tampering()`, `prevent_safety_settings_tampering()` | `011` | `public, pg_temp` | Trigger functions | Enforces fail-closed minor defaults & blocks tampering |
| `calculate_conservative_age(varchar)`, `has_active_educational_nexus(uuid, uuid)` | `011` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `authenticated`, `service_role` | Read-only `STABLE` safety helpers |
| `can_send_direct_message_internal(uuid, uuid)` | `011` | `public, pg_temp` | `REVOKE FROM PUBLIC, anon, authenticated`; `service_role`, `postgres` | Internal safety policy evaluator |
| `can_send_direct_message(uuid, uuid)` | `011` | `public, pg_temp` | `REVOKE FROM PUBLIC, anon`; `anon`, `authenticated`, `service_role` | RLS/policy wrapper |
| `can_post_in_conversation(uuid, uuid)` | `011` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `authenticated`, `service_role` | Conversation DM/group safety gate |
| `redeem_guardian_consent_token(...)`, `revoke_guardian_consent(...)` | `011` | `public, auth, pg_temp` / `public, pg_temp` | `REVOKE FROM PUBLIC`; `authenticated`, `service_role` | Atomic token-hashed guardian consent lifecycle |
| `execute_user_privacy_tombstone(uuid)` | `011` | `public, pg_temp` | `REVOKE FROM PUBLIC`; `service_role` only | GDPR/COPPA anonymization |
| `is_active_admin()` | `011` | `public, pg_temp` | `anon`, `authenticated`, `service_role` | RLS admin check helper |
| `process_monetization_webhook(...)` | `013` | `public, pg_temp` | `REVOKE ALL FROM public, authenticated, anon`; `service_role` only | Atomic billing/entitlement mutation (hardened in L.0) |
