import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Learnova Global Localization & Multilingual Foundation (012 Migration & PGlite)', () => {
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
  const rollback012 = fs.readFileSync(path.join(migrationsDir, '012_global_localization_rollback.sql'), 'utf8');

  // Test User UUIDs
  const studentUserId = '00000000-0000-0000-0000-000000000001';
  const instructorUserId = '00000000-0000-0000-0000-000000000002';
  const otherUserId = '00000000-0000-0000-0000-000000000003';

  const setAuthContext = async (userId: string | null, role: 'authenticated' | 'anon' | 'service_role' = 'authenticated') => {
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

    // 2. Execute Migrations 001 through 012 in sequence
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

    // Standard Supabase grants: RLS governs actual row-level access
    await db.exec(`
      GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
      GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
      GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
      GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
    `);

    // 3. Seed Base Test Profiles
    await db.exec(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES
        ('${studentUserId}', 'student@learnova.test', '{"username": "scholar_student", "display_name": "Student Scholar", "role": "STUDENT"}'),
        ('${instructorUserId}', 'instructor@learnova.test', '{"username": "prof_turing", "display_name": "Prof Alan Turing", "role": "EDUCATOR"}'),
        ('${otherUserId}', 'other@learnova.test', '{"username": "scholar_other", "display_name": "Other Scholar", "role": "STUDENT"}')
      ON CONFLICT (id) DO NOTHING;

      -- Upgrade instructor role in profiles
      UPDATE public.profiles SET role = 'EDUCATOR' WHERE id = '${instructorUserId}';
    `);
  });

  // ============================================================================
  // 1. Profile Preferred UI Language & Constraints
  // ============================================================================
  it('defaults preferred_language to "en" for existing and newly created profiles', async () => {
    await resetToSuperuser();
    const res = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${studentUserId}';`
    );
    expect(res.rows[0].preferred_language).toBe('en');
  });

  it('allows updating preferred_language to supported BCP 47 language codes', async () => {
    await setAuthContext(studentUserId);

    // Update to Spanish
    await db.query(`UPDATE public.profiles SET preferred_language = 'es' WHERE id = '${studentUserId}';`);
    let res = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${studentUserId}';`
    );
    expect(res.rows[0].preferred_language).toBe('es');

    // Update to Arabic (RTL)
    await db.query(`UPDATE public.profiles SET preferred_language = 'ar' WHERE id = '${studentUserId}';`);
    res = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${studentUserId}';`
    );
    expect(res.rows[0].preferred_language).toBe('ar');

    // Update to regional BCP 47 tag (pt-BR)
    await db.query(`UPDATE public.profiles SET preferred_language = 'pt-BR' WHERE id = '${studentUserId}';`);
    res = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${studentUserId}';`
    );
    expect(res.rows[0].preferred_language).toBe('pt-BR');
  });

  it('rejects invalid language tags with ck_profiles_preferred_language constraint', async () => {
    await setAuthContext(studentUserId);

    // Number tag
    await expect(
      db.query(`UPDATE public.profiles SET preferred_language = '123' WHERE id = '${studentUserId}';`)
    ).rejects.toThrow(/ck_profiles_preferred_language/);

    // Special characters
    await expect(
      db.query(`UPDATE public.profiles SET preferred_language = 'es_ES!' WHERE id = '${studentUserId}';`)
    ).rejects.toThrow(/ck_profiles_preferred_language/);

    // Empty string
    await expect(
      db.query(`UPDATE public.profiles SET preferred_language = '' WHERE id = '${studentUserId}';`)
    ).rejects.toThrow(/ck_profiles_preferred_language/);
  });

  // ============================================================================
  // 2. Automated Onboarding (handle_new_user trigger) Language Handling
  // ============================================================================
  it('handle_new_user trigger populates preferred_language from signup metadata with fallback', async () => {
    await resetToSuperuser();
    const arabicNewUserId = '00000000-0000-0000-0000-000000000077';
    const fallbackNewUserId = '00000000-0000-0000-0000-000000000088';

    // 1. User signs up requesting Arabic
    await db.exec(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES ('${arabicNewUserId}', 'ibn_hayyan@learnova.test', '{"username": "hayyan", "display_name": "Jabir", "preferred_language": "ar"}');
    `);

    const arProfile = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${arabicNewUserId}';`
    );
    expect(arProfile.rows[0].preferred_language).toBe('ar');

    // 2. User signs up with invalid or missing language metadata -> falls back to 'en'
    await db.exec(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES ('${fallbackNewUserId}', 'new_user@learnova.test', '{"username": "fallback_usr", "display_name": "Fallback User", "preferred_language": "invalid-$$$"}');
    `);

    const fbProfile = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${fallbackNewUserId}';`
    );
    expect(fbProfile.rows[0].preferred_language).toBe('en');
  });

  // ============================================================================
  // 3. Courses Content Language & Decoupling from UI Language
  // ============================================================================
  it('courses default language to "en" and enforce ck_courses_language check constraint', async () => {
    await resetToSuperuser();
    const courseId = '00000000-0000-0000-0000-000000010001';

    // Insert course without specifying language -> defaults to 'en'
    await db.query(`
      INSERT INTO public.courses (id, instructor_id, title, slug, description, level, tier)
      VALUES ('${courseId}', '${instructorUserId}', 'Distributed Systems Principles', 'dist-sys-principles-p4', 'Deep dive into consensus.', 'ADVANCED', 'FREE');
    `);

    const courseRes = await db.query<{ language: string }>(
      `SELECT language FROM public.courses WHERE id = '${courseId}';`
    );
    expect(courseRes.rows[0].language).toBe('en');

    // Update to Spanish course
    await db.query(`UPDATE public.courses SET language = 'es' WHERE id = '${courseId}';`);
    const esRes = await db.query<{ language: string }>(
      `SELECT language FROM public.courses WHERE id = '${courseId}';`
    );
    expect(esRes.rows[0].language).toBe('es');

    // Reject invalid language
    await expect(
      db.query(`UPDATE public.courses SET language = 'INVALID_LANG!' WHERE id = '${courseId}';`)
    ).rejects.toThrow(/ck_courses_language/);
  });

  it('guarantees complete decoupling: user with UI language "es" can discover and enroll in course with language "en"', async () => {
    await resetToSuperuser();
    const enCourseId = '00000000-0000-0000-0000-000000010002';
    await db.query(`
      INSERT INTO public.courses (id, instructor_id, title, slug, description, level, tier, language, is_published)
      VALUES ('${enCourseId}', '${instructorUserId}', 'Formal Invariants & Proofs', 'formal-invariants-proofs-p4', 'Mathematical verification.', 'ADVANCED', 'FREE', 'en', true);
    `);

    // Set user UI language to Spanish
    await setAuthContext(studentUserId);
    await db.query(`UPDATE public.profiles SET preferred_language = 'es' WHERE id = '${studentUserId}';`);

    // Student queries published English course
    const catalogRes = await db.query<{ id: string; language: string; title: string }>(
      `SELECT id, language, title FROM public.courses WHERE id = '${enCourseId}' AND is_published = true;`
    );
    expect(catalogRes.rows.length).toBe(1);
    expect(catalogRes.rows[0].language).toBe('en');

    // Student enrolls in English course without conflict
    await db.query(`
      INSERT INTO public.course_enrollments (user_id, course_id)
      VALUES ('${studentUserId}', '${enCourseId}');
    `);

    const enrollRes = await db.query<{ course_id: string }>(
      `SELECT course_id FROM public.course_enrollments WHERE user_id = '${studentUserId}' AND course_id = '${enCourseId}';`
    );
    expect(enrollRes.rows.length).toBe(1);
  });

  // ============================================================================
  // 4. Notifications Localization Template Metadata
  // ============================================================================
  it('supports template_key and template_params while retaining fallback title and body', async () => {
    await resetToSuperuser();
    const notifRes = await db.query<{ id: string; template_key: string; template_params: any; title: string }>(`
      INSERT INTO public.notifications (
        recipient_id,
        actor_id,
        type,
        title,
        body,
        template_key,
        template_params
      ) VALUES (
        '${studentUserId}',
        '${instructorUserId}',
        'NEW_COMMENT',
        'New response to your knowledge post',
        'Prof Alan Turing commented on your post',
        'notification.new_comment_post',
        '{"actor_name": "Prof Alan Turing", "post_title": "Distributed State"}'::jsonb
      ) RETURNING id, template_key, template_params, title;
    `);

    expect(notifRes.rows.length).toBe(1);
    expect(notifRes.rows[0].template_key).toBe('notification.new_comment_post');
    expect(notifRes.rows[0].template_params.actor_name).toBe('Prof Alan Turing');
    expect(notifRes.rows[0].title).toBe('New response to your knowledge post');

    // Legacy notification without template_key still succeeds
    const legacyRes = await db.query<{ id: string; template_key: string | null }>(`
      INSERT INTO public.notifications (
        recipient_id,
        actor_id,
        type,
        title,
        body
      ) VALUES (
        '${studentUserId}',
        '${instructorUserId}',
        'NEW_COMMENT',
        'Legacy alert title',
        'Legacy alert body'
      ) RETURNING id, template_key;
    `);
    expect(legacyRes.rows[0].template_key).toBeNull();
  });

  // ============================================================================
  // 5. RLS Preservation
  // ============================================================================
  it('RLS prevents unauthorized users from modifying another user preferred_language', async () => {
    // Authenticated as otherUserId
    await setAuthContext(otherUserId);

    // Attempt to tamper with studentUserId's language preference
    await db.query(`UPDATE public.profiles SET preferred_language = 'de' WHERE id = '${studentUserId}';`);

    // Verify studentUserId's language was NOT modified (RLS silently filtered or rejected)
    await resetToSuperuser();
    const checkRes = await db.query<{ preferred_language: string }>(
      `SELECT preferred_language FROM public.profiles WHERE id = '${studentUserId}';`
    );
    expect(checkRes.rows[0].preferred_language).toBe('es'); // remains unchanged
  });

  // ============================================================================
  // 6. Rollback Verification
  // ============================================================================
  it('executes 012_global_localization_rollback.sql cleanly and restores previous schema state', async () => {
    await resetToSuperuser();

    // Execute rollback script
    await db.exec(rollback012);

    // Verify columns no longer exist
    const profilesCols = await db.query<{ column_name: string }>(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'preferred_language';
    `);
    expect(profilesCols.rows.length).toBe(0);

    const coursesCols = await db.query<{ column_name: string }>(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'courses' AND column_name = 'language';
    `);
    expect(coursesCols.rows.length).toBe(0);

    const notifCols = await db.query<{ column_name: string }>(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'template_key';
    `);
    expect(notifCols.rows.length).toBe(0);

    // Re-apply migration 012 to leave database state in valid final version
    await db.exec(migration012);
  });
});
