import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Learnova Child Safety, Age-Appropriate Design & Privacy (011 Migration & RLS)', () => {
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
  const rollback011 = fs.readFileSync(path.join(migrationsDir, '011_child_safety_and_privacy_rollback.sql'), 'utf8');

  // Test User UUIDs
  const childUserId = '00000000-0000-0000-0000-000000000001';
  const guardianUserId = '00000000-0000-0000-0000-000000000002';
  const educatorUserId = '00000000-0000-0000-0000-000000000003';
  const peerUserId = '00000000-0000-0000-0000-000000000004';
  const adminUserId = '00000000-0000-0000-0000-000000000099';
  const safetyOfficerId = '00000000-0000-0000-0000-000000000088';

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

    // 2. Apply Migrations 001 through 011 in sequence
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
  });

  it('provisions baseline users across auth.users and public.profiles', async () => {
    await resetToSuperuser();
    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${childUserId}', 'child@learnova.test', now(), '{"username": "child_scholar", "display_name": "Young Scholar"}'),
        ('${guardianUserId}', 'parent@learnova.test', now(), '{"username": "guardian_user", "display_name": "Responsible Guardian"}'),
        ('${educatorUserId}', 'prof@learnova.test', now(), '{"username": "educator_dr", "display_name": "Dr. Professor"}'),
        ('${peerUserId}', 'peer@learnova.test', now(), '{"username": "peer_learner", "display_name": "Peer Learner"}'),
        ('${adminUserId}', 'admin@learnova.test', now(), '{"username": "sys_admin", "display_name": "System Admin"}'),
        ('${safetyOfficerId}', 'safety@learnova.test', now(), '{"username": "safety_officer", "display_name": "Safety Officer"}')
      ON CONFLICT (id) DO NOTHING;

      -- Elevate educator and admin roles safely via superuser
      UPDATE public.profiles SET role = 'EDUCATOR', verification_status = 'VERIFIED' WHERE id = '${educatorUserId}';
      UPDATE public.profiles SET role = 'ADMIN', verification_status = 'VERIFIED' WHERE id = '${adminUserId}';
      UPDATE public.profile_safety_settings SET is_child_safety_officer = true WHERE user_id = '${safetyOfficerId}';
    `);

    const profiles = await db.query<{ id: string; age_bracket: string; is_private: boolean; messaging_permission: string }>(
      `SELECT id, age_bracket, is_private, messaging_permission FROM public.profiles WHERE id = '${childUserId}';`
    );
    expect(profiles.rows.length).toBe(1);
    expect(profiles.rows[0].age_bracket).toBe('UNKNOWN');
    expect(profiles.rows[0].is_private).toBe(true);
    expect(profiles.rows[0].messaging_permission).toBe('NOBODY');

    const safety = await db.query<{ user_id: string }>(
      `SELECT user_id FROM public.profile_safety_settings WHERE user_id = '${childUserId}';`
    );
    expect(safety.rows.length).toBe(1);
  });

  // ============================================================================
  // SEC-01: ck_guardian_not_self Constraint
  // ============================================================================
  it('SEC-01: ck_guardian_not_self constraint blocks user from being their own guardian', async () => {
    await resetToSuperuser();
    await expect(
      db.query(`UPDATE public.profile_safety_settings SET guardian_id = '${childUserId}' WHERE user_id = '${childUserId}';`)
    ).rejects.toThrow(/ck_guardian_not_self/);
  });

  // ============================================================================
  // SEC-02: ck_consent_not_self Constraint
  // ============================================================================
  it('SEC-02: ck_consent_not_self constraint blocks child from being their own consenting guardian', async () => {
    await resetToSuperuser();
    const tokenHash = 'a'.repeat(64);
    await expect(
      db.query(`
        INSERT INTO public.guardian_consents (child_id, guardian_email, guardian_user_id, token_hash, expires_at)
        VALUES ('${childUserId}', 'child@learnova.test', '${childUserId}', '${tokenHash}', now() + interval '2 days');
      `)
    ).rejects.toThrow(/ck_consent_not_self/);
  });

  // ============================================================================
  // SEC-03: Confirmed Email Identity Match in Token Redemption
  // ============================================================================
  it('SEC-03: redeem_guardian_consent_token rejects self-consent, unconfirmed emails, and mismatched emails', async () => {
    await resetToSuperuser();
    const tokenHash = 'b'.repeat(64);
    await db.query(`
      INSERT INTO public.guardian_consents (child_id, guardian_email, token_hash, expires_at)
      VALUES ('${childUserId}', 'parent@learnova.test', '${tokenHash}', now() + interval '2 days');
    `);

    // A: Attempt self-consent by child
    await setAuthContext(childUserId);
    await expect(
      db.query(`SELECT * FROM public.redeem_guardian_consent_token('${tokenHash}', '${childUserId}');`)
    ).rejects.toThrow(/Security Violation: Minor cannot serve as their own guardian/);

    // B: Attempt redemption with mismatched authenticated email
    await setAuthContext(peerUserId);
    await expect(
      db.query(`SELECT * FROM public.redeem_guardian_consent_token('${tokenHash}', '${peerUserId}');`)
    ).rejects.toThrow(/Access Denied: Authenticated account email does not match consent token email/);

    // C: Valid redemption with confirmed matching email
    await setAuthContext(guardianUserId);
    const redeemRes = await db.query<{ consent_id: string; child_id: string; guardian_email: string }>(
      `SELECT * FROM public.redeem_guardian_consent_token('${tokenHash}', '${guardianUserId}');`
    );
    expect(redeemRes.rows.length).toBe(1);
    expect(redeemRes.rows[0].child_id).toBe(childUserId);
    expect(redeemRes.rows[0].guardian_email).toBe('parent@learnova.test');

    // Confirm safety settings row was updated atomically
    await resetToSuperuser();
    const safetyRes = await db.query<{ guardian_id: string; age_assurance_level: string }>(
      `SELECT guardian_id, age_assurance_level FROM public.profile_safety_settings WHERE user_id = '${childUserId}';`
    );
    expect(safetyRes.rows[0].guardian_id).toBe(guardianUserId);
    expect(safetyRes.rows[0].age_assurance_level).toBe('GUARDIAN_VERIFIED');

    // D: Replay attempt with same token throws 22000
    await setAuthContext(guardianUserId);
    await expect(
      db.query(`SELECT * FROM public.redeem_guardian_consent_token('${tokenHash}', '${guardianUserId}');`)
    ).rejects.toThrow(/Invalid, expired, or previously redeemed consent token/);
  });

  // ============================================================================
  // SEC-04: Complete Guardian Revocation Cascade
  // ============================================================================
  it('SEC-04: revoke_guardian_consent clears guardian_id and resets assurance in profile_safety_settings', async () => {
    await resetToSuperuser();
    const consentRes = await db.query<{ id: string }>(
      `SELECT id FROM public.guardian_consents WHERE child_id = '${childUserId}' AND status = 'ACTIVE' LIMIT 1;`
    );
    const consentId = consentRes.rows[0].id;

    // Guardian revokes consent
    await setAuthContext(guardianUserId);
    const revokeRes = await db.query<boolean>(
      `SELECT public.revoke_guardian_consent('${consentId}', '${guardianUserId}', 'Revoked by parent request');`
    );
    expect(revokeRes.rows.length).toBe(1);

    // Verify guardian_id is severed to NULL and assurance reset to NONE
    await resetToSuperuser();
    const safetyRes = await db.query<{ guardian_id: string | null; age_assurance_level: string }>(
      `SELECT guardian_id, age_assurance_level FROM public.profile_safety_settings WHERE user_id = '${childUserId}';`
    );
    expect(safetyRes.rows[0].guardian_id).toBeNull();
    expect(safetyRes.rows[0].age_assurance_level).toBe('NONE');

    // Verify minor permissions locked to NOBODY and is_private = true
    const profileRes = await db.query<{ is_private: boolean; messaging_permission: string }>(
      `SELECT is_private, messaging_permission FROM public.profiles WHERE id = '${childUserId}';`
    );
    expect(profileRes.rows[0].is_private).toBe(true);
    expect(profileRes.rows[0].messaging_permission).toBe('NOBODY');
  });

  // ============================================================================
  // SEC-05: Safety Settings Tampering Guard on INSERT and UPDATE
  // ============================================================================
  it('SEC-05: prevent_safety_settings_tampering intercepts both INSERT and UPDATE operations', async () => {
    // A: Authenticated user attempting direct UPDATE to assign child safety officer
    await setAuthContext(peerUserId);
    await expect(
      db.query(`UPDATE public.profile_safety_settings SET is_child_safety_officer = true WHERE user_id = '${peerUserId}';`)
    ).rejects.toThrow(/permission denied for table profile_safety_settings|Access Denied: Cannot modify child safety officer designation/);

    // B: Authenticated user attempting direct UPDATE to elevate age_assurance_level
    await expect(
      db.query(`UPDATE public.profile_safety_settings SET age_assurance_level = 'GUARDIAN_VERIFIED' WHERE user_id = '${peerUserId}';`)
    ).rejects.toThrow(/permission denied for table profile_safety_settings|Access Denied: Cannot modify age_assurance_level directly/);

    // C: Authenticated user attempting direct INSERT with elevated privileges
    const fakeId = '00000000-0000-0000-0000-000000000077';
    await expect(
      db.query(`
        INSERT INTO public.profile_safety_settings (user_id, is_child_safety_officer)
        VALUES ('${fakeId}', true);
      `)
    ).rejects.toThrow(/permission denied for table profile_safety_settings|Access Denied: Cannot self-assign child safety officer role/);
  });

  // ============================================================================
  // SEC-06: AI Constraint Upgrade for UNKNOWN Support
  // ============================================================================
  it('SEC-06: ai_sessions_age_group_check constraint accepts UNKNOWN without crashing', async () => {
    await resetToSuperuser();
    const sessionRes = await db.query<{ id: string }>(`
      INSERT INTO public.ai_learning_sessions (user_id, age_group, language)
      VALUES ('${childUserId}', 'UNKNOWN', 'en')
      RETURNING id;
    `);
    expect(sessionRes.rows.length).toBe(1);
    expect(sessionRes.rows[0].id).toBeDefined();
  });

  // ============================================================================
  // SEC-07: Anonymizing Privacy Tombstone Handling ON DELETE RESTRICT
  // ============================================================================
  it('SEC-07: execute_user_privacy_tombstone anonymizes creators without ON DELETE RESTRICT crashes', async () => {
    await resetToSuperuser();
    // 1. Create a course authored by educator
    const courseRes = await db.query<{ id: string }>(`
      INSERT INTO public.courses (title, slug, description, instructor_id, is_published)
      VALUES ('Distributed Consensus', 'distributed-consensus', 'Advanced Raft & Paxos', '${educatorUserId}', true)
      RETURNING id;
    `);
    const courseId = courseRes.rows[0].id;

    // 2. Enroll student in the course
    await db.query(`
      INSERT INTO public.course_enrollments (course_id, user_id)
      VALUES ('${courseId}', '${peerUserId}');
    `);

    // 3. Execute privacy tombstone on educator
    const tombstoneRes = await db.query<boolean>(`
      SELECT public.execute_user_privacy_tombstone('${educatorUserId}');
    `);
    expect(tombstoneRes.rows.length).toBe(1);

    // 4. Verify educator profile is anonymized and tombstoned, but row remains intact for course integrity
    const profRes = await db.query<{ display_name: string; is_tombstoned: boolean; bio: string | null }>(
      `SELECT display_name, is_tombstoned, bio FROM public.profiles WHERE id = '${educatorUserId}';`
    );
    expect(profRes.rows[0].display_name).toContain('Deleted Scholar');
    expect(profRes.rows[0].is_tombstoned).toBe(true);
    expect(profRes.rows[0].bio).toBeNull();

    // 5. Verify course still exists and student enrollment is preserved
    const checkCourse = await db.query<{ id: string }>(`SELECT id FROM public.courses WHERE id = '${courseId}';`);
    expect(checkCourse.rows.length).toBe(1);
  });

  // ============================================================================
  // SEC-08: can_send_direct_message Rejection of Anonymous & Third-Party Probers
  // ============================================================================
  it('SEC-08: can_send_direct_message rejects anonymous callers, third-party probers, but permits service-role', async () => {
    // A: Anonymous caller probing relationship
    await setAuthContext(null, 'anon');
    const anonProbe = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${peerUserId}', '${childUserId}');`
    );
    expect(anonProbe.rows[0].can_send_direct_message).toBe(false);

    // B: Third-party authenticated prober
    await setAuthContext(peerUserId);
    const thirdPartyProbe = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${guardianUserId}', '${childUserId}');`
    );
    expect(thirdPartyProbe.rows[0].can_send_direct_message).toBe(false);

    // C: Service-role caller has authoritative evaluation
    await setAuthContext(null, 'service_role');
    const serviceProbe = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${peerUserId}', '${childUserId}');`
    );
    expect(typeof serviceProbe.rows[0].can_send_direct_message).toBe('boolean');
  });

  // ============================================================================
  // SEC-09A & SEC-09B: Permissive Profile Policy Removal & Block Deduplication
  // ============================================================================
  it('SEC-09A & SEC-09B: profiles_select_public is dropped and user_blocks policies are deduplicated', async () => {
    await resetToSuperuser();
    // SEC-09A: profiles_select_public must not exist
    const profilePolicies = await db.query<{ policyname: string }>(
      `SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles';`
    );
    const profilePolicyNames = profilePolicies.rows.map((p) => p.policyname);
    expect(profilePolicyNames).not.toContain('profiles_select_public');
    expect(profilePolicyNames).toContain('profiles_select_privacy_aware');

    // SEC-09B: user_blocks must have exactly 1 consolidated policy
    const blockPolicies = await db.query<{ policyname: string }>(
      `SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_blocks';`
    );
    expect(blockPolicies.rows.length).toBe(1);
    expect(blockPolicies.rows[0].policyname).toBe('user_blocks_manage_own');
  });

  // ============================================================================
  // SEC-10: calculate_conservative_age Clamped Upper Bound
  // ============================================================================
  it('SEC-10: calculate_conservative_age clamps upper bound and rejects future dates', async () => {
    await resetToSuperuser();
    // Valid historic birth year
    const ageRes = await db.query<{ calculate_conservative_age: number }>(
      `SELECT public.calculate_conservative_age('2010-06');`
    );
    expect(ageRes.rows[0].calculate_conservative_age).toBeGreaterThanOrEqual(15);

    // Future birth year fails closed to NULL
    const futureAge = await db.query<{ calculate_conservative_age: number | null }>(
      `SELECT public.calculate_conservative_age('2050-01');`
    );
    expect(futureAge.rows[0].calculate_conservative_age).toBeNull();
  });

  // ============================================================================
  // SEC-FIND-01: Table-Level Grant Boundaries for profile_safety_settings
  // ============================================================================
  it('SEC-FIND-01: enforces least-privilege grants; denies direct updates while permitting SECURITY DEFINER RPCs', async () => {
    await resetToSuperuser();
    await setAuthContext(peerUserId);

    // Direct UPDATE on profile_safety_settings by authenticated user must be denied at table grant level
    await expect(
      db.query(`UPDATE public.profile_safety_settings SET is_child_safety_officer = true WHERE user_id = '${peerUserId}';`)
    ).rejects.toThrow(/permission denied for table profile_safety_settings/);

    // Direct INSERT on profile_safety_settings by authenticated user must be denied
    await expect(
      db.query(`INSERT INTO public.profile_safety_settings (user_id) VALUES ('${peerUserId}');`)
    ).rejects.toThrow(/permission denied for table profile_safety_settings/);

    // Direct DELETE on profile_safety_settings by authenticated user must be denied
    await expect(
      db.query(`DELETE FROM public.profile_safety_settings WHERE user_id = '${peerUserId}';`)
    ).rejects.toThrow(/permission denied for table profile_safety_settings/);

    // Authenticated user can still read their own settings via RLS
    const ownSettings = await db.query<{ user_id: string; is_child_safety_officer: boolean }>(
      `SELECT user_id, is_child_safety_officer FROM public.profile_safety_settings WHERE user_id = '${peerUserId}';`
    );
    expect(ownSettings.rows.length).toBe(1);
    expect(ownSettings.rows[0].is_child_safety_officer).toBe(false);
  });

  // ============================================================================
  // SEC-FIND-02: Comprehensive Adversarial Probing & Role Verification
  // ============================================================================
  it('SEC-FIND-02: enforces strict caller verification in can_send_direct_message across all 7 adversarial scenarios', async () => {
    await resetToSuperuser();
    // Setup two adults with messaging permission EVERYONE
    await db.query(`UPDATE public.profiles SET age_bracket = 'ADULT', messaging_permission = 'EVERYONE' WHERE id IN ('${educatorUserId}', '${peerUserId}');`);

    // Scenario 1: Authenticated Sender
    await setAuthContext(educatorUserId);
    const senderRes = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${educatorUserId}', '${peerUserId}');`
    );
    expect(senderRes.rows[0].can_send_direct_message).toBe(true);

    // Scenario 2: Authenticated Recipient
    await setAuthContext(peerUserId);
    const recipientRes = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${educatorUserId}', '${peerUserId}');`
    );
    expect(recipientRes.rows[0].can_send_direct_message).toBe(true);

    // Scenario 3: Unrelated Authenticated Third Party (Attacker)
    await setAuthContext(childUserId);
    const thirdPartyRes = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${educatorUserId}', '${peerUserId}');`
    );
    expect(thirdPartyRes.rows[0].can_send_direct_message).toBe(false);

    // Scenario 4: Anonymous Caller (Fails closed to false)
    await setAuthContext(null, 'anon');
    const anonRes = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${educatorUserId}', '${peerUserId}');`
    );
    expect(anonRes.rows[0].can_send_direct_message).toBe(false);

    // Scenario 5: Legitimate Platform Administrator
    await resetToSuperuser();
    await setAuthContext(adminUserId);
    const adminRes = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${educatorUserId}', '${peerUserId}');`
    );
    expect(adminRes.rows[0].can_send_direct_message).toBe(true);

    // Scenario 6: Legitimate Service-Role Backend Execution via Internal RPC
    await resetToSuperuser();
    await db.exec(`SET ROLE service_role;`);
    const serviceRes = await db.query<{ can_send_direct_message_internal: boolean }>(
      `SELECT public.can_send_direct_message_internal('${educatorUserId}', '${peerUserId}');`
    );
    expect(serviceRes.rows[0].can_send_direct_message_internal).toBe(true);

    // Scenario 7A: Attacker attempts to call can_send_direct_message_internal directly
    await resetToSuperuser();
    await setAuthContext(childUserId);
    await expect(
      db.query(`SELECT public.can_send_direct_message_internal('${educatorUserId}', '${peerUserId}');`)
    ).rejects.toThrow(/permission denied for function can_send_direct_message_internal/);

    // Scenario 7B: Attacker attempts to spoof GUC claims in can_send_direct_message
    await db.exec(`SET request.jwt.claims = '{"sub": "${childUserId}", "role": "service_role"}';`);
    const spoofedProbe = await db.query<{ can_send_direct_message: boolean }>(
      `SELECT public.can_send_direct_message('${educatorUserId}', '${peerUserId}');`
    );
    expect(spoofedProbe.rows[0].can_send_direct_message).toBe(false);
  });

  // ============================================================================
  // SEC-FIND-03: Anonymous Profile Query Safety without Function Execution Error
  // ============================================================================
  it('SEC-FIND-03: anonymous visitors query public profiles safely without function permission errors', async () => {
    await resetToSuperuser();
    await db.query(`UPDATE public.profiles SET age_bracket = 'ADULT', is_private = false WHERE id = '${adminUserId}';`);
    await setAuthContext(null, 'anon');

    // Unauthenticated visitor queries public profiles (must not crash on is_platform_admin)
    const publicAdultProfiles = await db.query<{ id: string; age_bracket: string }>(
      `SELECT id, age_bracket FROM public.profiles WHERE is_private = false AND age_bracket = 'ADULT';`
    );
    expect(publicAdultProfiles.rows.length).toBeGreaterThan(0);

    // Minor child profile must be completely invisible to anonymous visitor
    const minorProfile = await db.query<{ id: string }>(
      `SELECT id FROM public.profiles WHERE id = '${childUserId}';`
    );
    expect(minorProfile.rows.length).toBe(0);
  });

  // ============================================================================
  // SEC-FIND-04 & SEC-FIND-06: Message Moderation Target & Tombstone Update Protection
  // ============================================================================
  it('SEC-FIND-04 & SEC-FIND-06: message report creation, evidence retention, and tombstone update block', async () => {
    await resetToSuperuser();
    // 1. Create a conversation and messages
    const convRes = await db.query<{ id: string }>(`
      INSERT INTO public.conversations (type, title) VALUES ('DIRECT', 'Security Incident') RETURNING id;
    `);
    const convId = convRes.rows[0].id;
    await db.query(`
      INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES
        ('${convId}', '${peerUserId}'), ('${convId}', '${educatorUserId}');
    `);

    // Flagged evidence message
    const msgFlaggedRes = await db.query<{ id: string }>(`
      INSERT INTO public.messages (conversation_id, sender_id, content)
      VALUES ('${convId}', '${peerUserId}', 'Crucial safety evidence of illicit contact')
      RETURNING id;
    `);
    const flaggedMsgId = msgFlaggedRes.rows[0].id;

    // Unflagged routine message
    const msgRoutineRes = await db.query<{ id: string }>(`
      INSERT INTO public.messages (conversation_id, sender_id, content)
      VALUES ('${convId}', '${peerUserId}', 'Ordinary banter to be scrubbed')
      RETURNING id;
    `);
    const routineMsgId = msgRoutineRes.rows[0].id;

    // SEC-FIND-04: File a report with target_type = 'MESSAGE' (enum extension verified)
    await db.query(`
      INSERT INTO public.reports (reporter_id, target_type, target_id, reason, status)
      VALUES ('${educatorUserId}', 'MESSAGE', '${flaggedMsgId}', 'Critical threat to child safety', 'PENDING');
    `);

    // Execute tombstone on peer user
    await db.query(`SELECT public.execute_user_privacy_tombstone('${peerUserId}');`);

    // Verify flagged message retained in full; unflagged message content zeroed
    const flaggedCheck = await db.query<{ content: string }>(`SELECT content FROM public.messages WHERE id = '${flaggedMsgId}';`);
    const routineCheck = await db.query<{ content: string }>(`SELECT content FROM public.messages WHERE id = '${routineMsgId}';`);
    expect(flaggedCheck.rows[0].content).toBe('Crucial safety evidence of illicit contact');
    expect(routineCheck.rows[0].content).toBe('[Message content deleted for privacy]');

    // SEC-FIND-06: Tombstoned user attempts to update their profile
    await setAuthContext(peerUserId);
    const updateAttempt = await db.query<{ rowCount: number }>(`
      UPDATE public.profiles SET display_name = 'Revived Attacker' WHERE id = '${peerUserId}';
    `);
    expect(updateAttempt.rowCount ?? 0).toBe(0);

    await resetToSuperuser();
    const finalProfile = await db.query<{ display_name: string }>(
      `SELECT display_name FROM public.profiles WHERE id = '${peerUserId}';`
    );
    expect(finalProfile.rows[0].display_name).toContain('Deleted Scholar');
  });

  // ============================================================================
  // SEC-FIND-04 Rollback Verification: Safe Enum Reconstitution
  // ============================================================================
  it('SEC-FIND-04 (Rollback): aborts safely when MESSAGE records exist, and cleanly restores 002 baseline after migration', async () => {
    await resetToSuperuser();

    // 1. Rollback must ABORT with prerequisite error while active MESSAGE reports exist
    await expect(db.exec(rollback011)).rejects.toThrow(
      /Rollback Aborted: public\.reports contains active records with target_type = 'MESSAGE'/
    );
    await db.exec('ROLLBACK;');

    // 2. Decommission the MESSAGE report
    await db.query(`DELETE FROM public.reports WHERE target_type = 'MESSAGE';`);

    // 3. Rollback must now execute cleanly
    await db.exec(rollback011);

    // Verify 011 tables were cleanly dropped
    const checkTables = await db.query<{ tablename: string }>(`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('profile_safety_settings', 'guardian_consents');
    `);
    expect(checkTables.rows.length).toBe(0);

    // Verify report_target enum was cleanly reconstituted to 002 baseline
    const enumLabels = await db.query<{ enumlabel: string }>(`
      SELECT enumlabel FROM pg_enum WHERE enumtypid = 'public.report_target'::regtype ORDER BY enumsortorder;
    `);
    expect(enumLabels.rows.map((r) => r.enumlabel)).toEqual(['POST', 'COMMENT', 'USER', 'COMMUNITY']);

    // Verify baseline profiles_select_public was restored
    const policies = await db.query<{ policyname: string }>(
      `SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles';`
    );
    const policyNames = policies.rows.map((p) => p.policyname);
    expect(policyNames).toContain('profiles_select_public');
    expect(policyNames).not.toContain('profiles_select_privacy_aware');
  });
});
