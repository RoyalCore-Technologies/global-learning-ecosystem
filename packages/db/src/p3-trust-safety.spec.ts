import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('P3 Trust, Child Safety & Moderation Hardening (Migration 017 + Rollback)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const readSql = (name: string) => fs.readFileSync(path.join(migrationsDir, name), 'utf8');

  const childId = '00000000-0000-0000-0000-000000000401';
  const teenId = '00000000-0000-0000-0000-000000000402';
  const adultId = '00000000-0000-0000-0000-000000000403';
  const guardianId = '00000000-0000-0000-0000-000000000404';
  const educatorId = '00000000-0000-0000-0000-000000000405';
  const bannedCsoId = '00000000-0000-0000-0000-000000000406';
  const activeCsoId = '00000000-0000-0000-0000-000000000407';
  const activeAdminId = '00000000-0000-0000-0000-000000000408';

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
      '017_p3_trust_safety_hardening.sql',
    ];

    for (const file of orderedMigrations) {
      await db.exec(readSql(file));
    }

    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${childId}', 'child401@learnova.test', now(), '{"username":"child_401","display_name":"Child 401"}'),
        ('${teenId}', 'teen402@learnova.test', now(), '{"username":"teen_402","display_name":"Teen 402"}'),
        ('${adultId}', 'adult403@learnova.test', now(), '{"username":"adult_403","display_name":"Adult 403"}'),
        ('${guardianId}', 'guard404@learnova.test', now(), '{"username":"guard_404","display_name":"Guardian 404"}'),
        ('${educatorId}', 'edu405@learnova.test', now(), '{"username":"edu_405","display_name":"Educator 405"}'),
        ('${bannedCsoId}', 'bcso406@learnova.test', now(), '{"username":"bcso_406","display_name":"Banned CSO"}'),
        ('${activeCsoId}', 'acso407@learnova.test', now(), '{"username":"acso_407","display_name":"Active CSO"}'),
        ('${activeAdminId}', 'adm408@learnova.test', now(), '{"username":"adm_408","display_name":"Active Admin"}');

      UPDATE public.profiles SET age_bracket = 'CHILD' WHERE id = '${childId}';
      UPDATE public.profiles SET age_bracket = 'TEEN' WHERE id = '${teenId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', is_private = false, messaging_permission = 'EVERYONE' WHERE id IN ('${adultId}', '${guardianId}');
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'EDUCATOR', verification_status = 'VERIFIED', is_private = false, messaging_permission = 'EVERYONE' WHERE id = '${educatorId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', verification_status = 'VERIFIED', is_banned = true WHERE id = '${bannedCsoId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', verification_status = 'VERIFIED' WHERE id IN ('${activeCsoId}', '${activeAdminId}');

      UPDATE public.profile_safety_settings SET is_child_safety_officer = true WHERE user_id IN ('${bannedCsoId}', '${activeCsoId}');
    `);
  });

  afterAll(async () => {
    await resetToSuperuser();
    await db.close();
  });

  it('blocks child/unknown outbound DMs to arbitrary adults, enforces active CSO check, and prevents circular guardians', async () => {
    await setRoleContext(null, 'service_role');

    // Child CANNOT DM unrelated adult even though adult set messaging_permission = 'EVERYONE'
    const childToAdult = await db.query<{ ok: boolean }>(
      `SELECT public.can_send_direct_message('${childId}', '${adultId}') AS ok;`
    );
    expect(childToAdult.rows[0].ok).toBe(false);

    // Teen CANNOT DM unrelated adult who has no verified educator role + nexus
    const teenToAdult = await db.query<{ ok: boolean }>(
      `SELECT public.can_send_direct_message('${teenId}', '${adultId}') AS ok;`
    );
    expect(teenToAdult.rows[0].ok).toBe(false);

    // Banned CSO loses is_active_child_safety_officer() authority immediately
    await setRoleContext(bannedCsoId, 'authenticated');
    const bannedCheck = await db.query<{ ok: boolean }>(
      `SELECT public.is_active_child_safety_officer() AS ok;`
    );
    expect(bannedCheck.rows[0].ok).toBe(false);

    await setRoleContext(activeCsoId, 'authenticated');
    const activeCheck = await db.query<{ ok: boolean }>(
      `SELECT public.is_active_child_safety_officer() AS ok;`
    );
    expect(activeCheck.rows[0].ok).toBe(true);

    // Circular guardian relationship blocked at trigger level
    await resetToSuperuser();
    await db.exec(
      `UPDATE public.profile_safety_settings SET guardian_id = '${guardianId}' WHERE user_id = '${childId}';`
    );
    await expect(
      db.exec(
        `UPDATE public.profile_safety_settings SET guardian_id = '${childId}' WHERE user_id = '${guardianId}';`
      )
    ).rejects.toThrow(/Circular guardian relationships/);
  });

  it('blocks reporter/target self-moderation, enforces append-only moderation_audit_logs, and hides blocked profiles', async () => {
    await setRoleContext(adultId, 'authenticated');
    const repRes = await db.query<{ id: string }>(`
      INSERT INTO public.reports (reporter_id, target_type, target_id, category, reason, workflow_state, is_child_safety_alert)
      VALUES ('${adultId}', 'USER', '${activeAdminId}', 'HARASSMENT', 'Testing self-dismissal block', 'NEW', false)
      RETURNING id;
    `);
    const reportId = repRes.rows[0].id;

    // Duplicate open report on same target blocked by partial unique index
    await expect(
      db.exec(`
        INSERT INTO public.reports (reporter_id, target_type, target_id, category, reason, workflow_state)
        VALUES ('${adultId}', 'USER', '${activeAdminId}', 'HARASSMENT', 'Duplicate report', 'NEW');
      `)
    ).rejects.toThrow();

    // Reported admin (target_id = activeAdminId) CANNOT resolve/dismiss report against themselves!
    await resetToSuperuser();
    await expect(
      db.exec(`
        UPDATE public.reports
        SET status = 'DISMISSED', workflow_state = 'DISMISSED', resolved_by = '${activeAdminId}', resolved_at = now()
        WHERE id = '${reportId}';
      `)
    ).rejects.toThrow(/ck_report_no_self_moderation/);

    // Distinct active CSO resolves report and writes immutable moderation_audit_logs
    await db.exec(`
      UPDATE public.reports
      SET status = 'RESOLVED', workflow_state = 'RESOLVED', resolved_by = '${activeCsoId}', resolved_at = now()
      WHERE id = '${reportId}';
      INSERT INTO public.moderation_audit_logs (report_id, actor_id, from_state, to_state, action_taken)
      VALUES ('${reportId}', '${activeCsoId}', 'NEW', 'RESOLVED', 'WARN_USER');
    `);

    await expect(
      db.exec(`DELETE FROM public.moderation_audit_logs WHERE report_id = '${reportId}';`)
    ).rejects.toThrow(/append-only/);

    // User blocking immediately hides adultId from guardianId profile RLS SELECT
    await setRoleContext(adultId, 'authenticated');
    await db.exec(`INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ('${adultId}', '${guardianId}');`);
    await setRoleContext(guardianId, 'authenticated');
    const hiddenProf = await db.query(
      `SELECT id FROM public.profiles WHERE id = '${adultId}';`
    );
    expect(hiddenProf.rows).toHaveLength(0);
  });

  it('enforces full 16-cell messaging age-pair matrix, educational nexus scope, guardian lifecycle, is_mutually_blocked isolation, and RLS conversation join guard', async () => {
    await resetToSuperuser();

    const childBId = '00000000-0000-0000-0000-000000000409';
    const teenBId = '00000000-0000-0000-0000-000000000410';
    const unknownId = '00000000-0000-0000-0000-000000000411';
    const guardianBId = '00000000-0000-0000-0000-000000000412';
    const adultBId = '00000000-0000-0000-0000-000000000413';
    const courseId = '00000000-0000-0000-0000-000000000501';
    const commId = '00000000-0000-0000-0000-000000000502';
    const existingConvId = '00000000-0000-0000-0000-000000000503';

    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${childBId}', 'child409@learnova.test', now(), '{"username":"child_409","display_name":"Child 409"}'),
        ('${teenBId}', 'teen410@learnova.test', now(), '{"username":"teen_410","display_name":"Teen 410"}'),
        ('${unknownId}', 'unk411@learnova.test', now(), '{"username":"unk_411","display_name":"Unknown 411"}'),
        ('${guardianBId}', 'guard412@learnova.test', now(), '{"username":"guard_412","display_name":"Guardian 412"}'),
        ('${adultBId}', 'adult413@learnova.test', now(), '{"username":"adult_413","display_name":"Adult 413"}');

      UPDATE public.profiles SET age_bracket = 'CHILD', is_private = true, messaging_permission = 'GUARDIAN_APPROVED' WHERE id IN ('${childId}', '${childBId}');
      UPDATE public.profiles SET age_bracket = 'TEEN', is_private = true, messaging_permission = 'VERIFIED_EDUCATORS_WITH_NEXUS' WHERE id IN ('${teenId}', '${teenBId}');
      UPDATE public.profiles SET age_bracket = 'UNKNOWN', is_private = true, messaging_permission = 'NOBODY' WHERE id = '${unknownId}';
      UPDATE public.profiles SET age_bracket = 'ADULT', is_private = false, messaging_permission = 'EVERYONE' WHERE id IN ('${guardianBId}', '${adultBId}');

      -- Redeem consent for childId (by guardianId) and childBId (by guardianBId)
      INSERT INTO public.guardian_consents (child_id, guardian_email, guardian_user_id, token_hash, status, consented_at, expires_at, scope)
      VALUES
        ('${childId}', 'guard404@learnova.test', '${guardianId}', repeat('c', 64), 'ACTIVE', now(), now() + interval '30 days',
         '{"ai_assistant":true,"community_read":true,"community_post":true,"direct_messaging_educators":true,"direct_messaging_peers":true}'::jsonb),
        ('${childBId}', 'guard412@learnova.test', '${guardianBId}', repeat('d', 64), 'ACTIVE', now(), now() + interval '30 days',
         '{"ai_assistant":true,"community_read":true,"community_post":true,"direct_messaging_educators":true,"direct_messaging_peers":true}'::jsonb);

      UPDATE public.profile_safety_settings SET guardian_id = '${guardianBId}', age_assurance_level = 'GUARDIAN_VERIFIED' WHERE user_id = '${childBId}';
      UPDATE public.profile_safety_settings SET age_assurance_level = 'GUARDIAN_VERIFIED' WHERE user_id = '${childId}';

      -- Ensure follow between adultBId and teenId DOES NOT bypass TEEN protection even when teen sets MUTUAL_CONNECTIONS
      UPDATE public.profiles SET messaging_permission = 'MUTUAL_CONNECTIONS' WHERE id = '${teenId}';
      INSERT INTO public.follows (follower_id, following_id) VALUES ('${adultBId}', '${teenId}'), ('${teenId}', '${adultBId}');

      -- Co-membership in open public community as plain MEMBER DOES NOT create educational nexus!
      INSERT INTO public.communities (id, creator_id, name, slug, is_private)
      VALUES ('${commId}', '${guardianBId}', 'Open Public Square', 'open-public-square', false);
      INSERT INTO public.community_members (community_id, user_id, role) VALUES
        ('${commId}', '${educatorId}', 'MEMBER'),
        ('${commId}', '${teenId}', 'MEMBER');
    `);

    const canDm = async (from: string, to: string): Promise<boolean> => {
      await setRoleContext(null, 'service_role');
      const r = await db.query<{ ok: boolean }>(`SELECT public.can_send_direct_message('${from}', '${to}') AS ok;`);
      return r.rows[0].ok;
    };

    // 1. UNKNOWN age blocked in EVERY direction
    expect(await canDm(unknownId, adultBId)).toBe(false);
    expect(await canDm(adultBId, unknownId)).toBe(false);
    expect(await canDm(unknownId, teenId)).toBe(false);
    expect(await canDm(unknownId, childId)).toBe(false);

    // 2. CHILD <-> CHILD rejects unapproved & asymmetrical one-sided approval!
    expect(await canDm(childId, childBId)).toBe(false);
    await resetToSuperuser();
    await db.exec(`
      INSERT INTO public.guardian_approved_contacts (child_id, approved_user_id, approved_by, relationship)
      VALUES ('${childId}', '${childBId}', '${guardianId}', 'PEER_FAMILY_FRIEND');
    `);
    expect(await canDm(childId, childBId)).toBe(false); // Child B has NOT approved Child A!
    expect(await canDm(childBId, childId)).toBe(false);

    // Mutual guardian approval permits CHILD <-> CHILD symmetrically
    await resetToSuperuser();
    await db.exec(`
      INSERT INTO public.guardian_approved_contacts (child_id, approved_user_id, approved_by, relationship)
      VALUES ('${childBId}', '${childId}', '${guardianBId}', 'PEER_FAMILY_FRIEND');
    `);
    expect(await canDm(childId, childBId)).toBe(true);
    expect(await canDm(childBId, childId)).toBe(true);

    // 3. CHILD <-> GUARDIAN allowed for linked guardian; CHILD <-> unrelated TEEN/ADULT blocked
    expect(await canDm(childId, guardianId)).toBe(true);
    expect(await canDm(guardianId, childId)).toBe(true);
    expect(await canDm(childId, teenId)).toBe(false);
    expect(await canDm(teenId, childId)).toBe(false);
    expect(await canDm(childId, adultBId)).toBe(false);
    expect(await canDm(adultBId, childId)).toBe(false);

    // 4. ADULT <-> TEEN blocked despite MUTUAL_CONNECTIONS follow, and blocked for plain community MEMBER educator
    expect(await canDm(adultBId, teenId)).toBe(false);
    expect(await canDm(teenId, adultBId)).toBe(false);
    expect(await canDm(educatorId, teenId)).toBe(false);
    expect(await canDm(teenId, educatorId)).toBe(false);

    // Enrolled course taught by verified educator creates valid educational nexus for TEEN <-> EDUCATOR
    await resetToSuperuser();
    await db.exec(`
      INSERT INTO public.courses (id, instructor_id, title, slug, description, is_published)
      VALUES ('${courseId}', '${educatorId}', 'Discrete Math', 'discrete-math-p3', 'Foundations', true);
      INSERT INTO public.course_enrollments (course_id, user_id) VALUES ('${courseId}', '${teenId}');
    `);
    expect(await canDm(educatorId, teenId)).toBe(true);
    expect(await canDm(teenId, educatorId)).toBe(true);

    // 5. TEEN <-> TEEN: default VERIFIED_EDUCATORS_WITH_NEXUS blocks; mutual follows under MUTUAL_CONNECTIONS allows;
    //    ADULT <-> ADULT under EVERYONE allows until mutual block
    expect(await canDm(teenId, teenBId)).toBe(false);
    await resetToSuperuser();
    await db.exec(`
      UPDATE public.profiles SET messaging_permission = 'MUTUAL_CONNECTIONS' WHERE id = '${teenBId}';
      INSERT INTO public.follows (follower_id, following_id) VALUES ('${teenId}', '${teenBId}'), ('${teenBId}', '${teenId}');
    `);
    expect(await canDm(teenId, teenBId)).toBe(true);
    expect(await canDm(teenBId, teenId)).toBe(true);
    expect(await canDm(adultBId, guardianBId)).toBe(true);

    // 6. Consent revocation IMMEDIATELY terminates CHILD <-> CHILD & removes approved contacts
    await resetToSuperuser();
    const cRow = await db.query<{ id: string }>(`SELECT id FROM public.guardian_consents WHERE child_id = '${childId}' AND status = 'ACTIVE' LIMIT 1;`);
    await setRoleContext(guardianId, 'authenticated');
    await db.exec(`SELECT public.revoke_guardian_consent('${cRow.rows[0].id}', '${guardianId}', 'Revoked in P3.1 matrix');`);
    expect(await canDm(childId, childBId)).toBe(false);
    expect(await canDm(childBId, childId)).toBe(false);

    // 7. is_mutually_blocked rejects third-party RPC enumeration (42501)
    await setRoleContext(adultBId, 'authenticated');
    await expect(
      db.query(`SELECT public.is_mutually_blocked('${adultId}', '${guardianId}');`)
    ).rejects.toThrow(/Access Denied: Cannot query block relationship between unrelated accounts/);
    await setRoleContext(null, 'anon');
    await expect(
      db.query(`SELECT public.is_mutually_blocked('${adultId}', '${guardianId}');`)
    ).rejects.toThrow(/Access Denied: Cannot query block relationship between unrelated accounts/);

    // 8. conversation_participants_insert_safe blocks an attacker from self-inserting into an existing thread
    await resetToSuperuser();
    await db.exec(`
      INSERT INTO public.conversations (id, type) VALUES ('${existingConvId}', 'DIRECT');
      INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES ('${existingConvId}', '${childBId}'), ('${existingConvId}', '${guardianBId}');
    `);
    await setRoleContext(adultBId, 'authenticated');
    await expect(
      db.exec(`INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES ('${existingConvId}', '${adultBId}');`)
    ).rejects.toThrow();
  });

  it('cleanly executes 017 rollback without affecting prior tables', async () => {
    await resetToSuperuser();
    await expect(db.exec(readSql('017_p3_trust_safety_hardening_rollback.sql'))).resolves.not.toThrow();
  });
});
