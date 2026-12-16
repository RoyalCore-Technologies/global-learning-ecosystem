-- ==============================================================================
-- LEARNOVA PLATFORM — DURABLE WEBHOOK WORKER & DUAL-CONTROL ADJUSTMENTS (015)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P2.3 — Webhook Inbox Worker Leases & Dual-Admin Compensating Ledger
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Webhook Inbox Worker Lease & Dead-Letter Hardening
-- ------------------------------------------------------------------------------
ALTER TABLE public.payment_webhook_events
  ADD COLUMN IF NOT EXISTS locked_by text,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz,
  ADD COLUMN IF NOT EXISTS ordering_key text;

CREATE INDEX IF NOT EXISTS idx_payment_webhooks_stale_processing
  ON public.payment_webhook_events(locked_at)
  WHERE status = 'PROCESSING';

CREATE INDEX IF NOT EXISTS idx_payment_webhooks_ordering_pending
  ON public.payment_webhook_events(ordering_key, created_at)
  WHERE status IN ('RECEIVED', 'PROCESSING', 'RETRY_PENDING') AND ordering_key IS NOT NULL;

-- Atomic stale-lease recovery and skip-locked batch claim RPC.
-- Guarantees single-consumer ownership per event and preserves per-ordering_key FIFO ordering.
CREATE OR REPLACE FUNCTION public.claim_pending_webhook_events(
  p_worker_id text,
  p_batch_size integer DEFAULT 10,
  p_lease_seconds integer DEFAULT 60,
  p_now timestamptz DEFAULT timezone('utc'::text, now())
)
RETURNS TABLE (
  id uuid,
  provider public.payment_provider,
  provider_event_id text,
  event_type text,
  payload jsonb,
  retry_count integer,
  ordering_key text,
  created_at timestamptz,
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
  -- 1. Recover abandoned PROCESSING leases from crashed workers
  WITH recovered AS (
    UPDATE public.payment_webhook_events e
    SET status = 'RETRY_PENDING',
        retry_count = e.retry_count + 1,
        next_retry_at = p_now,
        locked_by = NULL,
        locked_at = NULL,
        error_message = COALESCE(e.error_message, 'Recovered abandoned worker lease after worker timeout/crash')
    WHERE e.status = 'PROCESSING'
      AND (e.locked_at IS NULL OR e.locked_at < p_now - make_interval(secs => v_lease_secs))
    RETURNING e.id
  )
  SELECT COUNT(*)::integer INTO v_recovered FROM recovered;

  -- 2. Claim ready events in arrival order using FOR UPDATE SKIP LOCKED,
  --    while ensuring we do not overtake an earlier unprocessed event sharing the same ordering_key.
  RETURN QUERY
  WITH candidate AS (
    SELECT e.id
    FROM public.payment_webhook_events e
    WHERE e.status IN ('RECEIVED', 'RETRY_PENDING')
      AND (e.next_retry_at IS NULL OR e.next_retry_at <= p_now)
      AND (
        e.ordering_key IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM public.payment_webhook_events prev
          WHERE prev.ordering_key = e.ordering_key
            AND prev.status IN ('RECEIVED', 'PROCESSING', 'RETRY_PENDING')
            AND (prev.created_at, prev.id) < (e.created_at, e.id)
        )
      )
    ORDER BY e.created_at ASC, e.id ASC
    FOR UPDATE SKIP LOCKED
    LIMIT v_limit
  ),
  claimed AS (
    UPDATE public.payment_webhook_events e
    SET status = 'PROCESSING',
        locked_by = p_worker_id,
        locked_at = p_now,
        last_attempted_at = p_now
    FROM candidate c
    WHERE e.id = c.id
    RETURNING e.id, e.provider, e.provider_event_id, e.event_type, e.payload,
              e.retry_count, e.ordering_key, e.created_at
  )
  SELECT cl.id, cl.provider, cl.provider_event_id, cl.event_type, cl.payload,
         cl.retry_count, cl.ordering_key, cl.created_at, v_recovered
  FROM claimed cl
  ORDER BY cl.created_at ASC, cl.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_pending_webhook_events FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.claim_pending_webhook_events TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Dual-Control Creator Manual Adjustment Requests
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_ledger_adjustment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor_units bigint NOT NULL CHECK (amount_minor_units <> 0),
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 10 AND char_length(reason) <= 500),
  source_reference text NOT NULL CHECK (char_length(trim(source_reference)) >= 3 AND char_length(source_reference) <= 160),
  source_transaction_id uuid REFERENCES public.payment_transactions(id) ON DELETE RESTRICT,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  requested_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_at timestamptz,
  rejected_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  rejected_at timestamptz,
  decision_notes text CHECK (decision_notes IS NULL OR char_length(decision_notes) <= 500),
  status text NOT NULL DEFAULT 'PENDING_APPROVAL'
    CHECK (status IN ('PENDING_APPROVAL', 'APPROVED_POSTED', 'REJECTED')),
  posted_ledger_entry_id uuid REFERENCES public.creator_ledger_entries(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT ck_adj_dual_admin_not_self CHECK (
    approved_by IS NULL OR approved_by <> requested_by
  ),
  CONSTRAINT ck_adj_reject_not_self CHECK (
    rejected_by IS NULL OR rejected_by <> requested_by
  ),
  CONSTRAINT ck_adj_admins_not_target_creator CHECK (
    creator_id <> requested_by
    AND (approved_by IS NULL OR creator_id <> approved_by)
  ),
  CONSTRAINT ck_adj_state_fields CHECK (
    (status = 'PENDING_APPROVAL' AND approved_by IS NULL AND approved_at IS NULL AND rejected_by IS NULL AND rejected_at IS NULL AND posted_ledger_entry_id IS NULL)
    OR (status = 'APPROVED_POSTED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND posted_ledger_entry_id IS NOT NULL AND rejected_by IS NULL)
    OR (status = 'REJECTED' AND rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND approved_by IS NULL AND posted_ledger_entry_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_creator_adj_requests_status
  ON public.creator_ledger_adjustment_requests(status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_creator_adj_requests_creator
  ON public.creator_ledger_adjustment_requests(creator_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_dual_control_adjustment_security()
RETURNS TRIGGER AS $$
DECLARE
  v_req_admin boolean := false;
  v_app_admin boolean := false;
  v_ledger record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'PENDING_APPROVAL'
      OR NEW.approved_by IS NOT NULL
      OR NEW.approved_at IS NOT NULL
      OR NEW.rejected_by IS NOT NULL
      OR NEW.rejected_at IS NOT NULL
      OR NEW.posted_ledger_entry_id IS NOT NULL
    THEN
      RAISE EXCEPTION 'Security Violation: Manual adjustment requests must start in PENDING_APPROVAL without approval or posted ledger entry.'
        USING ERRCODE = '42501';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = NEW.requested_by
        AND p.role = 'ADMIN'
        AND p.is_banned = false
        AND p.is_tombstoned = false
    ) INTO v_req_admin;

    IF NOT v_req_admin THEN
      RAISE EXCEPTION 'Security Violation: Manual adjustment requester must be an active unbanned administrator.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.creator_id = NEW.requested_by THEN
      RAISE EXCEPTION 'Security Violation: Administrators cannot request manual ledger adjustments for their own creator account.'
        USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('APPROVED_POSTED', 'REJECTED') THEN
      RAISE EXCEPTION 'Security Violation: Finalized manual adjustment requests are immutable.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.creator_id <> OLD.creator_id
      OR NEW.currency <> OLD.currency
      OR NEW.amount_minor_units <> OLD.amount_minor_units
      OR NEW.reason <> OLD.reason
      OR NEW.source_reference <> OLD.source_reference
      OR NEW.requested_by <> OLD.requested_by
      OR NEW.requested_at <> OLD.requested_at
    THEN
      RAISE EXCEPTION 'Security Violation: Immutable request terms cannot be altered during review.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status = 'APPROVED_POSTED' THEN
      IF NEW.approved_by IS NULL OR NEW.approved_by = OLD.requested_by OR NEW.approved_by = OLD.creator_id THEN
        RAISE EXCEPTION 'Security Violation: Dual-control requires a second distinct administrator who is not the creator.'
          USING ERRCODE = '42501';
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = NEW.approved_by
          AND p.role = 'ADMIN'
          AND p.is_banned = false
          AND p.is_tombstoned = false
      ) INTO v_app_admin;

      IF NOT v_app_admin THEN
        RAISE EXCEPTION 'Security Violation: Approving administrator must be active and unbanned.'
          USING ERRCODE = '42501';
      END IF;

      SELECT id, creator_id, currency, amount_minor_units, entry_type
      INTO v_ledger
      FROM public.creator_ledger_entries
      WHERE id = NEW.posted_ledger_entry_id;

      IF NOT FOUND
        OR v_ledger.entry_type <> 'MANUAL_ADJUSTMENT'
        OR v_ledger.creator_id <> NEW.creator_id
        OR v_ledger.currency <> NEW.currency
        OR v_ledger.amount_minor_units <> NEW.amount_minor_units
      THEN
        RAISE EXCEPTION 'Accounting Invariant Violation: posted_ledger_entry_id must reference matching MANUAL_ADJUSTMENT ledger entry.'
          USING ERRCODE = '22000';
      END IF;
    ELSIF NEW.status = 'REJECTED' THEN
      IF NEW.rejected_by IS NULL OR NEW.rejected_by = OLD.requested_by THEN
        RAISE EXCEPTION 'Security Violation: Rejection requires a second distinct administrator.'
          USING ERRCODE = '42501';
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = NEW.rejected_by
          AND p.role = 'ADMIN'
          AND p.is_banned = false
          AND p.is_tombstoned = false
      ) INTO v_app_admin;

      IF NOT v_app_admin THEN
        RAISE EXCEPTION 'Security Violation: Reviewing administrator must be active and unbanned.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_creator_adj_dual_control ON public.creator_ledger_adjustment_requests;
CREATE TRIGGER trg_creator_adj_dual_control
  BEFORE INSERT OR UPDATE ON public.creator_ledger_adjustment_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_dual_control_adjustment_security();

ALTER TABLE public.creator_ledger_adjustment_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "creator_adj_select_admin_only" ON public.creator_ledger_adjustment_requests;
CREATE POLICY "creator_adj_select_admin_only"
  ON public.creator_ledger_adjustment_requests FOR SELECT
  TO authenticated
  USING (public.is_unbanned_active_admin());

DROP POLICY IF EXISTS "creator_adj_insert_admin_only" ON public.creator_ledger_adjustment_requests;
CREATE POLICY "creator_adj_insert_admin_only"
  ON public.creator_ledger_adjustment_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    requested_by = auth.uid()
    AND requested_by <> creator_id
    AND status = 'PENDING_APPROVAL'
    AND public.is_unbanned_active_admin()
  );

GRANT SELECT, INSERT ON public.creator_ledger_adjustment_requests TO authenticated;
GRANT ALL ON public.creator_ledger_adjustment_requests TO service_role;

-- Atomic Dual-Control Approval & Ledger Posting RPC
CREATE OR REPLACE FUNCTION public.approve_creator_ledger_adjustment(
  p_request_id uuid,
  p_approver_id uuid,
  p_decision_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req record;
  v_app_valid boolean := false;
  v_req_valid boolean := false;
  v_entry_res jsonb;
  v_entry_id uuid;
  v_now timestamptz := timezone('utc'::text, now());
BEGIN
  SELECT * INTO v_req
  FROM public.creator_ledger_adjustment_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Manual adjustment request not found: %', p_request_id USING ERRCODE = '22000';
  END IF;

  IF v_req.status <> 'PENDING_APPROVAL' THEN
    RAISE EXCEPTION 'Manual adjustment request already finalized with status %.', v_req.status USING ERRCODE = '22000';
  END IF;

  IF p_approver_id IS NULL OR p_approver_id = v_req.requested_by OR p_approver_id = v_req.creator_id THEN
    RAISE EXCEPTION 'Security Violation: Dual-control approval requires a distinct active administrator.'
      USING ERRCODE = '42501';
  END IF;

  -- Verify BOTH requester and approver are still active unbanned admins at approval time
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_req.requested_by AND p.role = 'ADMIN' AND p.is_banned = false AND p.is_tombstoned = false
  ) INTO v_req_valid;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_approver_id AND p.role = 'ADMIN' AND p.is_banned = false AND p.is_tombstoned = false
  ) INTO v_app_valid;

  IF NOT v_req_valid OR NOT v_app_valid THEN
    RAISE EXCEPTION 'Security Violation: Both requester and approver must be active unbanned administrators.'
      USING ERRCODE = '42501';
  END IF;

  -- Post append-only MANUAL_ADJUSTMENT ledger entry idempotently
  v_entry_res := public.record_creator_ledger_entry(
    v_req.creator_id,
    v_req.currency,
    v_req.amount_minor_units,
    'MANUAL_ADJUSTMENT',
    'manual_adj:' || v_req.id::text,
    0,
    0,
    v_req.source_transaction_id,
    NULL,
    NULL,
    v_now,
    jsonb_build_object(
      'adjustment_request_id', v_req.id,
      'source_reference', v_req.source_reference,
      'requested_by', v_req.requested_by,
      'approved_by', p_approver_id
    )
  );

  v_entry_id := (v_entry_res->>'entry_id')::uuid;

  UPDATE public.creator_ledger_adjustment_requests
  SET status = 'APPROVED_POSTED',
      approved_by = p_approver_id,
      approved_at = v_now,
      decision_notes = p_decision_notes,
      posted_ledger_entry_id = v_entry_id,
      updated_at = v_now
  WHERE id = v_req.id;

  INSERT INTO public.system_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_approver_id,
    'MANUAL_LEDGER_ADJUSTMENT_APPROVED',
    'CREATOR_LEDGER',
    v_req.id,
    jsonb_build_object(
      'creator_id', v_req.creator_id,
      'currency', v_req.currency,
      'amount_minor_units', v_req.amount_minor_units,
      'requested_by', v_req.requested_by,
      'approved_by', p_approver_id,
      'posted_ledger_entry_id', v_entry_id,
      'source_reference', v_req.source_reference
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'request_id', v_req.id,
    'ledger_entry_id', v_entry_id,
    'status', 'APPROVED_POSTED'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_creator_ledger_adjustment FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.approve_creator_ledger_adjustment TO service_role;
