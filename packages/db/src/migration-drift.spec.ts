import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';
import { findUnpinnedSecurityDefinerFunctions } from '../../../scripts/db/verify-migrations.mjs';

describe('Migration Sequence, SECURITY DEFINER Pinning & Clean 001-017 Boot (PGlite)', () => {
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const allSql = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const forwardMigrations = allSql.filter((f) => !f.endsWith('_rollback.sql'));
  const rollbackMigrations = new Set(allSql.filter((f) => f.endsWith('_rollback.sql')));

  it('maintains contiguous 001..019 numbering, zero duplicates, and paired rollbacks >= 011', () => {
    expect(forwardMigrations.length).toBe(19);

    const seen = new Set<string>();
    forwardMigrations.forEach((file, idx) => {
      const m = file.match(/^(\d{3})_[a-z0-9_]+\.sql$/);
      expect(m).not.toBeNull();
      const prefix = m![1];
      expect(seen.has(prefix)).toBe(false);
      seen.add(prefix);
      expect(Number.parseInt(prefix, 10)).toBe(idx + 1);

      if (idx + 1 >= 11) {
        const rb = file.replace(/\.sql$/, '_rollback.sql');
        expect(rollbackMigrations.has(rb)).toBe(true);
      }
    });
  });

  it('pins SET search_path on every SECURITY DEFINER function in migrations 001-017 without truncation', () => {
    for (const file of forwardMigrations) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const unpinned = findUnpinnedSecurityDefinerFunctions(sql);
      expect(unpinned, `Unpinned SECURITY DEFINER functions in ${file}`).toEqual([]);
    }
  });

  it('detects unpinned SECURITY DEFINER clauses placed after >3500 chars and ignores comments', () => {
    const longBody = '  -- SET search_path = public\n' + '  PERFORM 1;\n'.repeat(400);
    expect(longBody.length).toBeGreaterThan(4500);

    const unpinnedLongFn = `
      CREATE OR REPLACE FUNCTION public.test_long_unpinned()
      RETURNS void AS $$
      BEGIN
      ${longBody}
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;
    `;
    expect(findUnpinnedSecurityDefinerFunctions(unpinnedLongFn)).toEqual([
      'public.test_long_unpinned',
    ]);

    const pinnedLongFn = `
      CREATE OR REPLACE FUNCTION public.test_long_pinned()
      RETURNS void AS $$
      BEGIN
      ${longBody}
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
    `;
    expect(findUnpinnedSecurityDefinerFunctions(pinnedLongFn)).toEqual([]);
  });

  describe('Sequential 001-017 Clean Engine Execution (Single-Session PGlite)', () => {
    let db: PGlite;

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
          id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]
        );
        CREATE TABLE IF NOT EXISTS storage.objects (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id), name text, owner uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
        );
        CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] AS $$
          SELECT string_to_array(name, '/');
        $$ LANGUAGE sql IMMUTABLE;
      `);

      for (const file of forwardMigrations) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await db.exec(sql);
      }
    });

    it('enables RLS on critical P2/P3 tables and creates payout/safety RPCs', async () => {
      const rlsRes = await db.query<{ relname: string; relrowsecurity: boolean }>(`
        SELECT c.relname, c.relrowsecurity
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relname IN (
            'profiles',
            'creator_ledger_entries',
            'creator_payout_requests',
            'creator_payout_audit_events',
            'payment_webhook_events',
            'guardian_consents',
            'messages',
            'reports'
          )
        ORDER BY c.relname;
      `);

      expect(rlsRes.rows.length).toBe(8);
      for (const row of rlsRes.rows) {
        expect(row.relrowsecurity).toBe(true);
      }

      const fnRes = await db.query<{ proname: string }>(`
        SELECT proname FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND proname IN (
            'claim_pending_webhook_events',
            'approve_creator_ledger_adjustment',
            'reserve_creator_payout_request',
            'transition_creator_payout_request',
            'redeem_guardian_consent_token',
            'revoke_guardian_consent',
            'can_send_direct_message_internal'
          );
      `);
      expect(fnRes.rows.map((r) => r.proname).sort()).toEqual([
        'approve_creator_ledger_adjustment',
        'can_send_direct_message_internal',
        'claim_pending_webhook_events',
        'redeem_guardian_consent_token',
        'reserve_creator_payout_request',
        'revoke_guardian_consent',
        'transition_creator_payout_request',
      ]);
    });
  });
});
