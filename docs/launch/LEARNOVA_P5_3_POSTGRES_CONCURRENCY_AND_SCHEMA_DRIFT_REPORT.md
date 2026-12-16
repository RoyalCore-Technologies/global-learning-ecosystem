# Learnova — P5.3 Real PostgreSQL Multi-Session Concurrency & Migration Schema-Drift Report

**Milestone:** P5.3 — PostgreSQL Migration, Concurrency & CI Schema-Drift Gate  
**Date:** December 12, 2026  
**Branch / HEAD:** `main` @ `04fd7517fb6e7556fd02fa5ded039da18b51fb10`  
**Overall Verdict:** **BLOCKED (Local Real PostgreSQL Unavailable; CI Gate & Static/PGlite Checks PASS)**

---

## 1. Initial & Final Git State
- **Branch:** `main`
- **HEAD:** `04fd7517fb6e7556fd02fa5ded039da18b51fb10`
- **Preservation:** All pre-existing working-tree entries preserved (`214` baseline → `218` entries with the 5 new P5.3 files, where `scripts/db/` accounts for 1 collapsed untracked directory entry; zero commits, resets, cleanups, stashes, pushes, or hosted migrations).

---

## 2. PostgreSQL Environment Assessment — **BLOCKED (Offline Environment)**
- Local WSL environment check:
  - `psql`: **Not installed** (`NOT_FOUND`)
  - `postgres` / `pg_isready` / `pg_ctl` / `supabase`: **Not installed**
  - `docker`: **Installed & running** (`Docker version 29.9.3`), local cache contains only `platform-api:test`, `node:22-alpine`, `hello-world:latest`.
  - `docker pull postgres:16-alpine`: **Failed** (`failed to fetch anonymous token: Get "https://auth.docker.io/token...": EOF` — offline/air-gapped from Docker Hub).
- Per P5.3 rules (no unauthorized host package installs, no hosted/Supabase migrations), **live multi-session real PostgreSQL execution is recorded as BLOCKED locally** and wired into `.github/workflows/db-schema-drift.yml` for networked CI execution.

---

## 3. Migration 001–017 Results
- **Static Sequence & Structure (`scripts/db/verify-migrations.mjs`):** **PASS**
  - `17` forward migrations (`001`–`017`) in contiguous ascending order, zero duplicates, zero gaps.
  - `7` paired rollback scripts (`011`–`017`). (`001`–`010` lack rollback scripts and require PITR/snapshot recovery.)
  - Required extensions: `"uuid-ossp"` and `"pgcrypto"` only (`002_learnova_master_schema.sql`).
- **Single-Session PGlite 001–017 Execution (`packages/db/src/migration-drift.spec.ts`):** **PASS (PARTIAL vs. Real PostgreSQL)**
  - Cleanly executes all 17 forward migrations sequentially, confirming RLS enabled on core P2/P3 tables and presence of `claim_pending_webhook_events`, `approve_creator_ledger_adjustment`, `reserve_creator_payout_request`, `transition_creator_payout_request`, `redeem_guardian_consent_token`, `revoke_guardian_consent`, and `can_send_direct_message_internal`.
  - *Note:* Single-session PGlite WASM is NOT a substitute for real multi-session PostgreSQL `READ COMMITTED`.
- **Real PostgreSQL 16 Execution (`scripts/db/postgres-concurrency-gate.mjs`):** **BLOCKED locally** (ready for CI / networked Docker).

---

## 4. Independent-Session Concurrency Test Evidence — **BLOCKED Locally** / **Implemented for CI**
- Implemented `scripts/db/postgres-concurrency-gate.mjs`, which enforces an explicit ephemeral host guard (`127.0.0.1` / `localhost` / `postgres` + `ALLOW_EPHEMERAL_PG_TEST=true`) and spawns two independent `psql` OS processes under `BEGIN ISOLATION LEVEL READ COMMITTED` with bounded `statement_timeout = '10s'` and `lock_timeout = '5s'`:
  1. **Competing Payout Reservations:** Concurrent `reserve_creator_payout_request` calls for the same `(creator_id, currency)` (`pg_advisory_xact_lock`).
  2. **Concurrent Webhook Claims:** Concurrent `claim_pending_webhook_events` workers (`FOR UPDATE SKIP LOCKED`).
  3. **Concurrent Payout Cancellations:** Concurrent `transition_creator_payout_request(..., 'CANCELLED')` verifying at most 1 `PAYOUT_RELEASE` reversal entry.
  4. **RLS Direct-Write Block:** Verifies `SET ROLE authenticated` is denied direct `INSERT` into `creator_ledger_entries`.
- **Execution Status:** **BLOCKED locally** (no `psql`/PostgreSQL container locally); configured to run automatically in GitHub Actions `.github/workflows/db-schema-drift.yml`.

---

## 5. P2 / P3 / P4 Database Preservation
- **P2 (`013`–`016`):** `can_receive_payouts=false`, immutable `creator_ledger_entries`, dual-admin `approve_creator_ledger_adjustment`, `reserve_creator_payout_request` / `transition_creator_payout_request` preserved and verified in PGlite (`15/15` existing specs + `migration-drift.spec.ts`).
- **P3 (`011`, `017`):** Guardian consent, circular-link guard, 16-cell DM matrix, `is_mutually_blocked`, and moderation confidentiality preserved (`p3-trust-safety.spec.ts`, `child-safety.spec.ts`, `messaging-rls.spec.ts`).
- **P4 (`012`):** Localization schema & Unicode behavior preserved (`localization.spec.ts`).

---

## 6. Privilege & `SECURITY DEFINER` Findings — **PASS (Static Inspection)**
- Static audit across all `17` forward migrations verified **100% of `SECURITY DEFINER` functions** pin an explicit `SET search_path = ...` (`0` unpinned functions found).
- `postgres-concurrency-gate.mjs` additionally enforces this invariant directly against `pg_proc.proconfig` in live PostgreSQL.
- *Hosted Boundary Note:* Local/ephemeral PostgreSQL shims Supabase `auth.users`, `auth.uid()`, `storage.*`, and GoTrue JWT claims; hosted Supabase Auth/PostgREST integration remains subject to P5.4 live staging verification.

---

## 7. CI Schema-Drift Gate Implementation — **PASS**
- Added `.github/workflows/db-schema-drift.yml` targeting `ubuntu-latest` with a pinned `postgres:16-alpine` service container (`learnova_ci_ephemeral`), executing:
  1. `node scripts/db/verify-migrations.mjs`
  2. `node scripts/db/postgres-concurrency-gate.mjs` (`ALLOW_EPHEMERAL_PG_TEST=true`)
  3. `pnpm --dir packages/db test`
- **Local Developer Reproduction (when networked):**
  ```bash
  docker run -d --name learnova-p53-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=learnova_ci_ephemeral -p 5433:5432 postgres:16-alpine
  ALLOW_EPHEMERAL_PG_TEST=true PG_URL=postgresql://postgres:postgres@127.0.0.1:5433/learnova_ci_ephemeral node scripts/db/postgres-concurrency-gate.mjs
  ```

---

## 8. Exact Files Changed / Added (5 New Files)
- `scripts/db/verify-migrations.mjs`
- `scripts/db/postgres-concurrency-gate.mjs`
- `packages/db/src/migration-drift.spec.ts`
- `.github/workflows/db-schema-drift.yml`
- `docs/launch/LEARNOVA_P5_3_POSTGRES_CONCURRENCY_AND_SCHEMA_DRIFT_REPORT.md`

---

## 9. Remaining Risks & External Dependencies
- **BLOCKED:** Real multi-session PostgreSQL `READ COMMITTED` execution could not run in this air-gapped local environment and requires either a networked GitHub Actions runner or local `postgres:16-alpine` / `psql` availability.
- **External (P5.4):** Hosted Supabase GoTrue/Supavisor integration remains unverified until P5.4 staging provisioning.

---

## 10. Final Verdict
- **Static & PGlite Migration / CI Gate:** **PASS**
- **Real PostgreSQL Multi-Session Verification:** **BLOCKED** *(unavailable locally offline; automated in `.github/workflows/db-schema-drift.yml`)*
- **Overall P5.3 Status:** **BLOCKED** for full local real-PostgreSQL acceptance until `db-schema-drift.yml` or a local PostgreSQL 16 engine executes `postgres-concurrency-gate.mjs`.
