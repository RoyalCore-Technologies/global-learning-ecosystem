import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Creator Payout Architecture, Concurrency Locks & Simulation Isolation (Migration 016)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const readSql = (name: string) => fs.readFileSync(path.join(migrationsDir, name), 'utf8');

  const creatorId = '00000000-0000-0000-0000-000000000301';
  const otherCreatorId = '00000000-0000-0000-0000-000000000302';
  const minorCreatorId = '00000000-0000-0000-0000-000000000303';
  const adminId = '00000000-0000-0000-0000-000000000391';
  const demotedAdminId = '00000000-0000-0000-0000-000000000392';

  const setRoleContext = async (
    userId: string | null,
    role: 'authenticated' | 'anon' | 'service_role' = 'authenticated'
  ) => {
    await db.exec(`RESET ROLE;`);
    if (userId) {
      await db.exec(`
        SET ROLE ${role};
        SET request.jwt.claims = '{"sub": "${userId}", "role": "${role}"}';
        SET request.jwt.claim.sub = '${userId}';
      `);
    } else {
      await db.exec(`
        SET ROLE ${role};
        SET request.jwt.claims = '{"role": "${role}"}';
        SET request.jwt.claim.sub = '';
      `);
    }
  };

  const resetToSuperuser = async () => {
    await db.exec(`
      RESET ROLE;
      RESET request.jwt.claims;
      RESET request.jwt.claim.sub;
    `);
  };

  beforeAll(async () => {
    db = new PGlite();

    await db.exec(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN CREATE ROLE supabase_admin; END IF;
      END $$;

      GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;

      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;

      CREATE TABLE IF NOT EXISTS auth.users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
        email text,
        email_confirmed_at timestamptz DEFAULT now(),
        created_at timestamptz DEFAULT now()
      );

      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$ LANGUAGE sql STABLE;

      CREATE TABLE IF NOT EXISTS storage.buckets (
        id text PRIMARY KEY,
        name text NOT NULL,
        public boolean DEFAULT false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );

      CREATE TABLE IF NOT EXISTS storage.objects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id text REFERENCES storage.buckets(id),
        name text,
        owner uuid,
        created_at timestamptz DEFAULT now(),
        updated_at timestamptz DEFAULT now()
      );

      CREATE OR REPLACE FUNCTION storage.foldername(name text)
      RETURNS text[] AS $$
        SELECT string_to_array(name, '/');
      $$ LANGUAGE sql IMMUTABLE;
    `);

    const orderedMigrations = [
      '001_role_security_policy.sql',
      '002_learnova_master_schema.sql',
      '003_storage_buckets.sql',
      '004_social_foundation.sql',
      '005_learning_foundation.sql',
      '006_creator_community.sql',
      '007_ai_learning_foundation.sql',
      '008_adaptive_learning.sql',
      '009_ai_safety_and_localization.sql',
      '010_monetization_webhooks.sql',
      '011_child_safety_and_privacy.sql',
      '012_global_localization.sql',
      '013_monetization_inbox_hardening.sql',
      '014_creator_verification_and_ledger.sql',
      '015_webhook_worker_and_ledger_ops.sql',
      '016_creator_payout_architecture.sql',
    ];

    for (const file of orderedMigrations) {
      await db.exec(readSql(file));
    }

    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${creatorId}', 'creator301@learnova.test', now(), '{"username":"cr_301","display_name":"Creator 301"}'),
        ('${otherCreatorId}', 'creator302@learnova.test', now(), '{"username":"cr_302","display_name":"Creator 302"}'),
        ('${minorCreatorId}', 'teen303@learnova.test', now(), '{"username":"cr_303","display_name":"Teen 303"}'),
        ('${adminId}', 'admin391@learnova.test', now(), '{"username":"adm_391","display_name":"Admin 391"}'),
        ('${demotedAdminId}', 'demoted392@learnova.test', now(), '{"username":"adm_392","display_name":"Demoted 392"}');

      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'CREATOR', verification_status = 'VERIFIED' WHERE id IN ('${creatorId}', '${otherCreatorId}');
      UPDATE public.profiles SET age_bracket = 'TEEN', role = 'CREATOR', verification_status = 'NONE' WHERE id = '${minorCreatorId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', verification_status = 'VERIFIED' WHERE id = '${adminId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'STUDENT' WHERE id = '${demotedAdminId}';

      INSERT INTO public.profile_safety_settings (user_id, age_assurance_level, birth_year_month)
      VALUES
        ('${creatorId}', 'DECLARED', '1990-05'),
        ('${otherCreatorId}', 'DECLARED', '1991-06'),
        ('${minorCreatorId}', 'DECLARED', '2012-01'),
        ('${adminId}', 'DECLARED', '1988-01')
      ON CONFLICT (user_id) DO UPDATE SET age_assurance_level = EXCLUDED.age_assurance_level, birth_year_month = EXCLUDED.birth_year_month;

      -- Seed settled USD balance (8500 minor units) and pending USD balance (17000 minor units) + held EUR balance
      SELECT public.record_creator_ledger_entry(
        '${creatorId}', 'USD', 8500, 'EARNING_CREDIT', 'seed-usd-settled',
        10000, 1500, NULL, NULL, NULL, now() - interval '2 days', '{}'::jsonb
      );
      SELECT public.record_creator_ledger_entry(
        '${creatorId}', 'USD', 17000, 'EARNING_CREDIT', 'seed-usd-pending',
        20000, 3000, NULL, NULL, NULL, now() + interval '7 days', '{}'::jsonb
      );
      SELECT public.record_creator_ledger_entry(
        '${creatorId}', 'EUR', 8500, 'EARNING_CREDIT', 'seed-eur-settled',
        10000, 1500, NULL, NULL, NULL, now() - interval '2 days', '{}'::jsonb
      );
      SELECT public.record_creator_ledger_entry(
        '${creatorId}', 'EUR', -8500, 'DISPUTE_HOLD', 'seed-eur-held',
        0, 0, NULL, NULL, NULL, now() - interval '1 day', '{}'::jsonb
      );
    `);
  });

  afterAll(async () => {
    await resetToSuperuser();
    await db.close();
  });

  it('prevents concurrent payout double-reservation, blocks pending/held/other-currency funds, and reverses cleanly on cancellation', async () => {
    await setRoleContext(null, 'service_role');

    // Pending (17000) and EUR held (0 available) cannot satisfy a 10000 USD or 5000 EUR request
    const tooLargeRes = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
      ) VALUES (
        '${creatorId}', 'USD', 10000, 'req-too-large', 'RECON-P24-1'
      ) RETURNING id;
    `);
    await expect(
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
        tooLargeRes.rows[0].id,
        creatorId,
      ])
    ).rejects.toThrow(/Insufficient available USD ledger balance/);

    const heldEurRes = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
      ) VALUES (
        '${creatorId}', 'EUR', 5000, 'req-eur-held', 'RECON-P24-EUR'
      ) RETURNING id;
    `);
    await expect(
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
        heldEurRes.rows[0].id,
        creatorId,
      ])
    ).rejects.toThrow(/Insufficient available EUR ledger balance/);

    // Seed two DRAFT requests for 6000 USD each when settled available balance is 8500 USD.
    // Concurrent execution MUST serialize via pg_advisory_xact_lock: exactly 1 succeeds and 1 fails!
    const draftA = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
      ) VALUES (
        '${creatorId}', 'USD', 6000, 'req-conc-a', 'RECON-CONC-A'
      ) RETURNING id;
    `);
    const draftB = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
      ) VALUES (
        '${creatorId}', 'USD', 6000, 'req-conc-b', 'RECON-CONC-B'
      ) RETURNING id;
    `);

    const outcomes = await Promise.allSettled([
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid) AS res;`, [
        draftA.rows[0].id,
        creatorId,
      ]),
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid) AS res;`, [
        draftB.rows[0].id,
        creatorId,
      ]),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const winnerId =
      outcomes[0].status === 'fulfilled' ? draftA.rows[0].id : draftB.rows[0].id;

    // Available USD balance dropped from 8500 to 2500
    const midBal = await db.query<{ available_balance_minor_units: string }>(
      `SELECT available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorId}') WHERE currency = 'USD';`
    );
    expect(midBal.rows[0].available_balance_minor_units).toBe('2500');

    // Re-running reservation for the same request is idempotent
    const dupRes = await db.query<{ res: { duplicate: boolean } }>(
      `SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid) AS res;`,
      [winnerId, creatorId]
    );
    expect(dupRes.rows[0].res.duplicate).toBe(true);

    // Cancelling the reserved payout atomically posts PAYOUT_REVERSAL (+6000), restoring 8500 USD
    await db.query(
      `SELECT public.transition_creator_payout_request($1::uuid, 'CANCELLED', $2::uuid, 'CREATOR', 'Creator cancelled before approval');`,
      [winnerId, creatorId]
    );

    const restoredBal = await db.query<{ available_balance_minor_units: string }>(
      `SELECT available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorId}') WHERE currency = 'USD';`
    );
    expect(restoredBal.rows[0].available_balance_minor_units).toBe('8500');
  });

  it('enforces state machine rules, blocks minor/self/demoted approvals, locks real transfers, and isolates simulations', async () => {
    await setRoleContext(null, 'service_role');

    // Simulation isolation constraints block mixing real provider codes or real ledger entries
    await expect(
      db.exec(`
        INSERT INTO public.creator_payout_requests (
          creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference,
          provider_code, execution_mode, is_simulation
        ) VALUES (
          '${creatorId}', 'USD', 1000, 'bad-sim-mix', 'RECON-BAD-1',
          'STRIPE_CONNECT_STUB', 'PRODUCTION', true
        );
      `)
    ).rejects.toThrow();

    await expect(
      db.exec(`
        INSERT INTO public.creator_payout_requests (
          creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference,
          provider_code, execution_mode, is_simulation
        ) VALUES (
          '${creatorId}', 'USD', 1000, 'bad-sim-code', 'RECON-BAD-2',
          'SIMULATED_TEST_PAYOUT', 'PRODUCTION', false
        );
      `)
    ).rejects.toThrow();

    // Valid production draft + reserve (5000 USD)
    const prodDraft = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference,
        provider_code, execution_mode, is_simulation
      ) VALUES (
        '${creatorId}', 'USD', 5000, 'req-prod-flow', 'RECON-PROD-1',
        'UNCONFIGURED', 'PRODUCTION', false
      ) RETURNING id;
    `);
    const prodId = prodDraft.rows[0].id;

    await db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
      prodId,
      creatorId,
    ]);

    // Creator cannot approve or mark COMPLETED
    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'APPROVED', $2::uuid, 'ADMIN', 'Self approve');`,
        [prodId, creatorId]
      )
    ).rejects.toThrow(/Security Violation/);

    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'COMPLETED', $2::uuid, 'CREATOR', 'Skip');`,
        [prodId, creatorId]
      )
    ).rejects.toThrow(/Security Violation/);

    // Demoted admin cannot approve
    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'APPROVED', $2::uuid, 'ADMIN', 'Demoted admin');`,
        [prodId, demotedAdminId]
      )
    ).rejects.toThrow(/Security Violation/);

    // Active DB admin approves -> APPROVED
    await db.query(
      `SELECT public.transition_creator_payout_request($1::uuid, 'APPROVED', $2::uuid, 'ADMIN', 'Admin verified ledger');`,
      [prodId, adminId]
    );

    // Production request CANNOT enter PROVIDER_PENDING when PSP onboarding is inactive!
    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'PROVIDER_PENDING', $2::uuid, 'SYSTEM', 'Attempt dispatch');`,
        [prodId, adminId]
      )
    ).rejects.toThrow(/Security Violation: Real payout transfers are locked/);

    // Fail closes cleanly and restores 5000 reserved balance
    await db.query(
      `SELECT public.transition_creator_payout_request($1::uuid, 'FAILED', $2::uuid, 'SYSTEM', 'Provider not onboarded', NULL, 'PAYOUT_PROVIDER_NOT_ONBOARDED');`,
      [prodId, adminId]
    );

    const balAfterFail = await db.query<{ available_balance_minor_units: string }>(
      `SELECT available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorId}') WHERE currency = 'USD';`
    );
    expect(balAfterFail.rows[0].available_balance_minor_units).toBe('8500');

    // Terminal state rejects subsequent transitions
    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'APPROVED', $2::uuid, 'ADMIN', 'Reopen terminal');`,
        [prodId, adminId]
      )
    ).rejects.toThrow(/State Violation/);

    // Minor account cannot reserve payout
    const minorDraft = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
      ) VALUES (
        '${minorCreatorId}', 'USD', 1000, 'req-minor-blocked', 'RECON-MINOR-1'
      ) RETURNING id;
    `);
    await expect(
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
        minorDraft.rows[0].id,
        minorCreatorId,
      ])
    ).rejects.toThrow(/Security Violation/);

    // RLS prevents otherCreatorId from viewing creatorId requests or audit history
    await setRoleContext(otherCreatorId, 'authenticated');
    const leakedReqs = await db.query(
      `SELECT id FROM public.creator_payout_requests WHERE creator_id = '${creatorId}';`
    );
    const leakedAudit = await db.query(
      `SELECT id FROM public.creator_payout_audit_events WHERE creator_id = '${creatorId}';`
    );
    expect(leakedReqs.rows).toHaveLength(0);
    expect(leakedAudit.rows).toHaveLength(0);

    // Owner creatorId cannot directly mutate creator_payout_requests or creator_payout_audit_events
    await setRoleContext(creatorId, 'authenticated');
    await expect(
      db.exec(`
        UPDATE public.creator_payout_requests SET status = 'COMPLETED' WHERE id = '${prodId}';
      `)
    ).rejects.toThrow();

    await expect(
      db.exec(`
        INSERT INTO public.creator_payout_requests (
          creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
        ) VALUES (
          '${creatorId}', 'USD', 1000, 'direct-insert-bypass', 'RECON-BYPASS'
        );
      `)
    ).rejects.toThrow();

    // Negative balance blocks new payout reservations
    await setRoleContext(null, 'service_role');
    await db.query(`
      SELECT public.record_creator_ledger_entry(
        '${creatorId}', 'USD', -20000, 'DISPUTE_LOSS', 'neg-loss-1',
        0, 0, NULL, NULL, NULL, now() - interval '1 hour', '{}'::jsonb
      );
    `);
    const negDraft = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference
      ) VALUES (
        '${creatorId}', 'USD', 1000, 'req-negative-bal', 'RECON-NEG-1'
      ) RETURNING id;
    `);
    await expect(
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
        negDraft.rows[0].id,
        creatorId,
      ])
    ).rejects.toThrow(/Insufficient available USD ledger balance/);

    // Audit events are strictly append-only (UPDATE & DELETE blocked even for superuser)
    await resetToSuperuser();
    await expect(
      db.exec(`DELETE FROM public.creator_payout_audit_events WHERE payout_request_id = '${prodId}';`)
    ).rejects.toThrow(/append-only/);
  });

  it('enforces DOB contradiction failsafe, provider_code immutability, actor isolation & single reversal idempotency (P2.5)', async () => {
    await setRoleContext(null, 'service_role');

    // Seed contradictory adult profile with minor birth_year_month on otherCreatorId
    await db.query(`
      SELECT public.record_creator_ledger_entry(
        '${otherCreatorId}', 'USD', 5000, 'EARNING_CREDIT', 'seed-other-usd',
        5882, 882, NULL, NULL, NULL, now() - interval '2 days', '{}'::jsonb
      );
    `);

    await resetToSuperuser();
    await db.exec(`
      UPDATE public.profile_safety_settings
      SET birth_year_month = '2012-01'
      WHERE user_id = '${otherCreatorId}';
    `);

    await setRoleContext(null, 'service_role');
    const dobConflictDraft = await db.query<{ id: string }>(`
      INSERT INTO public.creator_payout_requests (
        creator_id, currency, amount_minor_units, idempotency_key, reconciliation_reference,
        provider_code, execution_mode, is_simulation
      ) VALUES (
        '${otherCreatorId}', 'USD', 2000, 'req-dob-conflict', 'RECON-DOB-1',
        'STRIPE_CONNECT_STUB', 'PRODUCTION', false
      ) RETURNING id;
    `);

    await expect(
      db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
        dobConflictDraft.rows[0].id,
        otherCreatorId,
      ])
    ).rejects.toThrow(/Security Violation/);

    // Restore adult DOB for otherCreatorId -> reserve succeeds & provider_code cannot be mutated
    await resetToSuperuser();
    await db.exec(`
      UPDATE public.profile_safety_settings
      SET birth_year_month = '1991-06'
      WHERE user_id = '${otherCreatorId}';
    `);

    await setRoleContext(null, 'service_role');
    await expect(
      db.exec(`
        UPDATE public.creator_payout_requests
        SET provider_code = 'RAZORPAY_ROUTE_STUB'
        WHERE id = '${dobConflictDraft.rows[0].id}';
      `)
    ).rejects.toThrow(/Security Violation: Immutable payout request core fields/);

    await db.query(`SELECT public.reserve_creator_payout_request($1::uuid, $2::uuid);`, [
      dobConflictDraft.rows[0].id,
      otherCreatorId,
    ]);

    // Simulator actor cannot mutate production request; demoted admin cannot cancel as ADMIN
    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'COMPLETED', NULL, 'SIMULATOR', 'Bypass');`,
        [dobConflictDraft.rows[0].id]
      )
    ).rejects.toThrow(/Security Violation: Simulator actor cannot mutate production/);

    await expect(
      db.query(
        `SELECT public.transition_creator_payout_request($1::uuid, 'CANCELLED', $2::uuid, 'ADMIN', 'Demoted cancel');`,
        [dobConflictDraft.rows[0].id, demotedAdminId]
      )
    ).rejects.toThrow(/Security Violation: Administrator is missing, banned, or demoted/);

    // Duplicate cancellation transitions execute safely and create AT MOST ONE PAYOUT_REVERSAL
    const cancel1 = await db.query<{ res: { duplicate: boolean } }>(
      `SELECT public.transition_creator_payout_request($1::uuid, 'CANCELLED', $2::uuid, 'ADMIN', 'Admin cancel 1') AS res;`,
      [dobConflictDraft.rows[0].id, adminId]
    );
    const cancel2 = await db.query<{ res: { duplicate: boolean } }>(
      `SELECT public.transition_creator_payout_request($1::uuid, 'CANCELLED', $2::uuid, 'ADMIN', 'Admin cancel 2') AS res;`,
      [dobConflictDraft.rows[0].id, adminId]
    );
    expect(cancel1.rows[0].res.duplicate).toBe(false);
    expect(cancel2.rows[0].res.duplicate).toBe(true);

    await resetToSuperuser();
    const revRows = await db.query<{ id: string }>(
      `SELECT id FROM public.creator_ledger_entries WHERE idempotency_key = 'payout_reversal:${dobConflictDraft.rows[0].id}';`
    );
    expect(revRows.rows).toHaveLength(1);
  });
});
