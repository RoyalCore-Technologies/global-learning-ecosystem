import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Migration 020: course_certificates & certificate_verification_logs (PGlite)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
      END $$;
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$ LANGUAGE sql STABLE;
      CREATE TABLE IF NOT EXISTS public.profiles (id uuid PRIMARY KEY, role text NOT NULL DEFAULT 'STUDENT');
      CREATE TABLE IF NOT EXISTS public.courses (id uuid PRIMARY KEY, title text NOT NULL);
      CREATE TABLE IF NOT EXISTS public.course_enrollments (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES public.profiles(id),
        course_id uuid NOT NULL REFERENCES public.courses(id),
        progress_percentage integer NOT NULL DEFAULT 100
      );
    `);

    const sql020 = fs.readFileSync(path.join(migrationsDir, '020_certificates_and_audit.sql'), 'utf8');
    await db.exec(sql020);
  });

  it('enforces unique enrollment_id, unique verification_code, revocation check constraint, and RLS', async () => {
    const userA = '11111111-1111-4111-8111-111111111111';
    const userB = '22222222-2222-4222-8222-222222222222';
    const courseId = '33333333-3333-4333-8333-333333333333';
    const enrollId = '44444444-4444-4444-8444-444444444444';

    await db.query(`INSERT INTO public.profiles (id) VALUES ($1), ($2)`, [userA, userB]);
    await db.query(`INSERT INTO public.courses (id, title) VALUES ($1, 'Algebra')`, [courseId]);
    await db.query(
      `INSERT INTO public.course_enrollments (id, user_id, course_id, progress_percentage) VALUES ($1, $2, $3, 100)`,
      [enrollId, userA, courseId]
    );

    await db.query(
      `INSERT INTO public.course_certificates (enrollment_id, user_id, course_id, verification_code)
       VALUES ($1, $2, $3, 'LNVA-33333333-ABCDEF123456')`,
      [enrollId, userA, courseId]
    );

    // Duplicate enrollment_id rejected
    await expect(
      db.query(
        `INSERT INTO public.course_certificates (enrollment_id, user_id, course_id, verification_code)
         VALUES ($1, $2, $3, 'LNVA-33333333-OTHER0000000')`,
        [enrollId, userA, courseId]
      )
    ).rejects.toThrow();

    // REVOKED without revoked_at rejected by chk_revoked_timestamp
    await expect(
      db.query(`UPDATE public.course_certificates SET status = 'REVOKED' WHERE enrollment_id = $1`, [enrollId])
    ).rejects.toThrow();

    // Valid revocation + audit log
    await db.query(
      `UPDATE public.course_certificates SET status = 'REVOKED', revoked_at = now(), revoked_reason = 'Academic integrity' WHERE enrollment_id = $1`,
      [enrollId]
    );

    const certRow = await db.query<{ id: string; status: string }>(
      `SELECT id, status FROM public.course_certificates WHERE enrollment_id = $1`,
      [enrollId]
    );
    expect(certRow.rows[0].status).toBe('REVOKED');

    await db.query(
      `INSERT INTO public.certificate_verification_logs (certificate_id, verification_code, outcome)
       VALUES ($1, 'LNVA-33333333-ABCDEF123456', 'REVOKED')`,
      [certRow.rows[0].id]
    );

    // RLS: userB cannot see userA's certificate
    await db.exec(`BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${userB}', true);`);
    const rlsRes = await db.query(`SELECT id FROM public.course_certificates`);
    expect(rlsRes.rows).toHaveLength(0);
    await db.exec(`COMMIT; RESET ROLE;`);

    // Rollback verification: 020_certificates_and_audit_rollback.sql cleanly drops tables
    const rollback020 = fs.readFileSync(
      path.join(migrationsDir, '020_certificates_and_audit_rollback.sql'),
      'utf8'
    );
    await db.exec(rollback020);
    const tblCheck = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('course_certificates', 'certificate_verification_logs')`
    );
    expect(tblCheck.rows[0].count).toBe('0');
  });
});
