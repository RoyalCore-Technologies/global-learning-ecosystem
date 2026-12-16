-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: WEBHOOK WORKER & DUAL-CONTROL ADJUSTMENTS (015)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P2.3
-- ==============================================================================

DROP FUNCTION IF EXISTS public.approve_creator_ledger_adjustment(uuid, uuid, text);
DROP TRIGGER IF EXISTS trg_creator_adj_dual_control ON public.creator_ledger_adjustment_requests;
DROP FUNCTION IF EXISTS public.enforce_dual_control_adjustment_security();
DROP TABLE IF EXISTS public.creator_ledger_adjustment_requests;

DROP FUNCTION IF EXISTS public.claim_pending_webhook_events(text, integer, integer, timestamptz);
DROP INDEX IF EXISTS public.idx_payment_webhooks_ordering_pending;
DROP INDEX IF EXISTS public.idx_payment_webhooks_stale_processing;

ALTER TABLE public.payment_webhook_events
  DROP COLUMN IF EXISTS locked_by,
  DROP COLUMN IF EXISTS locked_at,
  DROP COLUMN IF EXISTS dead_lettered_at,
  DROP COLUMN IF EXISTS ordering_key;
