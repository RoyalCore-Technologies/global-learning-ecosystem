import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Durable Webhook Consumer & Dual-Control Ledger Adjustments (Migration 015)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const readSql = (name: string) => fs.readFileSync(path.join(migrationsDir, name), 'utf8');

  const creatorId = '00000000-0000-0000-0000-000000000201';
  const adminReqId = '00000000-0000-0000-0000-000000000291';
  const adminAppId = '00000000-0000-0000-0000-000000000292';
  const demotedAdminId = '00000000-0000-0000-0000-000000000293';
  const regularUserId = '00000000-0000-0000-0000-000000000202';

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
    ];

    for (const file of orderedMigrations) {
      await db.exec(readSql(file));
    }

    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${creatorId}', 'cr@learnova.test', now(), '{"username":"cr_201","display_name":"Creator 201"}'),
        ('${regularUserId}', 'user@learnova.test', now(), '{"username":"user_202","display_name":"User 202"}'),
        ('${adminReqId}', 'req@learnova.test', now(), '{"username":"admin_req","display_name":"Admin Requester"}'),
        ('${adminAppId}', 'app@learnova.test', now(), '{"username":"admin_app","display_name":"Admin Approver"}'),
        ('${demotedAdminId}', 'demoted@learnova.test', now(), '{"username":"admin_dem","display_name":"Demoted"}');

      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'CREATOR', verification_status = 'VERIFIED' WHERE id = '${creatorId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', verification_status = 'VERIFIED' WHERE id IN ('${adminReqId}', '${adminAppId}');
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'STUDENT' WHERE id IN ('${demotedAdminId}', '${regularUserId}');
    `);
  });

  afterAll(async () => {
    await resetToSuperuser();
    await db.close();
  });

  it('claims inbox events safely across concurrent workers, enforces per-ordering_key FIFO, and recovers crashed leases', async () => {
    await resetToSuperuser();

    // Seed: two ordered events on same ordering_key ('sub_fifo_1'), one independent event, and one crashed PROCESSING event
    await db.exec(`
      INSERT INTO public.payment_webhook_events (provider, provider_event_id, event_type, status, ordering_key, created_at)
      VALUES
        ('STRIPE', 'evt_fifo_1', 'invoice.payment_succeeded', 'RECEIVED', 'sub_fifo_1', now() - interval '30 seconds'),
        ('STRIPE', 'evt_fifo_2', 'charge.refunded', 'RECEIVED', 'sub_fifo_1', now() - interval '20 seconds'),
        ('STRIPE', 'evt_indep_1', 'payment_intent.succeeded', 'RECEIVED', 'pi_indep_1', now() - interval '10 seconds');

      INSERT INTO public.payment_webhook_events (provider, provider_event_id, event_type, status, locked_by, locked_at, created_at)
      VALUES
        ('STRIPE', 'evt_crashed_1', 'payment_intent.succeeded', 'PROCESSING', 'dead-worker-9', now() - interval '5 minutes', now() - interval '6 minutes');
    `);

    await setRoleContext(null, 'service_role');

    // Run two concurrent claim calls; FIFO blocks evt_fifo_2 while evt_fifo_1 is open, and crashed lease recovers!
    const [claimA, claimB] = await Promise.all([
      db.query<{ provider_event_id: string; recovered_stale_count: number }>(
        `SELECT provider_event_id, recovered_stale_count FROM public.claim_pending_webhook_events('worker-A', 10, 60, now());`
      ),
      db.query<{ provider_event_id: string; recovered_stale_count: number }>(
        `SELECT provider_event_id, recovered_stale_count FROM public.claim_pending_webhook_events('worker-B', 10, 60, now());`
      ),
    ]);

    const claimedIdsA = claimA.rows.map((r) => r.provider_event_id);
    const claimedIdsB = claimB.rows.map((r) => r.provider_event_id);
    const allClaimed = [...claimedIdsA, ...claimedIdsB];

    // No event claimed twice across workers
    expect(new Set(allClaimed).size).toBe(allClaimed.length);
    // Recovered stale crashed event + evt_fifo_1 + evt_indep_1 claimed, while evt_fifo_2 waited behind evt_fifo_1!
    expect(allClaimed).toContain('evt_crashed_1');
    expect(allClaimed).toContain('evt_fifo_1');
    expect(allClaimed).toContain('evt_indep_1');
    expect(allClaimed).not.toContain('evt_fifo_2');

    // Once evt_fifo_1 completes (SUCCESS), evt_fifo_2 becomes claimable
    await resetToSuperuser();
    await db.exec(`
      UPDATE public.payment_webhook_events
      SET status = 'SUCCESS', processed_at = now(), locked_by = NULL, locked_at = NULL
      WHERE provider_event_id = 'evt_fifo_1';
    `);

    await setRoleContext(null, 'service_role');
    const nextClaim = await db.query<{ provider_event_id: string }>(
      `SELECT provider_event_id FROM public.claim_pending_webhook_events('worker-A', 10, 60, now());`
    );
    expect(nextClaim.rows.map((r) => r.provider_event_id)).toEqual(['evt_fifo_2']);
  });

  it('enforces dual-control manual adjustment security in PostgreSQL RLS, triggers & atomic approval RPC', async () => {
    // Non-admin user cannot request or read manual adjustments under RLS
    await setRoleContext(regularUserId, 'authenticated');
    await expect(
      db.exec(`
        INSERT INTO public.creator_ledger_adjustment_requests (
          creator_id, currency, amount_minor_units, reason, source_reference, requested_by
        ) VALUES (
          '${creatorId}', 'USD', 5000, 'Unauthorized credit injection attempt', 'REF-HACK-1', '${regularUserId}'
        );
      `)
    ).rejects.toThrow();

    // Active requester admin submits legitimate adjustment request
    await setRoleContext(adminReqId, 'authenticated');
    const reqRes = await db.query<{ id: string }>(`
      INSERT INTO public.creator_ledger_adjustment_requests (
        creator_id, currency, amount_minor_units, reason, source_reference, requested_by
      ) VALUES (
        '${creatorId}', 'USD', -2500, 'Fee reconciliation debit for settlement discrepancy #101', 'RECON-101', '${adminReqId}'
      ) RETURNING id;
    `);
    const requestId = reqRes.rows[0].id;

    // Self-approval blocked by PostgreSQL even as service_role
    await setRoleContext(null, 'service_role');
    await expect(
      db.query(
        `SELECT public.approve_creator_ledger_adjustment($1::uuid, $2::uuid, 'Self approval attempt');`,
        [requestId, adminReqId]
      )
    ).rejects.toThrow(/Security Violation/);

    // Demoted admin cannot approve
    await expect(
      db.query(
        `SELECT public.approve_creator_ledger_adjustment($1::uuid, $2::uuid, 'Demoted approver attempt');`,
        [requestId, demotedAdminId]
      )
    ).rejects.toThrow(/Security Violation/);

    // Second distinct active DB admin approves atomically -> creates append-only MANUAL_ADJUSTMENT entry
    const approvedRes = await db.query<{ res: { success: boolean; ledger_entry_id: string; status: string } }>(
      `SELECT public.approve_creator_ledger_adjustment($1::uuid, $2::uuid, 'Verified against settlement CSV') AS res;`,
      [requestId, adminAppId]
    );
    expect(approvedRes.rows[0].res.success).toBe(true);
    expect(approvedRes.rows[0].res.status).toBe('APPROVED_POSTED');
    const entryId = approvedRes.rows[0].res.ledger_entry_id;

    await resetToSuperuser();
    const ledgerRow = await db.query<{ entry_type: string; amount_minor_units: string; currency: string }>(
      `SELECT entry_type, amount_minor_units::text, currency FROM public.creator_ledger_entries WHERE id = '${entryId}';`
    );
    expect(ledgerRow.rows[0]).toEqual({
      entry_type: 'MANUAL_ADJUSTMENT',
      amount_minor_units: '-2500',
      currency: 'USD',
    });

    // Finalized request record is immutable
    await expect(
      db.exec(`
        UPDATE public.creator_ledger_adjustment_requests
        SET decision_notes = 'Post-approval tampering'
        WHERE id = '${requestId}';
      `)
    ).rejects.toThrow(/immutable/);
  });

  it('cleanly executes rollback script for migration 015', async () => {
    await resetToSuperuser();
    await db.exec(readSql('015_webhook_worker_and_ledger_ops_rollback.sql'));
    const tbl = await db.query<{ name: string | null }>(
      `SELECT to_regclass('public.creator_ledger_adjustment_requests')::text AS name;`
    );
    expect(tbl.rows[0].name).toBeNull();
  });
});
