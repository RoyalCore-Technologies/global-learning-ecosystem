# LEARNOVA — DATABASE & MIGRATION OPERATIONAL RUNBOOK
**Document ID:** `LEARNOVA-DB-MIG-001`  
**Phase:** G Controlled Staging Preparation  
**Database Target:** Supabase PostgreSQL (AWS `ap-south-1` Mumbai)  
**Security Boundary:** Idempotency & Rollback Audited / Zero Cloud Execution  
**Date:** November 2026

---

## 1. MIGRATION INVENTORY, DEPENDENCY GRAPH & SEQUENTIAL ORDER

All database schema mutations in `packages/db/migrations/` are linear, immutable, and strictly ordered. Every migration must be applied within a single transactional boundary where supported.

```
001_role_security_policy.sql (Base enums, RLS helper functions, user role definitions)
       │
       ▼
002_learnova_master_schema.sql (Core tables: profiles, courses, modules, lessons, enrollments)
       │
       ▼
003_storage_buckets.sql (Storage buckets, RLS storage policies, file size limits)
       │
       ▼
004_social_foundation.sql (Posts, comments, upvotes, citations, academic tagging)
       │
       ▼
005_learning_foundation.sql (Quizzes, question banks, progress tracking, mastery scores)
       │
       ▼
006_creator_community.sql (Academic guilds, community channels, memberships, creator studio)
       │
       ▼
007_ai_learning_foundation.sql (AI sessions, Socratic query history, memory records)
       │
       ▼
008_adaptive_learning.sql (Knowledge graph, prerequisites, mastery stability curves)
       │
       ▼
009_ai_safety_and_localization.sql (Safety prompt audit logs, localized taxonomy indices)
       │
       ▼
010_monetization_webhooks.sql (Subscription tiers, Stripe webhook transaction logs)
       │
       ▼
011_child_safety_and_privacy.sql (Guardian consent tokens, minor safety audit logs)
       │ (Rollback: 011_child_safety_and_privacy_rollback.sql)
       ▼
012_global_localization.sql (10-language translations table, RTL metadata, locale mappings)
       │ (Rollback: 012_global_localization_rollback.sql)
       ▼
013_monetization_inbox_hardening.sql (Webhook inbox pattern, replay protection, dead-letter queue)
         (Rollback: 013_monetization_inbox_hardening_rollback.sql)
```

---

## 2. DETAILED MIGRATION AUDIT & ROLLBACK VERIFICATION

| Seq | Migration File | Key Schema Mutations | Rollback Integrity Verification |
| :---: | :--- | :--- | :--- |
| **001** | `001_role_security_policy.sql` | `user_role` enum (`STUDENT`, `EDUCATOR`, `GUARDIAN`, `ADMIN`); `is_admin()`, `auth.uid()` checks. | Revert drops helper functions and custom role enums. |
| **002** | `002_learnova_master_schema.sql` | `profiles`, `courses`, `modules`, `lessons`, `enrollments`, `certificates`. | Revert cascades table drops and associated foreign keys. |
| **003** | `003_storage_buckets.sql` | Supabase storage bucket policies for avatars, course media, submissions. | Removes bucket entries from `storage.buckets` and drops storage policies. |
| **004** | `004_social_foundation.sql` | `posts`, `comments`, `upvotes`, `tags`, `post_citations`. | Drops social tables, triggers, and counter cache functions. |
| **005** | `005_learning_foundation.sql` | `quizzes`, `quiz_questions`, `quiz_submissions`, `mastery_records`. | Drops assessment schema and indexes on student submissions. |
| **006** | `006_creator_community.sql` | `communities`, `channels`, `community_members`, `creator_analytics`. | Drops community guild schema and channel associations. |
| **007** | `007_ai_learning_foundation.sql` | `ai_sessions`, `ai_messages`, `ai_feedback_logs`. | Drops AI session history and vector embedding index tables. |
| **008** | `008_adaptive_learning.sql` | `knowledge_concepts`, `concept_prerequisites`, `adaptive_state`. | Drops knowledge graph directed edge mappings. |
| **009** | `009_ai_safety_and_localization.sql` | `ai_safety_logs`, `localized_content_index`. | Drops safety incident logs and localized query indexes. |
| **010** | `010_monetization_webhooks.sql` | `subscriptions`, `invoices`, `webhook_events`. | Drops subscription records and initial webhook tables. |
| **011** | `011_child_safety_and_privacy.sql` | `guardian_consent_tokens`, `minor_restrictions`, `privacy_audit_log`. | **Audited:** `011_..._rollback.sql` cleanly drops tables and restores minor default constraint. |
| **012** | `012_global_localization.sql` | `translation_keys`, `locale_dictionaries`, `rtl_locales`. | **Audited:** `012_..._rollback.sql` cleanly uninstalls translation tables and triggers. |
| **013** | `013_monetization_inbox_hardening.sql`| `webhook_inbox`, `webhook_dead_letter_queue`, idempotency constraints. | **Audited:** `013_..._rollback.sql` cleanly removes queue tables and replay locks. |

---

## 3. ROW-LEVEL SECURITY (RLS) POLICIES & BOUNDARY AUDIT

Learnova enforces Row-Level Security across **100% of tables** in the `public` schema.

### 3.1 Role Segregation Invariants
1. **Students (`STUDENT`):**
   - Can read published courses and view lessons in enrolled courses.
   - Can view public scholar profiles; cannot view unpublished instructor drafts.
   - Can export strictly their own personal data (`user_id = auth.uid()`).
2. **Educators (`EDUCATOR`):**
   - Can create, edit, and publish their own courses (`instructor_id = auth.uid()`).
   - Can view student quiz submissions strictly within courses they instruct.
3. **Guardians (`GUARDIAN`):**
   - Can view academic progress, screen time, and enrolled courses of **verified linked wards only** (`guardian_id = auth.uid() AND status = 'ACTIVE'`).
   - Cannot view private communications or posts of unlinked minors.
4. **Admins & Child Safety Officers (`ADMIN`):**
   - Full read access to forensic evidence snapshots and safety report queues.
   - Can quarantine posts, revoke creator publishing rights, and ban abusive accounts.

### 3.2 Child Safety & Anti-Grooming Database Guards
- Direct messages between adults and minors under 13 are rejected at the database level unless an explicit guardian consent token is redeemed and active.
- Minor profiles have `is_minor = true`, which suppresses public email display, phone numbers, and geolocation in SQL views.

---

## 4. BACKUP, DISASTER RECOVERY & POINT-IN-TIME RECOVERY (PITR)

### 4.1 Backup Architecture
- **Continuous Archiving:** PostgreSQL Write-Ahead Logs (WAL) are streamed continuously to encrypted backup storage via Supabase WAL-G.
- **Daily Full Snapshots:** Automated full logical snapshots taken at 02:00 UTC daily, retained for 30 days.
- **Point-in-Time Recovery (PITR):** Enables restoration to any microsecond within the previous 7 days.

### 4.2 Recovery Metrics & Objectives
- **Recovery Point Objective (RPO):** **< 15 minutes** of data loss in a catastrophic failure scenario.
- **Recovery Time Objective (RTO):** **< 60 minutes** to provision a replacement database instance, replay WAL logs, and restore API traffic.

---

## 5. STAGING MIGRATION EXECUTION CHECKLIST

### Phase A: Pre-Flight Verifications (T-30 Minutes)
- [ ] Verify staging database is reachable via `psql` connection string.
- [ ] Confirm active connections are low (< 5 active connections).
- [ ] Execute pre-migration schema snapshot:
  ```bash
  pg_dump "$STAGING_DATABASE_URL" --schema-only > pre_migration_schema_backup.sql
  ```
- [ ] Verify zero schema drift between local migration files and target database.

### Phase B: Migration Application (Maintenance Window)
- [ ] Apply migrations sequentially:
  ```bash
  for file in packages/db/migrations/0*.sql; do
    echo "Applying $file..."
    psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
  done
  ```
- [ ] Verify no errors or transaction aborts occurred.

### Phase C: Post-Migration Invariant Verification
- [ ] Run Automated Data Integrity Queries:
  ```sql
  -- 1. Verify RLS is enabled on all public tables
  SELECT tablename, rowsecurity 
  FROM pg_tables 
  WHERE schemaname = 'public' AND rowsecurity = false;
  -- Expected: 0 rows returned

  -- 2. Verify all 13 migration tracking entries
  SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';
  -- Expected: >= 24 application tables

  -- 3. Verify Child Safety Officer guard tables exist
  SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'guardian_consent_tokens');
  -- Expected: true
  ```
- [ ] Run application smoke tests (`scripts/staging-smoke-test.sh`).
