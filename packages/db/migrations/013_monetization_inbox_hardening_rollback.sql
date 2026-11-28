-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: MONETIZATION INBOX HARDENING (013)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P1 — Live Provider Payment & Webhook Credentialing (Phase 1)
-- ==============================================================================

-- 1. Drop Stored Procedure
DROP FUNCTION IF EXISTS public.process_monetization_webhook(
  uuid, uuid, public.payment_provider, text, integer, text, text, text, text,
  timestamptz, timestamptz, boolean, text, text, boolean, boolean, jsonb
);

-- 2. Drop Polling Index
DROP INDEX IF EXISTS public.idx_payment_webhooks_inbox_poll;

-- 3. Drop Telemetry and Retry Scheduling Columns
ALTER TABLE public.payment_webhook_events
  DROP COLUMN IF EXISTS retry_count,
  DROP COLUMN IF EXISTS next_retry_at,
  DROP COLUMN IF EXISTS last_attempted_at;

-- 4. Revert Webhook Event Status Check Constraint and Default
-- Update non-legacy statuses to FAILED to avoid constraint violations during revert
UPDATE public.payment_webhook_events
SET status = 'FAILED'
WHERE status NOT IN ('PROCESSING', 'SUCCESS', 'DUPLICATE', 'FAILED', 'IGNORED');

ALTER TABLE public.payment_webhook_events
  DROP CONSTRAINT IF EXISTS payment_webhook_events_status_check;

ALTER TABLE public.payment_webhook_events
  ADD CONSTRAINT payment_webhook_events_status_check
  CHECK (status IN ('PROCESSING', 'SUCCESS', 'DUPLICATE', 'FAILED', 'IGNORED'));

ALTER TABLE public.payment_webhook_events
  ALTER COLUMN status SET DEFAULT 'PROCESSING';
