# LEARNOVA — DATABASE MIGRATION AND RECOVERY PLAN (PHASE M.1)

**Date:** 2026-11-28  
**Constraint:** Do **not** execute remote migrations until adult-authorized staging Supabase is provisioned.

1. **Pre-Migration Schema Checks:** Verify clean target database (`public` schema), Postgres 15+, and `auth`/`storage` Supabase schemas.
2. **Backup & PITR Prerequisites:** Enable automated daily snapshots and Point-in-Time Recovery (PITR) on staging Supabase **before** running `001`.
3. **Ordered Execution Plan:** Apply sequentially: `001_role_security_policy.sql` → `002_learnova_master_schema.sql` → `003_storage_buckets.sql` → `004_social_foundation.sql` → `005_learning_foundation.sql` → `006_creator_community.sql` → `007_ai_learning_foundation.sql` → `008_adaptive_learning.sql` → `009_ai_safety_and_localization.sql` → `010_monetization_webhooks.sql` → `011_child_safety_and_privacy.sql` → `012_global_localization.sql` → `013_monetization_inbox_hardening.sql`.
4. **Rollback Limitations:** Only `011`, `012`, and `013` have dedicated `*_rollback.sql` scripts, and rolling them back drops newly added columns/data (`preferred_language`, `retry_count`, etc.). Earlier `001`–`010` require PITR restore.
5. **Post-Migration RLS & RPC Acceptance:** Verify `process_monetization_webhook` is executable by `service_role` only, `can_post_in_conversation` blocks unapproved minor DMs, and `messages_insert_dynamic_safe` blocks `sender_id` spoofing.
6. **Approval Checklist:** Adult Cloud Account Holder approval + Migration Operator sign-off before execution.
