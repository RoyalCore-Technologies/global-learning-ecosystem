import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Monetization Inbox Hardening & Atomic RPC (Migration 013)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const migration001 = fs.readFileSync(path.join(migrationsDir, '001_role_security_policy.sql'), 'utf8');
  const migration002 = fs.readFileSync(path.join(migrationsDir, '002_learnova_master_schema.sql'), 'utf8');
  const migration003 = fs.readFileSync(path.join(migrationsDir, '003_storage_buckets.sql'), 'utf8');
  const migration004 = fs.readFileSync(path.join(migrationsDir, '004_social_foundation.sql'), 'utf8');
  const migration005 = fs.readFileSync(path.join(migrationsDir, '005_learning_foundation.sql'), 'utf8');
  const migration006 = fs.readFileSync(path.join(migrationsDir, '006_creator_community.sql'), 'utf8');
  const migration007 = fs.readFileSync(path.join(migrationsDir, '007_ai_learning_foundation.sql'), 'utf8');
  const migration008 = fs.readFileSync(path.join(migrationsDir, '008_adaptive_learning.sql'), 'utf8');
  const migration009 = fs.readFileSync(path.join(migrationsDir, '009_ai_safety_and_localization.sql'), 'utf8');
  const migration010 = fs.readFileSync(path.join(migrationsDir, '010_monetization_webhooks.sql'), 'utf8');
  const migration011 = fs.readFileSync(path.join(migrationsDir, '011_child_safety_and_privacy.sql'), 'utf8');
  const migration012 = fs.readFileSync(path.join(migrationsDir, '012_global_localization.sql'), 'utf8');
  const migration013 = fs.readFileSync(path.join(migrationsDir, '013_monetization_inbox_hardening.sql'), 'utf8');
  const rollback013 = fs.readFileSync(path.join(migrationsDir, '013_monetization_inbox_hardening_rollback.sql'), 'utf8');

  const testUserId = '00000000-0000-0000-0000-000000000001';
  const otherUserId = '00000000-0000-0000-0000-000000000002';
  const adminId = '00000000-0000-0000-0000-000000000099';

  beforeAll(async () => {
    db = new PGlite();

    // 1. Mock Supabase Auth & Storage Schemas
    await db.exec(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
          CREATE ROLE service_role;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
          CREATE ROLE supabase_admin;
        END IF;
      END $$;

      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;

      CREATE TABLE IF NOT EXISTS auth.users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
        email text,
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

    // 2. Execute migrations 001 - 013 in sequential order
    await db.exec(migration001);
    await db.exec(migration002);
    await db.exec(migration003);
    await db.exec(migration004);
    await db.exec(migration005);
    await db.exec(migration006);
    await db.exec(migration007);
    await db.exec(migration008);
    await db.exec(migration009);
    await db.exec(migration010);
    await db.exec(migration011);
    await db.exec(migration012);
    await db.exec(migration013);

    // Grant table privileges
    await db.exec(`
      GRANT USAGE ON SCHEMA public TO authenticated, service_role;
      GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
      GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
      GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;
    `);

    // Seed test users
    await db.exec(`
      INSERT INTO auth.users (id, raw_user_meta_data, email)
      VALUES 
        ('${testUserId}', '{"username": "learner_one", "display_name": "Learner One"}'::jsonb, 'learner_one@example.com'),
        ('${otherUserId}', '{"username": "learner_two", "display_name": "Learner Two"}'::jsonb, 'learner_two@example.com'),
        ('${adminId}', '{"username": "platform_admin", "display_name": "Admin User", "role": "ADMIN"}'::jsonb, 'platform_admin@example.com');
    `);
  });

  afterAll(async () => {
    await db.close();
  });

  describe('Webhook Status Check Constraint & Inbox Defaults', () => {
    it('defaults new webhook events to status RECEIVED with retry_count 0', async () => {
      const res = await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          payload
        ) VALUES (
          'STRIPE',
          'evt_default_test_1',
          'checkout.session.completed',
          '{"test": true}'::jsonb
        )
        RETURNING id, status, retry_count, next_retry_at, last_attempted_at;
      `);

      expect(res.rows.length).toBe(1);
      const row = res.rows[0] as any;
      expect(row.status).toBe('RECEIVED');
      expect(row.retry_count).toBe(0);
      expect(row.next_retry_at).toBeNull();
      expect(row.last_attempted_at).toBeNull();
    });

    it('accepts all expanded webhook status states', async () => {
      const statuses = [
        'RECEIVED',
        'PROCESSING',
        'SUCCESS',
        'DUPLICATE',
        'FAILED',
        'RETRY_PENDING',
        'DEAD_LETTER',
        'IGNORED',
      ];

      for (let i = 0; i < statuses.length; i++) {
        const status = statuses[i];
        const res = await db.query(`
          INSERT INTO public.payment_webhook_events (
            provider,
            provider_event_id,
            event_type,
            status,
            payload
          ) VALUES (
            'STRIPE',
            'evt_status_check_${i}',
            'test.event',
            '${status}',
            '{}'::jsonb
          )
          RETURNING status;
        `);
        expect((res.rows[0] as any).status).toBe(status);
      }
    });

    it('rejects unapproved status strings via database check constraint', async () => {
      await expect(
        db.query(`
          INSERT INTO public.payment_webhook_events (
            provider,
            provider_event_id,
            event_type,
            status,
            payload
          ) VALUES (
            'STRIPE',
            'evt_invalid_status_test',
            'test.event',
            'UNAPPROVED_STATE',
            '{}'::jsonb
          );
        `)
      ).rejects.toThrow();
    });
  });

  describe('Unique Constraint Isolation & Duplicate Webhook Verification', () => {
    it('enforces uq_payment_webhook_provider_event unique constraint and identifies exact error code', async () => {
      await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          payload
        ) VALUES (
          'STRIPE',
          'evt_unique_dup_001',
          'payment_intent.succeeded',
          '{}'::jsonb
        );
      `);

      try {
        await db.query(`
          INSERT INTO public.payment_webhook_events (
            provider,
            provider_event_id,
            event_type,
            payload
          ) VALUES (
            'STRIPE',
            'evt_unique_dup_001',
            'payment_intent.succeeded',
            '{}'::jsonb
          );
        `);
        expect.fail('Should have thrown unique constraint violation');
      } catch (err: any) {
        // Must be unique constraint error code 23505 and reference the exact constraint
        expect(err.code || err.message).toMatch(/(23505|uq_payment_webhook_provider_event)/);
      }
    });

    it('allows identical provider_event_id across different providers', async () => {
      const res = await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          payload
        ) VALUES (
          'RAZORPAY',
          'evt_unique_dup_001',
          'order.paid',
          '{}'::jsonb
        )
        RETURNING id;
      `);
      expect(res.rows.length).toBe(1);
    });
  });

  describe('Polling Index Existence & Filtered Querying', () => {
    it('verifies index idx_payment_webhooks_inbox_poll is created on the table', async () => {
      const res = await db.query(`
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE tablename = 'payment_webhook_events'
          AND indexname = 'idx_payment_webhooks_inbox_poll';
      `);

      expect(res.rows.length).toBe(1);
      const def = (res.rows[0] as any).indexdef;
      expect(def).toContain('idx_payment_webhooks_inbox_poll');
      expect(def).toContain('WHERE');
    });

    it('allows querying the inbox for recoverable webhook events scheduled for retry', async () => {
      await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          status,
          retry_count,
          next_retry_at,
          payload
        ) VALUES (
          'STRIPE',
          'evt_retry_poll_001',
          'invoice.payment_failed',
          'RETRY_PENDING',
          1,
          now() - interval '1 minute',
          '{}'::jsonb
        );
      `);

      const pollRes = await db.query(`
        SELECT id, provider_event_id, status, retry_count
        FROM public.payment_webhook_events
        WHERE status IN ('RECEIVED', 'RETRY_PENDING')
          AND (next_retry_at IS NULL OR next_retry_at <= now())
        ORDER BY next_retry_at ASC NULLS FIRST, created_at ASC;
      `);

      expect(pollRes.rows.length).toBeGreaterThan(0);
      const found = pollRes.rows.find((r: any) => r.provider_event_id === 'evt_retry_poll_001');
      expect(found).toBeDefined();
    });
  });

  describe('Atomic PostgreSQL RPC: process_monetization_webhook', () => {
    it('executes atomic ledger, subscription, and entitlement mutations in a single transaction', async () => {
      // 1. Stage an incoming webhook event in the inbox
      const eventRes = await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          status,
          payload
        ) VALUES (
          'STRIPE',
          'evt_atomic_success_101',
          'checkout.session.completed',
          'RECEIVED',
          '{"tier": "PRO_LEARNER", "amount": 2900}'::jsonb
        )
        RETURNING id;
      `);
      const eventId = (eventRes.rows[0] as any).id;

      // 2. Invoke the atomic RPC
      const rpcRes = await db.query(`
        SELECT public.process_monetization_webhook(
          p_event_id := '${eventId}'::uuid,
          p_user_id := '${testUserId}'::uuid,
          p_provider := 'STRIPE'::public.payment_provider,
          p_provider_transaction_id := 'tx_stripe_atomic_101',
          p_amount_cents := 2900,
          p_currency := 'USD',
          p_tier := 'PRO_LEARNER',
          p_provider_subscription_id := 'sub_stripe_atomic_101',
          p_provider_customer_id := 'cus_stripe_101',
          p_current_period_start := now(),
          p_current_period_end := now() + interval '30 days',
          p_cancel_at_period_end := false,
          p_subscription_status := 'ACTIVE',
          p_entitlement_status := 'ACTIVE',
          p_is_refund := false,
          p_is_partial_refund := false,
          p_metadata := '{"source": "sandbox_checkout"}'::jsonb
        ) AS result;
      `);

      const result = (rpcRes.rows[0] as any).result;
      expect(result.success).toBe(true);
      expect(result.transaction_id).toBeDefined();
      expect(result.subscription_id).toBeDefined();
      expect(result.entitlement_id).toBeDefined();

      // 3. Verify payment_webhook_events was marked SUCCESS
      const checkEvent = await db.query(`
        SELECT status, processed_at, last_attempted_at, error_message
        FROM public.payment_webhook_events
        WHERE id = '${eventId}';
      `);
      const eventRow = checkEvent.rows[0] as any;
      expect(eventRow.status).toBe('SUCCESS');
      expect(eventRow.processed_at).not.toBeNull();
      expect(eventRow.last_attempted_at).not.toBeNull();
      expect(eventRow.error_message).toBeNull();

      // 4. Verify subscription record in public.subscriptions
      const checkSub = await db.query(`
        SELECT id, user_id, provider, provider_subscription_id, status, tier, cancel_at_period_end
        FROM public.subscriptions
        WHERE provider_subscription_id = 'sub_stripe_atomic_101';
      `);
      expect(checkSub.rows.length).toBe(1);
      const subRow = checkSub.rows[0] as any;
      expect(subRow.user_id).toBe(testUserId);
      expect(subRow.status).toBe('ACTIVE');
      expect(subRow.tier).toBe('PRO_LEARNER');
      expect(subRow.cancel_at_period_end).toBe(false);

      // 5. Verify transaction record in public.payment_transactions
      const checkTx = await db.query(`
        SELECT id, user_id, provider_transaction_id, amount_cents, currency, status
        FROM public.payment_transactions
        WHERE provider_transaction_id = 'tx_stripe_atomic_101';
      `);
      expect(checkTx.rows.length).toBe(1);
      const txRow = checkTx.rows[0] as any;
      expect(txRow.user_id).toBe(testUserId);
      expect(txRow.amount_cents).toBe(2900);
      expect(txRow.currency).toBe('USD');
      expect(txRow.status).toBe('SUCCEEDED');

      // 6. Verify user entitlement record in public.user_entitlements
      const checkEnt = await db.query(`
        SELECT user_id, tier, features, status
        FROM public.user_entitlements
        WHERE user_id = '${testUserId}';
      `);
      expect(checkEnt.rows.length).toBe(1);
      const entRow = checkEnt.rows[0] as any;
      expect(entRow.tier).toBe('PRO_LEARNER');
      expect(entRow.status).toBe('ACTIVE');
      expect(entRow.features).toContain('pro_courses');
      expect(entRow.features).toContain('ai_companion');
    });

    it('handles idempotent replay cleanly without duplicate financial side effects', async () => {
      // Find the event processed in the prior test
      const eventRes = await db.query(`
        SELECT id FROM public.payment_webhook_events
        WHERE provider_event_id = 'evt_atomic_success_101';
      `);
      const eventId = (eventRes.rows[0] as any).id;

      // Re-invoke the RPC with identical event ID
      const rpcRes = await db.query(`
        SELECT public.process_monetization_webhook(
          p_event_id := '${eventId}'::uuid,
          p_user_id := '${testUserId}'::uuid,
          p_provider := 'STRIPE'::public.payment_provider,
          p_provider_transaction_id := 'tx_stripe_atomic_101',
          p_amount_cents := 2900,
          p_currency := 'USD'
        ) AS result;
      `);

      const result = (rpcRes.rows[0] as any).result;
      expect(result.success).toBe(true);
      expect(result.message).toContain('already processed');

      // Confirm ledger count did not increment
      const txRes = await db.query(`
        SELECT count(*) as count FROM public.payment_transactions
        WHERE provider_transaction_id = 'tx_stripe_atomic_101';
      `);
      expect(Number((txRes.rows[0] as any).count)).toBe(1);
    });

    it('preserves user entitlement on partial refunds', async () => {
      // Stage partial refund webhook event
      const eventRes = await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          payload
        ) VALUES (
          'STRIPE',
          'evt_partial_refund_001',
          'charge.refunded',
          '{"partial": true, "amount": 500}'::jsonb
        )
        RETURNING id;
      `);
      const eventId = (eventRes.rows[0] as any).id;

      const rpcRes = await db.query(`
        SELECT public.process_monetization_webhook(
          p_event_id := '${eventId}'::uuid,
          p_user_id := '${testUserId}'::uuid,
          p_provider := 'STRIPE'::public.payment_provider,
          p_provider_transaction_id := 'tx_partial_rf_101',
          p_amount_cents := 500,
          p_currency := 'USD',
          p_tier := 'PRO_LEARNER',
          p_provider_subscription_id := 'sub_stripe_atomic_101',
          p_is_refund := true,
          p_is_partial_refund := true
        ) AS result;
      `);

      const result = (rpcRes.rows[0] as any).result;
      expect(result.success).toBe(true);

      // Entitlement must remain PRO_LEARNER / ACTIVE
      const checkEnt = await db.query(`
        SELECT tier, status FROM public.user_entitlements WHERE user_id = '${testUserId}';
      `);
      const entRow = checkEnt.rows[0] as any;
      expect(entRow.tier).toBe('PRO_LEARNER');
      expect(entRow.status).toBe('ACTIVE');

      // Transaction ledger records REFUNDED status
      const checkTx = await db.query(`
        SELECT status, amount_cents FROM public.payment_transactions WHERE provider_transaction_id = 'tx_partial_rf_101';
      `);
      expect((checkTx.rows[0] as any).status).toBe('REFUNDED');
      expect((checkTx.rows[0] as any).amount_cents).toBe(500);
    });

    it('revokes user entitlement on full refunds', async () => {
      // Stage full refund webhook event
      const eventRes = await db.query(`
        INSERT INTO public.payment_webhook_events (
          provider,
          provider_event_id,
          event_type,
          payload
        ) VALUES (
          'STRIPE',
          'evt_full_refund_001',
          'charge.refunded',
          '{"full": true, "amount": 2900}'::jsonb
        )
        RETURNING id;
      `);
      const eventId = (eventRes.rows[0] as any).id;

      const rpcRes = await db.query(`
        SELECT public.process_monetization_webhook(
          p_event_id := '${eventId}'::uuid,
          p_user_id := '${testUserId}'::uuid,
          p_provider := 'STRIPE'::public.payment_provider,
          p_provider_transaction_id := 'tx_full_rf_101',
          p_amount_cents := 2900,
          p_currency := 'USD',
          p_is_refund := true,
          p_is_partial_refund := false
        ) AS result;
      `);

      const result = (rpcRes.rows[0] as any).result;
      expect(result.success).toBe(true);

      // Entitlement must now be downgraded to FREE and marked REVOKED
      const checkEnt = await db.query(`
        SELECT tier, status FROM public.user_entitlements WHERE user_id = '${testUserId}';
      `);
      const entRow = checkEnt.rows[0] as any;
      expect(entRow.tier).toBe('FREE');
      expect(entRow.status).toBe('REVOKED');
    });

    it('returns error when given non-existent event ID', async () => {
      const nonExistentId = '00000000-0000-0000-0000-999999999999';
      const rpcRes = await db.query(`
        SELECT public.process_monetization_webhook(
          p_event_id := '${nonExistentId}'::uuid,
          p_user_id := '${testUserId}'::uuid,
          p_provider := 'STRIPE'::public.payment_provider
        ) AS result;
      `);

      const result = (rpcRes.rows[0] as any).result;
      expect(result.success).toBe(false);
      expect(result.error).toBe('Webhook event not found');
    });

    it('revokes process_monetization_webhook execution from authenticated and anon roles', async () => {
      try {
        await db.exec(`SET ROLE authenticated;`);
        await expect(
          db.query(`
            SELECT public.process_monetization_webhook(
              '00000000-0000-0000-0000-000000000999'::uuid,
              '${testUserId}'::uuid,
              'STRIPE'::public.payment_provider
            );
          `)
        ).rejects.toThrow();

        await db.exec(`SET ROLE anon;`);
        await expect(
          db.query(`
            SELECT public.process_monetization_webhook(
              '00000000-0000-0000-0000-000000000999'::uuid,
              '${testUserId}'::uuid,
              'STRIPE'::public.payment_provider
            );
          `)
        ).rejects.toThrow();
      } finally {
        await db.exec(`RESET ROLE;`);
      }
    });
  });

  describe('Migration 013 Rollback Verification', () => {
    it('executes rollback script cleanly and reverts schema changes', async () => {
      // Execute rollback script
      await db.exec(rollback013);

      // 1. Stored procedure must no longer exist
      const funcRes = await db.query(`
        SELECT routine_name
        FROM information_schema.routines
        WHERE routine_name = 'process_monetization_webhook';
      `);
      expect(funcRes.rows.length).toBe(0);

      // 2. Polling index must no longer exist
      const idxRes = await db.query(`
        SELECT indexname
        FROM pg_indexes
        WHERE indexname = 'idx_payment_webhooks_inbox_poll';
      `);
      expect(idxRes.rows.length).toBe(0);

      // 3. New columns must no longer exist
      const colRes = await db.query(`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = 'payment_webhook_events'
          AND column_name IN ('retry_count', 'next_retry_at', 'last_attempted_at');
      `);
      expect(colRes.rows.length).toBe(0);

      // 4. Default status reverts to 'PROCESSING'
      const defRes = await db.query(`
        SELECT column_default
        FROM information_schema.columns
        WHERE table_name = 'payment_webhook_events'
          AND column_name = 'status';
      `);
      expect((defRes.rows[0] as any).column_default).toContain('PROCESSING');
    });
  });
});
