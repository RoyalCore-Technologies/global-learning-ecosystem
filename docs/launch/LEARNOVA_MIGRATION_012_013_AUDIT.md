# LEARNOVA — MIGRATION 001–013 & 012/013 AUDIT (PHASE L.0)

**Date:** 2026-11-28  
**Directory:** `packages/db/migrations/`

---

## 1. Full Migration Inventory & Execution Order

| Order | Filename | Rollback Script | PGlite Coverage |
| :---: | :--- | :--- | :--- |
| 001 | `001_role_security_policy.sql` | N/A | `pglite.spec.ts`, `child-safety.spec.ts`, `messaging-rls.spec.ts` |
| 002 | `002_learnova_master_schema.sql` | N/A | All PGlite suites |
| 003 | `003_storage_buckets.sql` | N/A | All PGlite suites |
| 004 | `004_social_foundation.sql` | N/A | `social-foundation.spec.ts` + downstream |
| 005 | `005_learning_foundation.sql` | N/A | `learning-foundation.spec.ts` + downstream |
| 006 | `006_creator_community.sql` | N/A | `creator-community.spec.ts` + downstream |
| 007 | `007_ai_learning_foundation.sql` | N/A | `ai-foundation.spec.ts` + downstream |
| 008 | `008_adaptive_learning.sql` | N/A | `localization.spec.ts`, `monetization-inbox.spec.ts`, `child-safety.spec.ts` |
| 009 | `009_ai_safety_and_localization.sql` | N/A | `localization.spec.ts`, `monetization-inbox.spec.ts` |
| 010 | `010_monetization_webhooks.sql` | N/A | `monetization.spec.ts`, `monetization-inbox.spec.ts` |
| 011 | `011_child_safety_and_privacy.sql` | `011_child_safety_and_privacy_rollback.sql` | `child-safety.spec.ts`, `messaging-rls.spec.ts` |
| 012 | `012_global_localization.sql` | `012_global_localization_rollback.sql` | `localization.spec.ts` (9/9 passed) |
| 013 | `013_monetization_inbox_hardening.sql` | `013_monetization_inbox_hardening_rollback.sql` | `monetization-inbox.spec.ts` (14/14 passed) |

---

## 2. Detailed Audit of Migrations 012 & 013

### `012_global_localization.sql`
- **Schema & Constraints:** Adds `profiles.preferred_language` (`DEFAULT 'en'`, BCP-47 regex `CHECK`), `courses.language` (`DEFAULT 'en'`, BCP-47 regex `CHECK`), and `notifications.template_key` / `template_params`.
- **Indexes:** `idx_profiles_preferred_language`, `idx_courses_language`, partial `idx_courses_discovery_lang`, partial `idx_notifications_template_key`.
- **Trigger (`handle_new_user`):** `SECURITY DEFINER SET search_path = public, pg_temp`, `REVOKE EXECUTE ... FROM PUBLIC`, `GRANT ... TO postgres` (+ `supabase_admin` if present). Safely sanitizes role (`STUDENT`/`BEGINNER`) and BCP-47 language.
- **Rollback (`012_global_localization_rollback.sql`):** Drops indexes, constraints, and columns, and restores `handle_new_user()` to `002`. **Rollback Risk:** Dropping `preferred_language`, `language`, `template_key`, and `template_params` permanently deletes stored localization preferences/metadata.

### `013_monetization_inbox_hardening.sql`
- **Schema & Indexes:** Expands `payment_webhook_events_status_check` (`RECEIVED`, `RETRY_PENDING`, `DEAD_LETTER`, etc.), adds `retry_count`, `next_retry_at`, `last_attempted_at`, and partial index `idx_payment_webhooks_inbox_poll`.
- **RPC (`process_monetization_webhook`):** `SECURITY DEFINER SET search_path = public, pg_temp`, uses `FOR UPDATE` row locking and `SUCCESS` idempotency guard.
- **Security Defect Found & Fixed:** Line 262 previously granted `EXECUTE` to `authenticated, service_role`. Updated to `REVOKE ALL ON FUNCTION public.process_monetization_webhook FROM public, authenticated, anon; GRANT EXECUTE ON FUNCTION public.process_monetization_webhook TO service_role;` and verified in `monetization-inbox.spec.ts`.
- **Rollback (`013_monetization_inbox_hardening_rollback.sql`):** Drops RPC, polling index, and retry columns; remaps non-legacy statuses to `FAILED` before restoring constraint. **Rollback Risk:** Retry telemetry (`retry_count`, `next_retry_at`) is lost on rollback.
