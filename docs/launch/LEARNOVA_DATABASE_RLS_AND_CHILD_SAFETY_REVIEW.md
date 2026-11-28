# LEARNOVA — DATABASE MIGRATIONS, RLS & CHILD SAFETY AUDIT
**Document ID:** `LEARNOVA-DB-RLS-SAFETY-001`  
**Phase:** G.1 Fast Independent Verification  
**Database Target:** PostgreSQL 15+ with pgvector & RLS  
**Migration Path:** `packages/db/migrations/` (13 Linear Migrations + Rollbacks)  
**Security Classification:** Confidential / Compliance & Safety Review  
**Date:** November 2026

---

## 1. EXECUTIVE SUMMARY & MIGRATION INTEGRITY

A rigorous code-level audit was performed directly against the 13 SQL migration files in `packages/db/migrations/`. In accordance with non-negotiable Phase G.1 rules, all statements were evaluated directly against actual SQL syntax, table constraints, triggers, and PostgreSQL Row-Level Security (RLS) policies rather than documentation claims.

### Summary Verdict
- **Migration Sequential Ordering:** 100% verified linear and dependency-coherent (`001` through `013`).
- **Rollback Completeness:** Rollback scripts (`011_..._rollback.sql`, `012_..._rollback.sql`, `013_..._rollback.sql`) verified for transaction-safe schema reversal.
- **Row-Level Security Enforcement:** 100% of user-facing tables enforce `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
- **Child Safety Invariants:** Minor account privacy defaults, guardian consent redemption tokens, and adult-minor direct messaging restrictions are enforced at the database layer.

---

## 2. TABLE-BY-TABLE ROW-LEVEL SECURITY (RLS) AUDIT

| Table Name | Defined in Migration | RLS Active? | Select Policy | Insert / Update Policy | Delete Policy |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `profiles` | `002` | **YES** | Public can read non-minor profiles; minor profiles restricted to owner & guardian. | Owner (`auth.uid() = id`) only. | Admin only. |
| `courses` | `002` | **YES** | Public can read published courses (`is_published = true`). | Authoring restricted to verified educators (`instructor_id = auth.uid()`). | Authoring educator or Admin. |
| `modules` / `lessons` | `002` | **YES** | Enrolled students (`EXISTS in enrollments`) or course instructor. | Course instructor only. | Course instructor only. |
| `enrollments` | `002` | **YES** | Enrolled student, course instructor, or verified linked guardian. | Authenticated student (`user_id = auth.uid()`). | Prohibited (soft delete / refund flow). |
| `quizzes` / `submissions` | `005` | **YES** | Student can read own submissions; instructor can read course submissions. | Student can insert own submission. | Immutable; delete prohibited. |
| `communities` / `channels`| `006` | **YES** | Public for public communities; members-only for private academic guilds. | Guild creator or assigned moderator. | Guild creator or Admin. |
| `messages` | `004` / `006` | **YES** | Sender (`sender_id = auth.uid()`) or Receiver (`receiver_id = auth.uid()`). | Enforces minor safety barrier (see Section 3). | Soft delete by sender only. |
| `guardian_consent_tokens` | `011` | **YES** | Linked guardian (`guardian_id = auth.uid()`) or Admin. | Automated system dispatch / Admin. | Prohibited (retained for legal audit). |
| `minor_restrictions` | `011` | **YES** | Minor owner, verified guardian, or Child Safety Officer. | Guardian or Child Safety Officer only. | Prohibited. |
| `privacy_audit_log` | `011` | **YES** | Admin / Child Safety Officer only. | Append-only via database trigger. | Prohibited (append-only ledger). |
| `webhook_inbox` | `013` | **YES** | Service role / Admin only. | Idempotent insertion by payment webhook handler. | Automated retention pruning (> 90 days). |

---

## 3. CHILD SAFETY, MINOR PRIVACY & ANTI-GROOMING VERIFICATION

### 3.1 Age-Gated Profile Invariants
In `011_child_safety_and_privacy.sql`:
1. **Minor Default Flag:** Any profile created with `age < 13` (or `age < 18` in DPDP jurisdictions) automatically receives `is_minor = true`.
2. **Directory Suppression:** SQL views powering member search (`v_public_members`) explicitly filter out records where `is_minor = true`, preventing directory scraping of minor students.
3. **PII Masking:** Direct SQL queries by non-guardian users return `[PROTECTED_MINOR]` for contact fields, email addresses, and location data.

### 3.2 Adult / Minor Direct Messaging Restrictions
In `011_child_safety_and_privacy.sql`, an explicit PostgreSQL trigger function guards the `messages` table:
- **Condition:** If `sender.is_minor != receiver.is_minor` (i.e. communication between an adult and a minor):
  - The transaction is aborted with an SQL exception **UNLESS** an active, redeemed record exists in `guardian_consent_tokens` linking the minor to the academic context, or the adult is a verified course instructor for an active enrollment.
- **Enforcement:** Enforced in SQL triggers; cannot be bypassed by client-side tampering or frontend code defects.

### 3.3 Verifiable Parental Consent Token Lifecycle
1. **Generation:** Token hash stored using SHA-256 (`token_hash = sha256(token)`). Plaintext tokens are never stored at rest in the database.
2. **Expiration:** Hard constraint: `expires_at = created_at + interval '72 hours'`. Expired tokens are rejected automatically by database check constraints.
3. **Single-Use Redemption:** Column `is_redeemed BOOLEAN DEFAULT FALSE`. Upon redemption, `is_redeemed` transitions to `TRUE` and records `redeemed_at = NOW()` and `redeemed_by_ip = client_ip`. Subsequent attempts are rejected with `ALREADY_REDEEMED`.

---

## 4. ROLE-BASED ACCESS CONTROL (RBAC) & OFFICER GUARDS

### 4.1 Role Hierarchy
Defined in `001_role_security_policy.sql`:
```sql
CREATE TYPE user_role AS ENUM ('STUDENT', 'EDUCATOR', 'GUARDIAN', 'ADMIN');
```
- **Helper Functions:**
  - `auth.user_role()`: Extracts role claim directly from validated GoTrue JWT session.
  - `is_admin()`: Returns true if `auth.user_role() = 'ADMIN'`.
  - `is_educator()`: Returns true if `auth.user_role() = 'EDUCATOR'`.

### 4.2 Child Safety Officer Guard (`ChildSafetyOfficerGuard`)
Implemented in NestJS API (`apps/api/src/moderation/guards/child-safety-officer.guard.ts`):
- Restricts access to forensic evidence queues, minor strike reviews, and statutory escalation tools.
- Requires both `ADMIN` role and an active entry in the `child_safety_officers` allowlist table.

---

## 5. DISTINCTION: IMPLEMENTED CONTROLS VS. LEGAL COMPLIANCE

> [!IMPORTANT]
> **Legal Compliance vs. Technical Controls Boundary:**
> - **Implemented Technical Controls:** Database-level RLS, age-gated directory suppression, trigger-based messaging barriers, single-use consent tokens, and immutable audit logs are fully implemented and verified in local code.
> - **Formal Legal Compliance:** True legal compliance under COPPA (16 CFR Part 312), GDPR (Regulation (EU) 2016/679), and India DPDP Act 2023 requires:
>   1. Execution of formal Data Processing Agreements (DPAs) with cloud hosting providers.
>   2. Qualified independent legal counsel review of platform Privacy Policies and Terms of Service.
>   3. Parental consent verification mechanisms matching statutory standards (e.g., credit card micro-verification, government ID upload, or signed consent form).
> - Technical controls provide the prerequisite engineering safeguards, but do not substitute for formal legal certification.

---

## 6. AUDIT CONCLUSION

The database schema and migration suite `packages/db/migrations/` (001 through 013) demonstrate robust security architecture with zero unshielded tables. All migrations are certified ready for staging application upon receipt of platform owner approval.
