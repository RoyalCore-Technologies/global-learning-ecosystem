-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: PAYOUT ARCHITECTURE & RESERVATIONS (016)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P2.4
-- ==============================================================================

DROP FUNCTION IF EXISTS public.transition_creator_payout_request(
  uuid, text, uuid, text, text, text, text, timestamptz
);
DROP FUNCTION IF EXISTS public.reserve_creator_payout_request(uuid, uuid, timestamptz);

DROP TRIGGER IF EXISTS trg_creator_payout_request_security ON public.creator_payout_requests;
DROP FUNCTION IF EXISTS public.enforce_creator_payout_request_security();

DROP TRIGGER IF EXISTS trg_creator_payout_audit_append_only ON public.creator_payout_audit_events;
DROP FUNCTION IF EXISTS public.prevent_creator_payout_audit_mutation();

DROP TABLE IF EXISTS public.creator_payout_audit_events;
DROP TABLE IF EXISTS public.creator_payout_requests;
DROP TABLE IF EXISTS public.creator_payout_provider_accounts;
