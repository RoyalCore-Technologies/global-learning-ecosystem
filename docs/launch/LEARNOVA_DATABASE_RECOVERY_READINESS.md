# LEARNOVA — DATABASE RECOVERY READINESS
## Phase K.0 Migration Reconciliation, Rollback Coverage & PITR Verification Plan

**Document ID:** `LEARNOVA-DB-RECOVERY-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  

---

## 1. Migration Ordering & Rollback Coverage (`packages/db/migrations/`)

| Range | Migrations | Rollback SQL Coverage | Local PGlite Status |
|---|---|---|---|
| `001`–`010` | Role security, master schema, storage buckets, social, learning, creator, AI, adaptive, AI safety, monetization webhooks | **None (Relies on Supabase PITR / Snapshot Restore)** | **97 / 97** `@platform/db` tests pass |
| `011` | `011_child_safety_and_privacy.sql` | `011_child_safety_and_privacy_rollback.sql` | Verified in `child-safety.spec.ts` (aborts safely if `MESSAGE` reports exist) |
| `012` | `012_global_localization.sql` | `012_global_localization_rollback.sql` | Verified in `localization.spec.ts` |
| `013` | `013_monetization_inbox_hardening.sql` | `013_monetization_inbox_hardening_rollback.sql` | Verified in `monetization-inbox.spec.ts` |

## 2. Gate C Migration & PITR Restoration Drill Checklist (No Remote Ops Executed)
1. **Pre-Migration Snapshot:** Capture manual backup in Supabase before `supabase db push`.
2. **Post-Migration Integrity Checks:** Verify `pg_policies` contains `profiles_select_privacy_aware` (and NOT `profiles_select_public`), verify `39` RLS-enabled tables, and verify `profile_safety_settings` grants deny direct `INSERT`/`UPDATE`/`DELETE` by `authenticated`.
3. **PITR Drill Acceptance Criteria:** Restore staging snapshot to an isolated temporary instance, verify row counts, RLS policies, and `can_send_direct_message()` behavior match pre-restore state, then destroy temporary instance.
