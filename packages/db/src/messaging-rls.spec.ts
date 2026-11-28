import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Messaging Persistence, RLS & Minor-Safety RPC Verification (PGlite)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');

  const adultA = '10000000-0000-0000-0000-000000000001';
  const adultB = '10000000-0000-0000-0000-000000000002';
  const outsider = '10000000-0000-0000-0000-000000000003';
  const minorUser = '10000000-0000-0000-0000-000000000004';
  const guardianUser = '10000000-0000-0000-0000-000000000005';

  const adultConvId = '20000000-0000-0000-0000-000000000001';
  const minorConvId = '20000000-0000-0000-0000-000000000002';

  const setAuthContext = async (
    userId: string | null,
    role: 'authenticated' | 'anon' | 'service_role' = 'authenticated'
  ) => {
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

    const migrationFiles = [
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
    ];

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await db.exec(sql);
    }

    // Grant Supabase-standard table privileges to authenticated so RLS policies are exercised directly
    await db.exec(`
      GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
    `);

    // Seed auth.users + profiles + conversations
    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${adultA}', 'adult-a@learnova.test', now(), '{"username": "adult_a", "display_name": "Adult A"}'),
        ('${adultB}', 'adult-b@learnova.test', now(), '{"username": "adult_b", "display_name": "Adult B"}'),
        ('${outsider}', 'outsider@learnova.test', now(), '{"username": "outsider_u", "display_name": "Outsider"}'),
        ('${minorUser}', 'minor@learnova.test', now(), '{"username": "minor_u", "display_name": "Minor Student"}'),
        ('${guardianUser}', 'guardian@learnova.test', now(), '{"username": "guardian_u", "display_name": "Guardian"}');

      UPDATE public.profiles
        SET age_bracket = 'ADULT', is_private = false, messaging_permission = 'EVERYONE'
        WHERE id IN ('${adultA}', '${adultB}', '${outsider}', '${guardianUser}');

      UPDATE public.profiles
        SET age_bracket = 'TEEN', is_private = true, messaging_permission = 'GUARDIAN_APPROVED'
        WHERE id = '${minorUser}';

      INSERT INTO public.conversations (id, type, title) VALUES
        ('${adultConvId}', 'DIRECT', 'Adult Study Thread'),
        ('${minorConvId}', 'DIRECT', 'Minor Mentorship Thread');

      INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES
        ('${adultConvId}', '${adultA}'),
        ('${adultConvId}', '${adultB}'),
        ('${minorConvId}', '${adultA}'),
        ('${minorConvId}', '${minorUser}');
    `);
  });

  it('allows two authorized participants to persist and retrieve messages in chronological order', async () => {
    await setAuthContext(adultA, 'authenticated');
    await db.exec(`
      INSERT INTO public.messages (conversation_id, sender_id, content, created_at)
      VALUES ('${adultConvId}', '${adultA}', 'First message', '2026-11-28T10:00:00Z');
    `);

    await setAuthContext(adultB, 'authenticated');
    await db.exec(`
      INSERT INTO public.messages (conversation_id, sender_id, content, created_at)
      VALUES ('${adultConvId}', '${adultB}', 'Second message', '2026-11-28T10:01:00Z');
    `);

    const res = await db.query<{ content: string; sender_id: string }>(`
      SELECT content, sender_id FROM public.messages
      WHERE conversation_id = '${adultConvId}'
      ORDER BY created_at ASC;
    `);

    expect(res.rows.map((r) => r.content)).toEqual(['First message', 'Second message']);
    await resetToSuperuser();
  });

  it('blocks non-participants from reading or inserting messages via RLS', async () => {
    await setAuthContext(outsider, 'authenticated');

    const convs = await db.query(`SELECT id FROM public.conversations WHERE id = '${adultConvId}';`);
    expect(convs.rows).toHaveLength(0);

    const msgs = await db.query(`SELECT id FROM public.messages WHERE conversation_id = '${adultConvId}';`);
    expect(msgs.rows).toHaveLength(0);

    await expect(
      db.exec(`
        INSERT INTO public.messages (conversation_id, sender_id, content)
        VALUES ('${adultConvId}', '${outsider}', 'Intrusion');
      `)
    ).rejects.toThrow();

    await resetToSuperuser();
  });

  it('prevents sender_id spoofing by a conversation participant via RLS', async () => {
    await setAuthContext(adultA, 'authenticated');

    await expect(
      db.exec(`
        INSERT INTO public.messages (conversation_id, sender_id, content)
        VALUES ('${adultConvId}', '${adultB}', 'Spoofed sender');
      `)
    ).rejects.toThrow();

    await resetToSuperuser();
  });

  it('blocks unapproved adult messaging a minor and allows after guardian approval', async () => {
    await setAuthContext(adultA, 'authenticated');

    const beforeApproval = await db.query<{ allowed: boolean }>(`
      SELECT public.can_post_in_conversation('${minorConvId}'::uuid, '${adultA}'::uuid) AS allowed;
    `);
    expect(beforeApproval.rows[0]?.allowed).toBe(false);

    await expect(
      db.exec(`
        INSERT INTO public.messages (conversation_id, sender_id, content)
        VALUES ('${minorConvId}', '${adultA}', 'Unapproved DM to minor');
      `)
    ).rejects.toThrow();

    await resetToSuperuser();
    await db.exec(`
      UPDATE public.profile_safety_settings
      SET guardian_id = '${guardianUser}'
      WHERE user_id = '${minorUser}';

      INSERT INTO public.guardian_approved_contacts (child_id, approved_user_id, approved_by, relationship)
      VALUES ('${minorUser}', '${adultA}', '${guardianUser}', 'VERIFIED_EDUCATOR');
    `);

    await setAuthContext(adultA, 'authenticated');
    const afterApproval = await db.query<{ allowed: boolean }>(`
      SELECT public.can_post_in_conversation('${minorConvId}'::uuid, '${adultA}'::uuid) AS allowed;
    `);
    expect(afterApproval.rows[0]?.allowed).toBe(true);

    await db.exec(`
      INSERT INTO public.messages (conversation_id, sender_id, content)
      VALUES ('${minorConvId}', '${adultA}', 'Guardian-approved mentorship message');
    `);

    const msgs = await db.query<{ content: string }>(`
      SELECT content FROM public.messages WHERE conversation_id = '${minorConvId}';
    `);
    expect(msgs.rows.map((r) => r.content)).toContain('Guardian-approved mentorship message');

    await resetToSuperuser();
  });

  it('revokes EXECUTE on can_post_in_conversation from anon', async () => {
    await setAuthContext(null, 'anon');
    await expect(
      db.query(`SELECT public.can_post_in_conversation('${adultConvId}'::uuid, '${adultA}'::uuid);`)
    ).rejects.toThrow();
    await resetToSuperuser();
  });
});
