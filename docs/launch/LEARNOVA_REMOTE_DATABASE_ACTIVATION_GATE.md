# LEARNOVA — REMOTE DATABASE ACTIVATION GATE (PHASE M.2)

**Date:** 2026-11-28  
**Status:** **AWAITING ADULT APPROVAL** — Do not execute remote migrations without adult account-holder authorization.

1. **Pre-Migration Checkpoint:** Confirm staging Supabase project is isolated from production and PITR + daily backups are enabled.
2. **Ordered Execution (`001`–`013`):**
   ```bash
   for f in packages/db/migrations/[0-9][0-9][0-9]_*.sql; do
     case "$f" in *_rollback.sql) continue;; esac
     psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
   done
   ```
3. **Post-Migration Acceptance Checks:**
   - Verify `process_monetization_webhook` is granted ONLY to `service_role`.
   - Verify `can_post_in_conversation` blocks unapproved minor DMs and `messages_insert_dynamic_safe` blocks `sender_id` spoofing.
4. **Rollback Feasibility:** `011`–`013` have `*_rollback.sql` scripts (data-destructive for added columns); `001`–`010` require PITR restore.
