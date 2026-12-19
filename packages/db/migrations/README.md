# Learnova Database Migrations

Version-controlled SQL migrations for Supabase PostgreSQL.

## Migration History

1. **`001_role_security_policy.sql`**
   Foundational role security trigger and function definition (`prevent_unauthorized_role_assignment()`). Guarantees zero-trust server-controlled role assignment.

2. **`002_learnova_master_schema.sql`**
   Master database migration covering all 12 platform architectural modules:
   - Module 1: Identity & Access Control (`profiles`, `handle_new_user()` trigger)
   - Module 2: Social Graph (`follows`)
   - Module 3: Creator Channels & Publications (`creator_channels`, `channel_subscribers`)
   - Module 4: Communities (`communities`, `community_members`)
   - Module 5: Content Management (`posts`, `tags`, `post_tags`, `comments`)
   - Module 6: Feed & Bookmarks (`interactions`, `bookmarks`)
   - Module 7: Courses, Lessons & Learning Progress (`courses`, `course_modules`, `lessons`, `course_enrollments`, `lesson_progress`)
   - Module 8: Direct & Group Messaging (`conversations`, `conversation_participants`, `messages`)
   - Module 9: Notifications (`notifications`)
   - Module 10: Trust & Safety (`reports`)
   - Module 11: Monetization Foundations (`subscriptions`, `creator_payout_records`)
   - Module 12: Platform Operations & Audit Logs (`role_audit_logs`, `system_audit_logs`)
   - Recursion-safe RLS policies across all tables.

3. **`003_storage_buckets.sql`**
   Supabase Storage bucket provisioning and RLS policies (`avatars`, `content-media`, `course-materials`, `project-artifacts`).
4. **`004_social_foundation.sql`** — Social posts, comments, upvotes, and citations.
5. **`005_learning_foundation.sql`** — Quizzes, question banks, submissions, and mastery tracking.
6. **`006_creator_community.sql`** — Communities, channels, memberships, and creator studio schemas.
7. **`007_ai_learning_foundation.sql`** — AI tutor sessions and message logs.
8. **`008_adaptive_learning.sql`** — Knowledge graph concepts, prerequisites, and adaptive mastery.
9. **`009_ai_safety_and_localization.sql`** — AI safety prompt audit logs and localized taxonomy.
10. **`010_monetization_webhooks.sql`** — Subscription tiers, invoices, and webhook events.
11. **`011_child_safety_and_privacy.sql`** *(Rollback: `011_..._rollback.sql`)* — Guardian consent, minor restrictions, privacy requests, and tombstones.
12. **`012_global_localization.sql`** *(Rollback: `012_..._rollback.sql`)* — 10-locale translation metadata and RTL support.
13. **`013_monetization_inbox_hardening.sql`** *(Rollback: `013_..._rollback.sql`)* — Durable payment webhook inbox and replay protection.
14. **`014_creator_verification_and_ledger.sql`** *(Rollback: `014_..._rollback.sql`)* — Creator verification, immutable ledger, and dual-admin adjustments.
15. **`015_webhook_worker_and_ledger_ops.sql`** *(Rollback: `015_..._rollback.sql`)* — Webhook lease claims (`FOR UPDATE SKIP LOCKED`) and ledger ops.
16. **`016_creator_payout_architecture.sql`** *(Rollback: `016_..._rollback.sql`)* — Provider-independent payout requests, advisory-lock reservations, and reversals.
17. **`017_p3_trust_safety_hardening.sql`** *(Rollback: `017_..._rollback.sql`)* — 16-cell messaging matrix, bidirectional blocking, and guardian consent RPCs.
18. **`018_founder_master_role.sql`** *(Rollback: `018_..._rollback.sql`)* — Permanent `FOUNDER` enum value and single-founder protection.
19. **`019_durable_background_queues.sql`** *(Rollback: `019_..._rollback.sql`)* — Durable `email_outbox_jobs` and `media_retry_jobs` with `SKIP LOCKED` claims.
20. **`020_certificates_and_audit.sql`** *(Rollback: `020_..._rollback.sql`)* — Persistent `course_certificates` (`ACTIVE`/`REVOKED`) and `certificate_verification_logs` (no PII).

## Verification & Execution Protocol
- Run `node scripts/db/verify-migrations.mjs` to validate `001`–`020` ordering, `011`–`020` rollbacks, and pinned `SECURITY DEFINER` `search_path`.
- Run real PostgreSQL 16 CI (`.github/workflows/db-schema-drift.yml`) before applying to hosted Supabase.
- Apply to hosted Supabase only after formal owner approval and pre-migration PITR backup.
