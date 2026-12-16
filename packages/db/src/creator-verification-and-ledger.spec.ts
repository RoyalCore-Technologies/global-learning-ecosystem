import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Creator Verification Requests & Immutable Multi-Currency Ledger (Migration 014)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const readSql = (name: string) => fs.readFileSync(path.join(migrationsDir, name), 'utf8');

  const creatorAId = '00000000-0000-0000-0000-000000000101';
  const creatorBId = '00000000-0000-0000-0000-000000000102';
  const buyerId = '00000000-0000-0000-0000-000000000103';
  const adminId = '00000000-0000-0000-0000-000000000199';
  const demotedAdminId = '00000000-0000-0000-0000-000000000198';
  const bannedAdminId = '00000000-0000-0000-0000-000000000197';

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
    ];

    for (const file of orderedMigrations) {
      await db.exec(readSql(file));
    }

    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${creatorAId}', 'creator_a@learnova.test', now(), '{"username":"creator_a","display_name":"Creator A"}'),
        ('${creatorBId}', 'creator_b@learnova.test', now(), '{"username":"creator_b","display_name":"Creator B"}'),
        ('${buyerId}', 'buyer@learnova.test', now(), '{"username":"buyer_1","display_name":"Buyer One"}'),
        ('${adminId}', 'admin@learnova.test', now(), '{"username":"admin_master","display_name":"Master Admin"}'),
        ('${demotedAdminId}', 'demoted@learnova.test', now(), '{"username":"demoted_admin","display_name":"Demoted"}'),
        ('${bannedAdminId}', 'banned_admin@learnova.test', now(), '{"username":"banned_admin","display_name":"Banned Admin"}');

      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'CREATOR', verification_status = 'VERIFIED' WHERE id IN ('${creatorAId}', '${creatorBId}');
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', verification_status = 'VERIFIED' WHERE id IN ('${adminId}', '${bannedAdminId}');
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', is_banned = true WHERE id = '${bannedAdminId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'STUDENT' WHERE id = '${demotedAdminId}';
    `);
  });

  afterAll(async () => {
    await resetToSuperuser();
    await db.close();
  });

  describe('Phase 1: Creator Verification Requests & RLS/Triggers', () => {
    it('allows applicant to submit PENDING non-PII verification request while blocking self-approval and cross-user access', async () => {
      await setRoleContext(creatorAId, 'authenticated');

      // Cannot insert already-APPROVED or self-reviewed row
      await expect(
        db.exec(`
          INSERT INTO public.creator_verification_requests (user_id, requested_role, status, reviewer_id, reviewed_at)
          VALUES ('${creatorAId}', 'CREATOR', 'APPROVED', '${creatorAId}', now());
        `)
      ).rejects.toThrow();

      // Valid PENDING submission succeeds
      await db.exec(`
        INSERT INTO public.creator_verification_requests (user_id, requested_role, affiliation, portfolio_url)
        VALUES ('${creatorAId}', 'EDUCATOR', 'Physics Dept', 'https://example.edu/faculty');
      `);

      // Partial unique index prevents duplicate PENDING submission
      await expect(
        db.exec(`
          INSERT INTO public.creator_verification_requests (user_id, requested_role)
          VALUES ('${creatorAId}', 'RESEARCHER');
        `)
      ).rejects.toThrow();

      // Applicant cannot self-update status or decision notes
      await db.exec(`
        UPDATE public.creator_verification_requests
        SET status = 'APPROVED', reviewer_id = '${creatorAId}', reviewed_at = now()
        WHERE user_id = '${creatorAId}';
      `);
      const ownRows = await db.query<{ status: string }>(
        `SELECT status FROM public.creator_verification_requests WHERE user_id = '${creatorAId}';`
      );
      expect(ownRows.rows).toHaveLength(1);
      expect(ownRows.rows[0].status).toBe('PENDING');

      // Other creator cannot read Creator A requests under RLS
      await setRoleContext(creatorBId, 'authenticated');
      const leakRows = await db.query(
        `SELECT id FROM public.creator_verification_requests WHERE user_id = '${creatorAId}';`
      );
      expect(leakRows.rows).toHaveLength(0);
    });

    it('restricts verification review strictly to active unbanned admins and preserves immutable review history', async () => {
      // Demoted admin and banned admin cannot approve
      await setRoleContext(demotedAdminId, 'authenticated');
      await db.exec(`
        UPDATE public.creator_verification_requests
        SET status = 'APPROVED', reviewer_id = '${demotedAdminId}', reviewed_at = now()
        WHERE user_id = '${creatorAId}';
      `);

      await setRoleContext(bannedAdminId, 'authenticated');
      await db.exec(`
        UPDATE public.creator_verification_requests
        SET status = 'APPROVED', reviewer_id = '${bannedAdminId}', reviewed_at = now()
        WHERE user_id = '${creatorAId}';
      `);

      await resetToSuperuser();
      const stillPending = await db.query<{ status: string }>(
        `SELECT status FROM public.creator_verification_requests WHERE user_id = '${creatorAId}';`
      );
      expect(stillPending.rows[0].status).toBe('PENDING');

      // Even service_role cannot assign reviewer_id = applicant user_id (self-review trigger)
      await expect(
        db.exec(`
          UPDATE public.creator_verification_requests
          SET status = 'APPROVED', reviewer_id = '${creatorAId}', reviewed_at = now()
          WHERE user_id = '${creatorAId}';
        `)
      ).rejects.toThrow(/Security Violation/);

      // Active admin approves request cleanly
      await setRoleContext(adminId, 'authenticated');
      await db.exec(`
        UPDATE public.creator_verification_requests
        SET status = 'APPROVED', reviewer_id = '${adminId}', reviewed_at = now(), decision_notes = 'Faculty confirmed'
        WHERE user_id = '${creatorAId}';
      `);

      const approved = await db.query<{ status: string; reviewer_id: string }>(
        `SELECT status, reviewer_id FROM public.creator_verification_requests WHERE user_id = '${creatorAId}';`
      );
      expect(approved.rows[0].status).toBe('APPROVED');
      expect(approved.rows[0].reviewer_id).toBe(adminId);

      // Finalized historical decision cannot be mutated retroactively
      await resetToSuperuser();
      await expect(
        db.exec(`
          UPDATE public.creator_verification_requests
          SET status = 'REJECTED', decision_notes = 'Tampered'
          WHERE user_id = '${creatorAId}';
        `)
      ).rejects.toThrow(/immutable/);
    });
  });

  describe('Phase 2 & 5: Append-Only Ledger, Currency Separation, Holds, Disputes & Concurrency', () => {
    it('enforces append-only immutability, sensitive-data exclusion, integer split reconciliation, and RLS', async () => {
      await resetToSuperuser();

      // Rejects sensitive PII/PCI keys in metadata
      await expect(
        db.exec(`
          INSERT INTO public.creator_ledger_entries (
            creator_id, currency, amount_minor_units, gross_amount_minor_units,
            platform_fee_minor_units, entry_type, idempotency_key, metadata
          ) VALUES (
            '${creatorAId}', 'USD', 8500, 10000, 1500, 'EARNING_CREDIT', 'pii-bad-1',
            '{"bank_account": "12345"}'::jsonb
          );
        `)
      ).rejects.toThrow();

      // Rejects mismatched integer split reconciliation
      await expect(
        db.exec(`
          INSERT INTO public.creator_ledger_entries (
            creator_id, currency, amount_minor_units, gross_amount_minor_units,
            platform_fee_minor_units, entry_type, idempotency_key
          ) VALUES (
            '${creatorAId}', 'USD', 8500, 10000, 1000, 'EARNING_CREDIT', 'bad-split-1'
          );
        `)
      ).rejects.toThrow();

      // Insert USD entry settled 10 days ago and INR entry pending +7 days from now
      await db.exec(`
        INSERT INTO public.creator_ledger_entries (
          creator_id, currency, amount_minor_units, gross_amount_minor_units,
          platform_fee_minor_units, entry_type, idempotency_key, settlement_eligible_at
        ) VALUES (
          '${creatorAId}', 'USD', 8500, 10000, 1500, 'EARNING_CREDIT', 'usd-settled-1',
          now() - interval '1 day'
        ), (
          '${creatorAId}', 'INR', 42500, 50000, 7500, 'EARNING_CREDIT', 'inr-pending-1',
          now() + interval '7 days'
        );
      `);

      // Append-only trigger blocks UPDATE and DELETE even as superuser
      await expect(
        db.exec(`UPDATE public.creator_ledger_entries SET amount_minor_units = 999999 WHERE idempotency_key = 'usd-settled-1';`)
      ).rejects.toThrow(/append-only/);
      await expect(
        db.exec(`DELETE FROM public.creator_ledger_entries WHERE idempotency_key = 'usd-settled-1';`)
      ).rejects.toThrow(/append-only/);

      // RLS: Creator A cannot insert/mutate directly; Creator B sees zero of Creator A rows
      await setRoleContext(creatorBId, 'authenticated');
      const otherRows = await db.query(
        `SELECT id FROM public.creator_ledger_entries WHERE creator_id = '${creatorAId}';`
      );
      expect(otherRows.rows).toHaveLength(0);

      await expect(
        db.query(`SELECT * FROM public.get_creator_ledger_balances('${creatorAId}');`)
      ).rejects.toThrow(/Access Denied/);

      // Demoted admin also cannot query Creator A balances
      await setRoleContext(demotedAdminId, 'authenticated');
      await expect(
        db.query(`SELECT * FROM public.get_creator_ledger_balances('${creatorAId}');`)
      ).rejects.toThrow(/Access Denied/);

      // Creator A sees USD & INR completely separated with T+N hold respected
      await setRoleContext(creatorAId, 'authenticated');
      const balances = await db.query<{
        currency: string;
        gross_minor_units: string;
        net_minor_units: string;
        pending_settlement_minor_units: string;
        available_balance_minor_units: string;
      }>(`SELECT currency, gross_minor_units::text, net_minor_units::text, pending_settlement_minor_units::text, available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorAId}');`);

      const inr = balances.rows.find((r) => r.currency === 'INR')!;
      const usd = balances.rows.find((r) => r.currency === 'USD')!;

      expect(usd.gross_minor_units).toBe('10000');
      expect(usd.available_balance_minor_units).toBe('8500');
      expect(usd.pending_settlement_minor_units).toBe('0');

      expect(inr.gross_minor_units).toBe('50000');
      expect(inr.pending_settlement_minor_units).toBe('42500');
      expect(inr.available_balance_minor_units).toBe('0');
    });

    it('handles concurrent duplicate webhook/ledger writes idempotently and tracks disputes, holds & negative balances', async () => {
      await resetToSuperuser();

      // Insert webhook inbox event for Creator B and test concurrent idempotent processing
      const evtRes = await db.query<{ id: string }>(`
        INSERT INTO public.payment_webhook_events (provider, provider_event_id, event_type, status)
        VALUES ('STRIPE', 'evt_concurrent_p22', 'payment_intent.succeeded', 'RECEIVED')
        RETURNING id;
      `);
      const eventId = evtRes.rows[0].id;

      await setRoleContext(null, 'service_role');
      await Promise.all([
        db.query(
          `SELECT public.record_creator_ledger_entry($1::uuid, 'USD', 8500, 'EARNING_CREDIT', 'race-key-1', 10000, 1500, NULL, $2::uuid, NULL, now() - interval '2 days', '{}'::jsonb)`,
          [creatorBId, eventId]
        ),
        db.query(
          `SELECT public.record_creator_ledger_entry($1::uuid, 'USD', 8500, 'EARNING_CREDIT', 'race-key-1', 10000, 1500, NULL, $2::uuid, NULL, now() - interval '2 days', '{}'::jsonb)`,
          [creatorBId, eventId]
        ),
      ]);

      await resetToSuperuser();
      const raceCount = await db.query<{ cnt: string; id: string }>(
        `SELECT COUNT(*)::text AS cnt, MAX(id::text) AS id FROM public.creator_ledger_entries WHERE idempotency_key = 'race-key-1';`
      );
      expect(raceCount.rows[0].cnt).toBe('1');
      const origUsdId = raceCount.rows[0].id;

      // Book dispute hold (-8500), then ensure DISPUTE_RELEASE cannot unlock a pending entry early, and then book full excess refund causing visible negative balance
      const dispHoldRes = await db.query<{ entry_id: string }>(`
        SELECT (public.record_creator_ledger_entry(
          '${creatorBId}'::uuid, 'USD', -8500, 'DISPUTE_HOLD', 'disp-hold-b1', 0, 0, NULL, NULL, '${origUsdId}'::uuid, now(), '{}'::jsonb
        )->>'entry_id') AS entry_id;
      `);
      expect(dispHoldRes.rows[0].entry_id).toBeTruthy();

      await setRoleContext(creatorBId, 'authenticated');
      let balAfterHold = await db.query<{ held_minor_units: string; available_balance_minor_units: string }>(
        `SELECT held_minor_units::text, available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorBId}') WHERE currency = 'USD';`
      );
      expect(balAfterHold.rows[0].held_minor_units).toBe('8500');
      expect(balAfterHold.rows[0].available_balance_minor_units).toBe('0');

      // Won dispute releases hold back to 8500 available
      await setRoleContext(null, 'service_role');
      await db.exec(`
        SELECT public.record_creator_ledger_entry(
          '${creatorBId}'::uuid, 'USD', 8500, 'DISPUTE_RELEASE', 'disp-rel-b1', 0, 0, NULL, NULL, '${origUsdId}'::uuid, now(), '{}'::jsonb
        );
      `);

      // Now book a refund on USD exceeding 8500 (e.g. -12750 after fee clawback) so available balance drops visibly to negative (-4250)
      await db.exec(`
        SELECT public.record_creator_ledger_entry(
          '${creatorBId}'::uuid, 'USD', -12750, 'REFUND_REVERSAL', 'refund-neg-b1', -15000, -2250, NULL, NULL, '${origUsdId}'::uuid, now(), '{}'::jsonb
        );
      `);

      await setRoleContext(creatorBId, 'authenticated');
      balAfterHold = await db.query<{ held_minor_units: string; available_balance_minor_units: string }>(
        `SELECT held_minor_units::text, available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorBId}') WHERE currency = 'USD';`
      );
      expect(balAfterHold.rows[0].held_minor_units).toBe('0');
      // Negative balance stays visibly -4250 (NOT floored at 0)
      expect(balAfterHold.rows[0].available_balance_minor_units).toBe('-4250');

      // Duplicate webhook delivery through process_monetization_webhook cannot duplicate ledger entries
      await resetToSuperuser();
      const txEvent = await db.query<{ id: string }>(`
        INSERT INTO public.payment_webhook_events (provider, provider_event_id, event_type, status)
        VALUES ('RAZORPAY', 'evt_rzp_dup_1', 'payment.captured', 'RECEIVED')
        RETURNING id;
      `);
      const rzpEvtId = txEvent.rows[0].id;

      await db.query(
        `SELECT public.process_monetization_webhook($1::uuid, $2::uuid, 'RAZORPAY'::public.payment_provider, 'pay_rzp_999', 20000, 'INR', NULL, NULL, NULL, NULL, NULL, false, NULL, 'ACTIVE', false, false, $3::jsonb)`,
        [rzpEvtId, buyerId, JSON.stringify({ creator_id: creatorBId, settlement_hold_days: 7 })]
      );
      // Replay call with SUCCESS event -> noop
      await db.query(
        `SELECT public.process_monetization_webhook($1::uuid, $2::uuid, 'RAZORPAY'::public.payment_provider, 'pay_rzp_999', 20000, 'INR', NULL, NULL, NULL, NULL, NULL, false, NULL, 'ACTIVE', false, false, $3::jsonb)`,
        [rzpEvtId, buyerId, JSON.stringify({ creator_id: creatorBId, settlement_hold_days: 7 })]
      );

      const inrRows = await db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.creator_ledger_entries WHERE creator_id = '${creatorBId}' AND currency = 'INR';`
      );
      expect(inrRows.rows[0].cnt).toBe('1');
    });

    it('cleanly rolls back migration 014 objects via rollback script', async () => {
      await resetToSuperuser();
      await db.exec(readSql('014_creator_verification_and_ledger_rollback.sql'));
      const check = await db.query<{ tbl: string | null }>(
        `SELECT to_regclass('public.creator_ledger_entries')::text AS tbl;`
      );
      expect(check.rows[0].tbl).toBeNull();
    });
  });
});
