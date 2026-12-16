-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: CREATOR VERIFICATION & IMMUTABLE LEDGER (014)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P2.2 — Verification Requests & Multi-Currency Creator Ledger
-- ==============================================================================

DROP FUNCTION IF EXISTS public.get_creator_ledger_balances(uuid, timestamptz);

DROP FUNCTION IF EXISTS public.record_creator_ledger_entry(
  uuid, text, bigint, text, text, bigint, bigint, uuid, uuid, uuid, timestamptz, jsonb
);

DROP TRIGGER IF EXISTS trg_creator_ledger_append_only ON public.creator_ledger_entries;
DROP FUNCTION IF EXISTS public.prevent_creator_ledger_mutation();
DROP TABLE IF EXISTS public.creator_ledger_entries;

DROP TRIGGER IF EXISTS trg_creator_verification_security ON public.creator_verification_requests;
DROP FUNCTION IF EXISTS public.enforce_creator_verification_request_security();
DROP TABLE IF EXISTS public.creator_verification_requests;
DROP FUNCTION IF EXISTS public.is_unbanned_active_admin();
