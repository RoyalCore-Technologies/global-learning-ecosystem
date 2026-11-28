# LEARNOVA — DATABASE ACTIVATION SAFETY PACKAGE (PHASE N.2)

**Date:** 2026-11-28  
**Status:** **AWAITING ADULT APPROVAL** — Do not connect to or modify any remote database without explicit adult authorization.

## 1. Migration Order & Dependency Map (`001`–`013`)
- `001_role_security_policy.sql` → `002_learnova_master_schema.sql` (core profiles, conversations, messages, notifications) → `003_storage_buckets.sql` → `004_social_foundation.sql` → `005_learning_foundation.sql` → `006_creator_community.sql` → `007_ai_learning_foundation.sql` → `008_adaptive_learning.sql` → `009_ai_safety_and_localization.sql` → `010_monetization_webhooks.sql` → `011_child_safety_and_privacy.sql` → `012_global_localization.sql` → `013_monetization_inbox_hardening.sql`.

## 2. Backup, PITR, Rollback & Post-Migration Checks
- **Pre-Check:** Confirm automated daily backups + PITR active on staging Supabase before `001`.
- **Rollback Limits:** Only `011`, `012`, `013` have `*_rollback.sql` scripts (data-destructive for added columns); `001`–`010` require PITR restore.
- **Post-Migration Tests:** Confirm `process_monetization_webhook` is `service_role`-only, `can_post_in_conversation` blocks unapproved minor DMs, and `messages_insert_dynamic_safe` blocks `sender_id` spoofing.

## 3. Approval Record Template
- **Adult Account Holder:** `__________________` | **Date/Time:** `__________` | **PITR Verified:** `[ ] Yes` | **Target:** `Staging Only`
