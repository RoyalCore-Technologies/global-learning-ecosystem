#!/usr/bin/env node
/**
 * Learnova Real PostgreSQL Migration, RLS & Multi-Session Concurrency Gate
 *
 * SAFETY GUARD:
 * - Refuses any remote, hosted, or non-ephemeral database target.
 * - Executes migrations 001..020 sequentially via `psql -v ON_ERROR_STOP=1`.
 * - Launches genuinely independent OS `psql` processes (`Session A` and `Session B`)
 *   under READ COMMITTED isolation to verify locking, uniqueness, and invariants.
 *
 * Local reproduction (requires Docker or local Postgres 16):
 *   docker run -d --name learnova-p53-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=learnova_ci_ephemeral -p 5433:5432 postgres:16-alpine
 *   ALLOW_EPHEMERAL_PG_TEST=true PG_URL=postgresql://postgres:postgres@127.0.0.1:5433/learnova_ci_ephemeral node scripts/db/postgres-concurrency-gate.mjs
 */
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../packages/db/migrations');

function assertSafeEphemeralTarget(rawUrl) {
  if (process.env.ALLOW_EPHEMERAL_PG_TEST !== 'true') {
    throw new Error(
      'SAFETY REFUSAL: Set ALLOW_EPHEMERAL_PG_TEST=true explicitly to run against an ephemeral local/CI PostgreSQL instance.'
    );
  }
  const parsed = new URL(rawUrl);
  const allowedHosts = new Set(['127.0.0.1', 'localhost', 'postgres']);
  if (!allowedHosts.has(parsed.hostname)) {
    throw new Error(
      `SAFETY REFUSAL: Host '${parsed.hostname}' is not an allowed local/CI ephemeral host (127.0.0.1, localhost, postgres).`
    );
  }
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName || dbName === 'postgres') {
    throw new Error(
      `SAFETY REFUSAL: Refusing to run destructive/schema tests against default database '${dbName || '<empty>'}'. Use a dedicated ephemeral database.`
    );
  }
  return parsed.toString();
}

function runPsql(pgUrl, sql, label = 'psql') {
  return new Promise((resolve) => {
    const child = spawn(
      'psql',
      [pgUrl, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-t', '-A'],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({ code: 124, stdout, stderr: `${stderr}\n[${label}] Timed out after 15000ms` });
    }, 15000);

    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() });
    });

    child.stdin.write(sql);
    child.stdin.end();
  });
}

function assertNoTimeout(res, label) {
  if (res.code === 124) {
    throw new Error(`[${label}] Timed out (exit code 124): ${res.stderr}`);
  }
}

const SUPABASE_SHIM_SQL = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE SCHEMA IF NOT EXISTS storage;
  GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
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
`;

async function main() {
  const rawUrl = process.env.PG_URL;
  if (!rawUrl) {
    throw new Error('PG_URL is required.');
  }
  const pgUrl = assertSafeEphemeralTarget(rawUrl);

  const versionRes = await runPsql(pgUrl, 'SELECT version();', 'version');
  assertNoTimeout(versionRes, 'version');
  if (versionRes.code !== 0) {
    throw new Error(`Failed to connect to PostgreSQL: ${versionRes.stderr}`);
  }
  console.log(`[postgres-gate] Connected: ${versionRes.stdout}`);

  // 1. Apply Supabase shim + Migrations 001..017
  const shimRes = await runPsql(pgUrl, SUPABASE_SHIM_SQL, 'shim');
  assertNoTimeout(shimRes, 'shim');
  if (shimRes.code !== 0) throw new Error(`Shim failed: ${shimRes.stderr}`);

  const forwardFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql') && !f.endsWith('_rollback.sql'))
    .sort();

  for (const file of forwardFiles) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const res = await runPsql(pgUrl, sql, file);
    assertNoTimeout(res, file);
    if (res.code !== 0) {
      throw new Error(`Migration ${file} failed: ${res.stderr}`);
    }
    console.log(`[postgres-gate] Applied ${file}`);
  }

  // 2. Verify SECURITY DEFINER search_path pinning in pg_proc
  const secdefRes = await runPsql(
    pgUrl,
    `SELECT COUNT(*) FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef = true
       AND (p.proconfig IS NULL OR NOT EXISTS (
         SELECT 1 FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%'
       ));`,
    'secdef-check'
  );
  assertNoTimeout(secdefRes, 'secdef-check');
  if (secdefRes.code !== 0 || secdefRes.stdout !== '0') {
    throw new Error(`Unpinned SECURITY DEFINER functions found: ${secdefRes.stdout} ${secdefRes.stderr}`);
  }
  console.log('[postgres-gate] Verified all public SECURITY DEFINER functions pin search_path in pg_proc.');

  // 3. Seed synthetic P2/P3 fixture users for multi-session concurrency tests
  const creatorId = '00000000-0000-0000-0000-000000000501';
  const adminId = '00000000-0000-0000-0000-000000000591';
  const childId = '00000000-0000-0000-0000-000000000701';
  const guardianId = '00000000-0000-0000-0000-000000000702';
  const reqA = '00000000-0000-0000-0000-000000000601';
  const reqB = '00000000-0000-0000-0000-000000000602';

  const seedSql = `
    INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
    VALUES
      ('${creatorId}', 'creator501@test.local', now(), '{"username":"creator501","role":"CREATOR"}'::jsonb),
      ('${adminId}', 'admin591@test.local', now(), '{"username":"admin591","role":"ADMIN"}'::jsonb),
      ('${childId}', 'child701@test.local', now(), '{"username":"child701","display_name":"Child 701"}'::jsonb),
      ('${guardianId}', 'guard702@test.local', now(), '{"username":"guard702","display_name":"Guardian 702"}'::jsonb)
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.profiles SET age_bracket = 'ADULT', role = 'CREATOR', verification_status = 'VERIFIED' WHERE id = '${creatorId}';
    UPDATE public.profiles SET age_bracket = 'ADULT', role = 'ADMIN', verification_status = 'VERIFIED' WHERE id = '${adminId}';
    UPDATE public.profiles SET age_bracket = 'CHILD' WHERE id = '${childId}';
    UPDATE public.profiles SET age_bracket = 'ADULT', verification_status = 'VERIFIED' WHERE id = '${guardianId}';

    INSERT INTO public.profile_safety_settings (user_id, age_assurance_level, birth_year_month)
    VALUES
      ('${creatorId}', 'DECLARED', '1990-05'),
      ('${adminId}', 'DECLARED', '1988-01'),
      ('${childId}', 'NONE', '2016-04'),
      ('${guardianId}', 'DECLARED', '1985-03')
    ON CONFLICT (user_id) DO UPDATE SET age_assurance_level = EXCLUDED.age_assurance_level, birth_year_month = EXCLUDED.birth_year_month;

    -- Settled USD balance: 5000 net minor units (6000 gross - 1000 fee = 5000)
    SELECT public.record_creator_ledger_entry(
      '${creatorId}'::uuid, 'USD', 5000, 'EARNING_CREDIT', 'seed-usd-settled-5000',
      6000, 1000, NULL, NULL, NULL, now() - interval '20 days', '{}'::jsonb
    );

    INSERT INTO public.creator_payout_requests (
      id, creator_id, currency, amount_minor_units, status, idempotency_key, reconciliation_reference
    ) VALUES
      ('${reqA}', '${creatorId}', 'USD', 4000, 'DRAFT', 'payout-race-a', 'RECON-PG-A'),
      ('${reqB}', '${creatorId}', 'USD', 4000, 'DRAFT', 'payout-race-b', 'RECON-PG-B');
  `;
  const seedRes = await runPsql(pgUrl, seedSql, 'seed');
  assertNoTimeout(seedRes, 'seed');
  if (seedRes.code !== 0) throw new Error(`Seed failed: ${seedRes.stderr}`);

  // 4. Genuine Multi-Session Test 1: Competing Payout Reservations under READ COMMITTED
  const txA = `
    SET statement_timeout = '10s';
    SET lock_timeout = '5s';
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE service_role;
    SELECT public.reserve_creator_payout_request('${reqA}'::uuid, '${creatorId}'::uuid);
    SELECT pg_sleep(0.4);
    COMMIT;
  `;
  const txB = `
    SET statement_timeout = '10s';
    SET lock_timeout = '5s';
    SELECT pg_sleep(0.05);
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE service_role;
    SELECT public.reserve_creator_payout_request('${reqB}'::uuid, '${creatorId}'::uuid);
    COMMIT;
  `;

  const [resA, resB] = await Promise.all([
    runPsql(pgUrl, txA, 'payout-session-A'),
    runPsql(pgUrl, txB, 'payout-session-B'),
  ]);
  assertNoTimeout(resA, 'payout-session-A');
  assertNoTimeout(resB, 'payout-session-B');

  const successCount = [resA.code === 0, resB.code === 0].filter(Boolean).length;
  if (successCount !== 1) {
    throw new Error(
      `Expected exactly 1 payout reservation to succeed under READ COMMITTED, got ${successCount}. A=(${resA.code}:${resA.stderr}) B=(${resB.code}:${resB.stderr})`
    );
  }

  // Verify exact post-reservation ledger balances and request states
  const balAfterReserve = await runPsql(
    pgUrl,
    `BEGIN;
     SET LOCAL ROLE service_role;
     SELECT net_minor_units || '|' || held_minor_units || '|' || available_balance_minor_units
     FROM public.get_creator_ledger_balances('${creatorId}'::uuid)
     WHERE currency = 'USD';
     COMMIT;`,
    'balance-after-reserve'
  );
  assertNoTimeout(balAfterReserve, 'balance-after-reserve');
  if (balAfterReserve.code !== 0 || balAfterReserve.stdout !== '5000|0|1000') {
    throw new Error(
      `Expected post-reservation USD balance '5000|0|1000', got '${balAfterReserve.stdout}' (${balAfterReserve.stderr})`
    );
  }

  const reqStatesAfterReserve = await runPsql(
    pgUrl,
    `SELECT COUNT(*) FILTER (WHERE status = 'PENDING_REVIEW' AND reserved_ledger_entry_id IS NOT NULL)
       || '|' ||
       COUNT(*) FILTER (WHERE status = 'DRAFT' AND reserved_ledger_entry_id IS NULL)
     FROM public.creator_payout_requests
     WHERE id IN ('${reqA}'::uuid, '${reqB}'::uuid);`,
    'req-states-after-reserve'
  );
  assertNoTimeout(reqStatesAfterReserve, 'req-states-after-reserve');
  if (reqStatesAfterReserve.code !== 0 || reqStatesAfterReserve.stdout !== '1|1') {
    throw new Error(
      `Expected request state counts '1|1' (1 PENDING_REVIEW, 1 DRAFT), got '${reqStatesAfterReserve.stdout}'`
    );
  }
  console.log('[postgres-gate] Multi-session READ COMMITTED Test 1 PASSED: 1 reserved (4000), 1 rejected, available=1000.');

  // 5. Genuine Multi-Session Test 2: Concurrent Webhook Claims (FOR UPDATE SKIP LOCKED)
  const webhookSeed = `
    INSERT INTO public.payment_webhook_events (provider, provider_event_id, event_type, status, payload, ordering_key)
    VALUES
      ('STRIPE', 'evt_pg_conc_1', 'payment.succeeded', 'RECEIVED', '{}'::jsonb, 'ord-1'),
      ('STRIPE', 'evt_pg_conc_2', 'payment.succeeded', 'RECEIVED', '{}'::jsonb, 'ord-2');
  `;
  const wsRes = await runPsql(pgUrl, webhookSeed, 'webhook-seed');
  assertNoTimeout(wsRes, 'webhook-seed');
  if (wsRes.code !== 0) throw new Error(`Webhook seed failed: ${wsRes.stderr}`);

  const claimA = `SET statement_timeout = '10s'; BEGIN ISOLATION LEVEL READ COMMITTED; SELECT provider_event_id FROM public.claim_pending_webhook_events('pg-worker-a', 1, 60); COMMIT;`;
  const claimB = `SET statement_timeout = '10s'; BEGIN ISOLATION LEVEL READ COMMITTED; SELECT provider_event_id FROM public.claim_pending_webhook_events('pg-worker-b', 1, 60); COMMIT;`;
  const [cA, cB] = await Promise.all([
    runPsql(pgUrl, claimA, 'webhook-session-A'),
    runPsql(pgUrl, claimB, 'webhook-session-B'),
  ]);
  assertNoTimeout(cA, 'webhook-session-A');
  assertNoTimeout(cB, 'webhook-session-B');
  if (cA.code !== 0 || cB.code !== 0 || !cA.stdout || !cB.stdout || cA.stdout === cB.stdout) {
    throw new Error(`SKIP LOCKED webhook claim failed: A=${cA.stdout}(${cA.stderr}) B=${cB.stdout}(${cB.stderr})`);
  }
  console.log(`[postgres-gate] Multi-session Test 2 PASSED: SKIP LOCKED claimed disjoint events (${cA.stdout} vs ${cB.stdout}).`);

  // 6. Genuine Multi-Session Test 3: Concurrent Cancellation / Single Reversal
  const winnerReq = resA.code === 0 ? reqA : reqB;
  const cancelSql = `
    SET statement_timeout = '10s';
    SET lock_timeout = '5s';
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE service_role;
    SELECT public.transition_creator_payout_request('${winnerReq}'::uuid, 'CANCELLED', '${adminId}'::uuid, 'ADMIN', 'concurrent cancel');
    COMMIT;
  `;
  const [canA, canB] = await Promise.all([
    runPsql(pgUrl, cancelSql, 'cancel-session-A'),
    runPsql(pgUrl, cancelSql, 'cancel-session-B'),
  ]);
  assertNoTimeout(canA, 'cancel-session-A');
  assertNoTimeout(canB, 'cancel-session-B');
  const cancelSuccessCount = [canA.code === 0, canB.code === 0].filter(Boolean).length;
  if (cancelSuccessCount < 1) {
    throw new Error(`Expected cancellation to succeed in at least one session: A=(${canA.code}:${canA.stderr}) B=(${canB.code}:${canB.stderr})`);
  }

  const cancelCheck = await runPsql(
    pgUrl,
    `BEGIN;
     SET LOCAL ROLE service_role;
     SELECT
       (SELECT status || '|' || COALESCE((reserved_ledger_entry_id IS NOT NULL)::text, 'false') || '|' || COALESCE((reversal_ledger_entry_id IS NOT NULL)::text, 'false')
        FROM public.creator_payout_requests WHERE id = '${winnerReq}'::uuid)
       || '|' ||
       (SELECT COUNT(*)::text FROM public.creator_ledger_entries
        WHERE creator_id = '${creatorId}'::uuid AND entry_type = 'PAYOUT_REVERSAL')
       || '|' ||
       (SELECT available_balance_minor_units::text FROM public.get_creator_ledger_balances('${creatorId}'::uuid) WHERE currency = 'USD');
     COMMIT;`,
    'cancel-final-check'
  );
  assertNoTimeout(cancelCheck, 'cancel-final-check');
  if (cancelCheck.code !== 0 || cancelCheck.stdout !== 'CANCELLED|true|true|1|5000') {
    throw new Error(
      `Expected post-cancellation state 'CANCELLED|true|true|1|5000', got '${cancelCheck.stdout}' (${cancelCheck.stderr})`
    );
  }
  console.log('[postgres-gate] Multi-session Test 3 PASSED: single PAYOUT_REVERSAL posted and available balance restored to 5000.');

  // 7. Genuine Multi-Session Test 4: Guardian Consent Redemption & Revocation Concurrency (P3)
  const consent1Id = '00000000-0000-0000-0000-000000000801';
  const consent2Id = '00000000-0000-0000-0000-000000000802';
  const consentSeed = `
    INSERT INTO public.guardian_consents (
      id, child_id, guardian_email, token_hash, status, expires_at
    ) VALUES
      ('${consent1Id}', '${childId}', 'guard702@test.local', encode(digest('pg-consent-tok-1', 'sha256'), 'hex'), 'PENDING', now() + interval '7 days'),
      ('${consent2Id}', '${childId}', 'guard702@test.local', encode(digest('pg-consent-tok-2', 'sha256'), 'hex'), 'PENDING', now() + interval '7 days');
  `;
  const csRes = await runPsql(pgUrl, consentSeed, 'consent-seed');
  assertNoTimeout(csRes, 'consent-seed');
  if (csRes.code !== 0) throw new Error(`Consent seed failed: ${csRes.stderr}`);

  const redeemTok1Sql = `
    SET statement_timeout = '10s';
    SET lock_timeout = '5s';
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${guardianId}', true);
    SELECT consent_id FROM public.redeem_guardian_consent_token(
      encode(digest('pg-consent-tok-1', 'sha256'), 'hex'), '${guardianId}'::uuid, '{}'::jsonb
    );
    COMMIT;
  `;
  const [redA, redB] = await Promise.all([
    runPsql(pgUrl, redeemTok1Sql, 'consent-redeem-A'),
    runPsql(pgUrl, redeemTok1Sql, 'consent-redeem-B'),
  ]);
  assertNoTimeout(redA, 'consent-redeem-A');
  assertNoTimeout(redB, 'consent-redeem-B');

  const redeemWinners = [redA.code === 0, redB.code === 0].filter(Boolean).length;
  if (redeemWinners !== 1) {
    throw new Error(
      `Expected exactly 1 concurrent redemption of tok-1 to succeed, got ${redeemWinners}. A=(${redA.code}:${redA.stderr}) B=(${redB.code}:${redB.stderr})`
    );
  }

  // Now race revoke(consent1) vs redeem(consent2) concurrently under READ COMMITTED
  const revokeConsent1Sql = `
    SET statement_timeout = '10s';
    SET lock_timeout = '5s';
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${guardianId}', true);
    SELECT public.revoke_guardian_consent('${consent1Id}'::uuid, '${guardianId}'::uuid, 'concurrent revoke race');
    COMMIT;
  `;
  const redeemTok2Sql = `
    SET statement_timeout = '10s';
    SET lock_timeout = '5s';
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${guardianId}', true);
    SELECT consent_id FROM public.redeem_guardian_consent_token(
      encode(digest('pg-consent-tok-2', 'sha256'), 'hex'), '${guardianId}'::uuid, '{}'::jsonb
    );
    COMMIT;
  `;
  const [revRaceRes, red2RaceRes] = await Promise.all([
    runPsql(pgUrl, revokeConsent1Sql, 'consent-revoke-race'),
    runPsql(pgUrl, redeemTok2Sql, 'consent-redeem2-race'),
  ]);
  assertNoTimeout(revRaceRes, 'consent-revoke-race');
  assertNoTimeout(red2RaceRes, 'consent-redeem2-race');

  // Verify invariant: at most 1 ACTIVE consent for childId, and profile_safety_settings matches active state
  const consentInvariant = await runPsql(
    pgUrl,
    `SELECT
       COUNT(*) FILTER (WHERE status = 'ACTIVE')::text
       || '|' ||
       (SELECT CASE
          WHEN COUNT(*) FILTER (WHERE gc.status = 'ACTIVE') = 1
            THEN (MAX(s.guardian_id::text) = '${guardianId}' AND MAX(s.age_assurance_level::text) = 'GUARDIAN_VERIFIED')::text
          ELSE (MAX(s.guardian_id::text) IS NULL AND MAX(s.age_assurance_level::text) = 'NONE')::text
        END
        FROM public.profile_safety_settings s
        LEFT JOIN public.guardian_consents gc ON gc.child_id = s.user_id
        WHERE s.user_id = '${childId}'::uuid)
     FROM public.guardian_consents
     WHERE child_id = '${childId}'::uuid;`,
    'consent-invariant'
  );
  assertNoTimeout(consentInvariant, 'consent-invariant');
  const [activeStr, safetyMatch] = (consentInvariant.stdout || '').split('|');
  if (consentInvariant.code !== 0 || Number(activeStr) > 1 || safetyMatch !== 'true') {
    throw new Error(
      `Guardian consent concurrency invariant violated: stdout='${consentInvariant.stdout}' (${consentInvariant.stderr})`
    );
  }
  console.log(`[postgres-gate] Multi-session Test 4 PASSED: guardian consent race preserved <=1 ACTIVE consent (${consentInvariant.stdout}).`);

  // 8. Authenticated RLS Privilege Boundary Check (with real non-NULL auth.uid())
  const rlsAttempt = await runPsql(
    pgUrl,
    `BEGIN;
     SET LOCAL ROLE authenticated;
     SELECT set_config('request.jwt.claim.sub', '${creatorId}', true);
     SELECT current_user || '|' || COALESCE(auth.uid()::text, 'NULL');
     INSERT INTO public.creator_ledger_entries (
       creator_id, currency, amount_minor_units, entry_type, idempotency_key
     ) VALUES (
       '${creatorId}'::uuid, 'USD', 999999, 'MANUAL_ADJUSTMENT', 'rls-bypass-attempt'
     );
     COMMIT;`,
    'rls-check'
  );
  assertNoTimeout(rlsAttempt, 'rls-check');
  if (rlsAttempt.code === 0 || !rlsAttempt.stdout.includes(`authenticated|${creatorId}`)) {
    throw new Error(
      `RLS check invalid or bypass succeeded: code=${rlsAttempt.code}, stdout='${rlsAttempt.stdout}', stderr='${rlsAttempt.stderr}'`
    );
  }
  console.log('[postgres-gate] Authenticated RLS Privilege Check PASSED: non-NULL auth.uid() verified and direct ledger write rejected.');

  // 9. Genuine Multi-Session Test 5: Migration 019 Email Outbox & Media Retry SKIP LOCKED Claims
  const queueSeed = `
    INSERT INTO public.email_outbox_jobs (idempotency_key, payload)
    VALUES
      ('pg-email-1', '{"to":"u1@test.local","subject":"Hi1","html":"<p>1</p>"}'::jsonb),
      ('pg-email-2', '{"to":"u2@test.local","subject":"Hi2","html":"<p>2</p>"}'::jsonb);

    INSERT INTO public.media_retry_jobs (idempotency_key, bucket, object_key, mime_type, size_bytes)
    VALUES
      ('pg-media-1', 'submissions', 'u1/a.pdf', 'application/pdf', 1024),
      ('pg-media-2', 'submissions', 'u2/b.pdf', 'application/pdf', 2048);
  `;
  const qsRes = await runPsql(pgUrl, queueSeed, 'queue-019-seed');
  assertNoTimeout(qsRes, 'queue-019-seed');
  if (qsRes.code !== 0) throw new Error(`Queue 019 seed failed: ${qsRes.stderr}`);

  const claimEmailA = `SET statement_timeout = '10s'; BEGIN ISOLATION LEVEL READ COMMITTED; SELECT idempotency_key FROM public.claim_email_outbox_jobs('pg-em-a', 1, 60); COMMIT;`;
  const claimEmailB = `SET statement_timeout = '10s'; BEGIN ISOLATION LEVEL READ COMMITTED; SELECT idempotency_key FROM public.claim_email_outbox_jobs('pg-em-b', 1, 60); COMMIT;`;
  const [emA, emB] = await Promise.all([
    runPsql(pgUrl, claimEmailA, 'email-019-A'),
    runPsql(pgUrl, claimEmailB, 'email-019-B'),
  ]);
  assertNoTimeout(emA, 'email-019-A');
  assertNoTimeout(emB, 'email-019-B');
  if (emA.code !== 0 || emB.code !== 0 || !emA.stdout || !emB.stdout || emA.stdout === emB.stdout) {
    throw new Error(`019 email SKIP LOCKED failed: A=${emA.stdout}(${emA.stderr}) B=${emB.stdout}(${emB.stderr})`);
  }

  const claimMediaA = `SET statement_timeout = '10s'; BEGIN ISOLATION LEVEL READ COMMITTED; SELECT idempotency_key FROM public.claim_media_retry_jobs('pg-med-a', 1, 60); COMMIT;`;
  const claimMediaB = `SET statement_timeout = '10s'; BEGIN ISOLATION LEVEL READ COMMITTED; SELECT idempotency_key FROM public.claim_media_retry_jobs('pg-med-b', 1, 60); COMMIT;`;
  const [medA, medB] = await Promise.all([
    runPsql(pgUrl, claimMediaA, 'media-019-A'),
    runPsql(pgUrl, claimMediaB, 'media-019-B'),
  ]);
  assertNoTimeout(medA, 'media-019-A');
  assertNoTimeout(medB, 'media-019-B');
  if (medA.code !== 0 || medB.code !== 0 || !medA.stdout || !medB.stdout || medA.stdout === medB.stdout) {
    throw new Error(`019 media SKIP LOCKED failed: A=${medA.stdout}(${medA.stderr}) B=${medB.stdout}(${medB.stderr})`);
  }
  console.log(`[postgres-gate] Multi-session Test 5 PASSED: 019 email (${emA.stdout}/${emB.stdout}) & media (${medA.stdout}/${medB.stdout}) SKIP LOCKED disjoint.`);
}

main().catch((err) => {
  console.error('[postgres-gate] FAILED:', err.message);
  process.exit(1);
});
