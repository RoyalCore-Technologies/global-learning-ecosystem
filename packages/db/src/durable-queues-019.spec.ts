import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';

describe('Migration 019 — Durable Email Outbox & Media Retry Queues (PGlite)', () => {
  let db: PGlite;
  const migrationsDir = path.resolve(__dirname, '../migrations');
  const readSql = (name: string) => fs.readFileSync(path.join(migrationsDir, name), 'utf8');

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
      END $$;
      GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    `);
    await db.exec(readSql('019_durable_background_queues.sql'));
  });

  afterAll(async () => {
    await db.exec(`RESET ROLE;`);
    await db.close();
  });

  it('denies anon and authenticated roles all access to internal queue tables and RPCs', async () => {
    await db.exec(`SET ROLE authenticated;`);
    await expect(db.query(`SELECT * FROM public.email_outbox_jobs;`)).rejects.toThrow();
    await expect(db.query(`SELECT * FROM public.media_retry_jobs;`)).rejects.toThrow();
    await expect(db.query(`SELECT * FROM public.claim_email_outbox_jobs('bad-w', 1, 60);`)).rejects.toThrow();

    await db.exec(`RESET ROLE; SET ROLE anon;`);
    await expect(db.query(`SELECT * FROM public.email_outbox_jobs;`)).rejects.toThrow();
    await expect(db.query(`SELECT * FROM public.claim_media_retry_jobs('bad-w', 1, 60);`)).rejects.toThrow();
    await db.exec(`RESET ROLE;`);
  });

  it('enforces idempotency uniqueness, unsafe object_key rejection, lease recovery, and dead-lettering', async () => {
    await db.exec(`SET ROLE service_role;`);

    await db.query(`
      INSERT INTO public.email_outbox_jobs (idempotency_key, payload, max_attempts)
      VALUES ('email-idem-1', '{"to":"g@example.org","subject":"Test","html":"<p>Hi</p>"}'::jsonb, 2);
    `);

    await expect(
      db.query(`
        INSERT INTO public.email_outbox_jobs (idempotency_key, payload)
        VALUES ('email-idem-1', '{"to":"g@example.org","subject":"Dup","html":"<p>Hi</p>"}'::jsonb);
      `)
    ).rejects.toThrow(/unique|duplicate/i);

    await expect(
      db.query(`
        INSERT INTO public.media_retry_jobs (idempotency_key, bucket, object_key, mime_type, size_bytes)
        VALUES ('bad-obj-1', 'submissions', '../etc/passwd', 'application/pdf', 1024);
      `)
    ).rejects.toThrow(/check constraint/i);

    // Simulate expired PROCESSING lease recovery -> RETRY_PENDING -> reclaimed
    await db.query(`
      UPDATE public.email_outbox_jobs
      SET status = 'PROCESSING', attempts = 1, locked_by = 'crashed-w1',
          lease_expires_at = now() - interval '5 minutes'
      WHERE idempotency_key = 'email-idem-1';
    `);

    const claimed = await db.query<{
      idempotency_key: string;
      attempts: number;
      recovered_stale_count: number;
    }>(`SELECT idempotency_key, attempts, recovered_stale_count FROM public.claim_email_outbox_jobs('w2', 5, 60);`);

    expect(claimed.rows.length).toBe(1);
    expect(claimed.rows[0].recovered_stale_count).toBe(1);
    expect(claimed.rows[0].attempts).toBe(2);

    // Simulate another crash after attempts >= max_attempts -> DEAD_LETTERED
    await db.query(`
      UPDATE public.email_outbox_jobs
      SET lease_expires_at = now() - interval '5 minutes'
      WHERE idempotency_key = 'email-idem-1';
    `);
    const reclaim = await db.query(
      `SELECT * FROM public.claim_email_outbox_jobs('w3', 5, 60);`
    );
    expect(reclaim.rows.length).toBe(0);

    const statusRes = await db.query<{ status: string }>(
      `SELECT status FROM public.email_outbox_jobs WHERE idempotency_key = 'email-idem-1';`
    );
    expect(statusRes.rows[0].status).toBe('DEAD_LETTERED');

    // Rollback cleanly drops 019 objects
    await db.exec(`RESET ROLE;`);
    await db.exec(readSql('019_durable_background_queues_rollback.sql'));
    const tblRes = await db.query(`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename IN ('email_outbox_jobs', 'media_retry_jobs');
    `);
    expect(tblRes.rows.length).toBe(0);
  });
});
