-- ==============================================================================
-- ROLLBACK 019: Remove durable email outbox & media retry queues and claim RPCs
-- ==============================================================================
DROP FUNCTION IF EXISTS public.claim_media_retry_jobs(text, integer, integer, timestamptz);
DROP FUNCTION IF EXISTS public.claim_email_outbox_jobs(text, integer, integer, timestamptz);
DROP TABLE IF EXISTS public.media_retry_jobs;
DROP TABLE IF EXISTS public.email_outbox_jobs;
