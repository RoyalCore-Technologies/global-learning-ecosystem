-- ==============================================================================
-- MIGRATION 019: DURABLE EMAIL OUTBOX & MEDIA RETRY QUEUES
-- Zero public/authenticated access; strictly service_role & isolated worker only.
-- Uses FOR UPDATE SKIP LOCKED leases, bounded retries, and dead-letter states.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Durable Transactional Email Outbox Table
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_outbox_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) >= 3),
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN (
    'PENDING',
    'PROCESSING',
    'RETRY_PENDING',
    'SENT',
    'DEAD_LETTERED'
  )),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts >= 1 AND max_attempts <= 20),
  next_attempt_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  locked_by text,
  locked_at timestamptz,
  lease_expires_at timestamptz,
  provider_message_id text,
  last_error text CHECK (last_error IS NULL OR char_length(last_error) <= 300),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_ready
  ON public.email_outbox_jobs (status, next_attempt_at ASC)
  WHERE status IN ('PENDING', 'RETRY_PENDING');

CREATE INDEX IF NOT EXISTS idx_email_outbox_lease
  ON public.email_outbox_jobs (status, lease_expires_at ASC)
  WHERE status = 'PROCESSING';

ALTER TABLE public.email_outbox_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_outbox_jobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_outbox_service_role_all ON public.email_outbox_jobs;
CREATE POLICY email_outbox_service_role_all
  ON public.email_outbox_jobs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.email_outbox_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.email_outbox_jobs TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Durable Media Scan & Retry Queue Table
--    Preserves fail-closed CLEAN-only download gate.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.media_retry_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) >= 3),
  bucket text NOT NULL CHECK (bucket IN ('avatars', 'courses', 'submissions')),
  object_key text NOT NULL CHECK (
    char_length(object_key) >= 3
    AND char_length(object_key) <= 256
    AND object_key !~ '(^/|\.\.|\\)'
  ),
  mime_type text NOT NULL CHECK (char_length(trim(mime_type)) >= 3),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  scan_status text NOT NULL DEFAULT 'PENDING_SCAN' CHECK (scan_status IN (
    'PENDING_SCAN',
    'CLEAN',
    'INFECTED',
    'SCAN_ERROR'
  )),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN (
    'PENDING',
    'PROCESSING',
    'RETRY_PENDING',
    'CLEAN',
    'QUARANTINED',
    'DEAD_LETTERED'
  )),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts >= 1 AND max_attempts <= 20),
  next_attempt_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  locked_by text,
  locked_at timestamptz,
  lease_expires_at timestamptz,
  threat_signature text CHECK (threat_signature IS NULL OR char_length(threat_signature) <= 120),
  last_error text CHECK (last_error IS NULL OR char_length(last_error) <= 300),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_media_retry_ready
  ON public.media_retry_jobs (status, next_attempt_at ASC)
  WHERE status IN ('PENDING', 'RETRY_PENDING');

CREATE INDEX IF NOT EXISTS idx_media_retry_lease
  ON public.media_retry_jobs (status, lease_expires_at ASC)
  WHERE status = 'PROCESSING';

ALTER TABLE public.media_retry_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_retry_jobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS media_retry_service_role_all ON public.media_retry_jobs;
CREATE POLICY media_retry_service_role_all
  ON public.media_retry_jobs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.media_retry_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.media_retry_jobs TO service_role;

-- ------------------------------------------------------------------------------
-- 3. Atomic Lease Recovery & SKIP LOCKED Claim RPCs (service_role only)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_email_outbox_jobs(
  p_worker_id text,
  p_batch_size integer DEFAULT 10,
  p_lease_seconds integer DEFAULT 60,
  p_now timestamptz DEFAULT timezone('utc'::text, now())
)
RETURNS TABLE (
  id uuid,
  idempotency_key text,
  payload jsonb,
  attempts integer,
  max_attempts integer,
  recovered_stale_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_batch_size, 10), 100));
  v_lease_secs integer := GREATEST(5, LEAST(COALESCE(p_lease_seconds, 60), 3600));
  v_recovered integer := 0;
BEGIN
  IF p_worker_id IS NULL OR trim(p_worker_id) = '' THEN
    RAISE EXCEPTION 'p_worker_id is required' USING ERRCODE = '22000';
  END IF;

  -- Recover abandoned PROCESSING leases; dead-letter if attempts exhausted
  WITH recovered AS (
    UPDATE public.email_outbox_jobs e
    SET status = CASE WHEN e.attempts >= e.max_attempts THEN 'DEAD_LETTERED' ELSE 'RETRY_PENDING' END,
        next_attempt_at = p_now,
        locked_by = NULL,
        locked_at = NULL,
        lease_expires_at = NULL,
        last_error = COALESCE(e.last_error, 'Recovered abandoned worker lease after worker timeout/crash'),
        updated_at = p_now
    WHERE e.status = 'PROCESSING'
      AND (e.lease_expires_at IS NULL OR e.lease_expires_at < p_now)
    RETURNING e.id
  )
  SELECT COUNT(*)::integer INTO v_recovered FROM recovered;

  RETURN QUERY
  WITH candidate AS (
    SELECT e.id
    FROM public.email_outbox_jobs e
    WHERE e.status IN ('PENDING', 'RETRY_PENDING')
      AND e.next_attempt_at <= p_now
    ORDER BY e.next_attempt_at ASC, e.created_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.email_outbox_jobs e
    SET status = 'PROCESSING',
        attempts = e.attempts + 1,
        locked_by = p_worker_id,
        locked_at = p_now,
        lease_expires_at = p_now + make_interval(secs => v_lease_secs),
        updated_at = p_now
    FROM candidate c
    WHERE e.id = c.id
    RETURNING e.id, e.idempotency_key, e.payload, e.attempts, e.max_attempts
  )
  SELECT cl.id, cl.idempotency_key, cl.payload, cl.attempts, cl.max_attempts, v_recovered
  FROM claimed cl;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_email_outbox_jobs(text, integer, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_email_outbox_jobs(text, integer, integer, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_media_retry_jobs(
  p_worker_id text,
  p_batch_size integer DEFAULT 10,
  p_lease_seconds integer DEFAULT 60,
  p_now timestamptz DEFAULT timezone('utc'::text, now())
)
RETURNS TABLE (
  id uuid,
  idempotency_key text,
  bucket text,
  object_key text,
  mime_type text,
  size_bytes bigint,
  attempts integer,
  max_attempts integer,
  recovered_stale_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_batch_size, 10), 100));
  v_lease_secs integer := GREATEST(5, LEAST(COALESCE(p_lease_seconds, 60), 3600));
  v_recovered integer := 0;
BEGIN
  IF p_worker_id IS NULL OR trim(p_worker_id) = '' THEN
    RAISE EXCEPTION 'p_worker_id is required' USING ERRCODE = '22000';
  END IF;

  -- Recover abandoned PROCESSING leases; keep scan_status fail-closed
  WITH recovered AS (
    UPDATE public.media_retry_jobs m
    SET status = CASE WHEN m.attempts >= m.max_attempts THEN 'DEAD_LETTERED' ELSE 'RETRY_PENDING' END,
        next_attempt_at = p_now,
        locked_by = NULL,
        locked_at = NULL,
        lease_expires_at = NULL,
        last_error = COALESCE(m.last_error, 'Recovered abandoned media worker lease after timeout/crash'),
        updated_at = p_now
    WHERE m.status = 'PROCESSING'
      AND (m.lease_expires_at IS NULL OR m.lease_expires_at < p_now)
    RETURNING m.id
  )
  SELECT COUNT(*)::integer INTO v_recovered FROM recovered;

  RETURN QUERY
  WITH candidate AS (
    SELECT m.id
    FROM public.media_retry_jobs m
    WHERE m.status IN ('PENDING', 'RETRY_PENDING')
      AND m.next_attempt_at <= p_now
    ORDER BY m.next_attempt_at ASC, m.created_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.media_retry_jobs m
    SET status = 'PROCESSING',
        attempts = m.attempts + 1,
        locked_by = p_worker_id,
        locked_at = p_now,
        lease_expires_at = p_now + make_interval(secs => v_lease_secs),
        updated_at = p_now
    FROM candidate c
    WHERE m.id = c.id
    RETURNING m.id, m.idempotency_key, m.bucket, m.object_key, m.mime_type, m.size_bytes, m.attempts, m.max_attempts
  )
  SELECT cl.id, cl.idempotency_key, cl.bucket, cl.object_key, cl.mime_type, cl.size_bytes, cl.attempts, cl.max_attempts, v_recovered
  FROM claimed cl;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_media_retry_jobs(text, integer, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_media_retry_jobs(text, integer, integer, timestamptz) TO service_role;
