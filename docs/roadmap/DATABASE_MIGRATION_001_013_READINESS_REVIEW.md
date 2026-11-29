# LEARNOVA — DATABASE MIGRATION 001–013 READINESS REVIEW

**Date:** 2026-11-29  
**Constraint:** Read-only local review; **do not execute remote migrations without adult authorization and verified PITR**.

## 1. Ordered Execution & Dependencies (`001`–`013`)
1. `001_role_security_policy.sql` — role elevation prevention trigger (`prevent_unauthorized_role_assignment`).
2. `002_learnova_master_schema.sql` — core tables (`profiles`, `conversations`, `conversation_participants`, `messages`, `reports`), RLS helpers (`is_platform_admin`, `is_conversation_member`, `is_community_member`).
3. `003_storage_buckets.sql` — storage bucket definitions & policies.
4. `004_social_foundation.sql` → `005_learning_foundation.sql` → `006_creator_community.sql` → `007_ai_learning_foundation.sql` → `008_adaptive_learning.sql` → `009_ai_safety_and_localization.sql` → `010_monetization_webhooks.sql`.
5. `011_child_safety_and_privacy.sql` — minor privacy defaults, `can_post_in_conversation`, `messages_insert_dynamic_safe`, `redeem_guardian_consent_token`, `execute_user_privacy_tombstone` (`service_role` only).
6. `012_global_localization.sql` — `preferred_language`, `courses.language`, `notifications.template_key`/`template_params`.
7. `013_monetization_inbox_hardening.sql` — webhook retry columns & `process_monetization_webhook` (`REVOKE ALL ... FROM public, authenticated, anon; GRANT EXECUTE ... TO service_role;`).

## 2. Destructive / Rollback Limitations & Validation Queries
- **Rollback Limits:** Only `011`, `012`, and `013` have `*_rollback.sql` scripts, and rolling them back drops newly added columns/data. `001`–`010` require PITR restore.
- **Post-Migration Validation Queries:**
  - Confirm `has_function_privilege('authenticated', 'public.process_monetization_webhook(...)', 'EXECUTE') = false`.
  - Confirm `can_post_in_conversation` returns `false` for unapproved adult → `TEEN` DM.
