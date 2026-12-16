-- ==============================================================================
-- LEARNOVA PLATFORM — PERSISTENT CREATOR VERIFICATION & IMMUTABLE LEDGER (014)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P2.2 — Verification Requests & Multi-Currency Creator Ledger
-- Description: Establishes non-PII creator verification request workflow with
--              owner/admin RLS + anti-self-review triggers, and an append-only,
--              multi-currency creator ledger with settlement holds & reversals.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Persistent Non-PII Creator Verification Requests
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_role public.user_role NOT NULL DEFAULT 'CREATOR'
    CHECK (requested_role IN ('CREATOR', 'EDUCATOR', 'RESEARCHER')),
  affiliation text CHECK (affiliation IS NULL OR char_length(affiliation) <= 160),
  portfolio_url text CHECK (portfolio_url IS NULL OR char_length(portfolio_url) <= 300),
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  submitted_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  reviewed_at timestamptz,
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision_notes text CHECK (decision_notes IS NULL OR char_length(decision_notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT ck_verification_not_self_reviewed CHECK (reviewer_id IS NULL OR reviewer_id <> user_id),
  CONSTRAINT ck_verification_review_fields CHECK (
    (status = 'PENDING' AND reviewed_at IS NULL AND reviewer_id IS NULL)
    OR (status IN ('APPROVED', 'REJECTED') AND reviewed_at IS NOT NULL AND reviewer_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_creator_verification_pending_user
  ON public.creator_verification_requests(user_id)
  WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_creator_verification_requests_user
  ON public.creator_verification_requests(user_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_creator_verification_requests_status
  ON public.creator_verification_requests(status, submitted_at DESC);

-- Helper verifying caller is an active, unbanned, untombstoned platform administrator
CREATE OR REPLACE FUNCTION public.is_unbanned_active_admin()
RETURNS boolean AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'ADMIN'
      AND p.is_banned = false
      AND p.is_tombstoned = false
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

GRANT EXECUTE ON FUNCTION public.is_unbanned_active_admin() TO authenticated, service_role;

-- Trigger enforcing non-self-review, immutable review history, and active admin authority
CREATE OR REPLACE FUNCTION public.enforce_creator_verification_request_security()
RETURNS TRIGGER AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_service boolean := current_setting('role', true) IN ('service_role', 'supabase_admin');
  v_reviewer_valid boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.reviewer_id IS NOT NULL AND NEW.reviewer_id = NEW.user_id THEN
      RAISE EXCEPTION 'Security Violation: Applicants cannot review their own creator verification request.'
        USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_service THEN
      IF NEW.status <> 'PENDING' OR NEW.reviewer_id IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.decision_notes IS NOT NULL THEN
        RAISE EXCEPTION 'Security Violation: Submitted verification requests must initialize in PENDING state without review outcome.'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.status IN ('APPROVED', 'REJECTED') THEN
      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = NEW.reviewer_id
          AND p.role = 'ADMIN'
          AND p.is_banned = false
          AND p.is_tombstoned = false
      ) INTO v_reviewer_valid;

      IF NOT v_reviewer_valid THEN
        RAISE EXCEPTION 'Security Violation: Verification review requires an active platform administrator.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Preserve immutable audit history once decided
    IF OLD.status IN ('APPROVED', 'REJECTED') THEN
      RAISE EXCEPTION 'Security Violation: Finalized creator verification review decisions are immutable.'
        USING ERRCODE = '42501';
    END IF;

    -- Ownership & submission timestamp cannot be altered
    IF NEW.user_id <> OLD.user_id OR NEW.submitted_at <> OLD.submitted_at THEN
      RAISE EXCEPTION 'Security Violation: Request ownership and submission timestamp cannot be modified.'
        USING ERRCODE = '42501';
    END IF;

    -- Self-review forbidden
    IF NEW.reviewer_id IS NOT NULL AND NEW.reviewer_id = NEW.user_id THEN
      RAISE EXCEPTION 'Security Violation: Applicants cannot review their own creator verification request.'
        USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_service THEN
      -- Applicants cannot change review state; only active admins who are not the applicant may review
      IF v_caller IS NULL OR v_caller = OLD.user_id OR NOT public.is_unbanned_active_admin() THEN
        RAISE EXCEPTION 'Security Violation: Only active administrators may review verification requests.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NEW.status IN ('APPROVED', 'REJECTED') THEN
      IF NEW.reviewer_id IS NULL OR NEW.reviewed_at IS NULL THEN
        RAISE EXCEPTION 'Security Violation: Approved or rejected requests require reviewer_id and reviewed_at.'
          USING ERRCODE = '42501';
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = NEW.reviewer_id
          AND p.role = 'ADMIN'
          AND p.is_banned = false
          AND p.is_tombstoned = false
      ) INTO v_reviewer_valid;

      IF NOT v_reviewer_valid THEN
        RAISE EXCEPTION 'Security Violation: Reviewer must be an active unbanned platform administrator.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_creator_verification_security ON public.creator_verification_requests;
CREATE TRIGGER trg_creator_verification_security
  BEFORE INSERT OR UPDATE ON public.creator_verification_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_creator_verification_request_security();

ALTER TABLE public.creator_verification_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "creator_verification_select_own_or_admin" ON public.creator_verification_requests;
CREATE POLICY "creator_verification_select_own_or_admin"
  ON public.creator_verification_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_unbanned_active_admin());

DROP POLICY IF EXISTS "creator_verification_insert_own_pending" ON public.creator_verification_requests;
CREATE POLICY "creator_verification_insert_own_pending"
  ON public.creator_verification_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'PENDING'
    AND reviewer_id IS NULL
    AND reviewed_at IS NULL
    AND decision_notes IS NULL
  );

DROP POLICY IF EXISTS "creator_verification_update_admin_only" ON public.creator_verification_requests;
CREATE POLICY "creator_verification_update_admin_only"
  ON public.creator_verification_requests FOR UPDATE
  TO authenticated
  USING (
    status = 'PENDING'
    AND auth.uid() <> user_id
    AND public.is_unbanned_active_admin()
  )
  WITH CHECK (
    status IN ('APPROVED', 'REJECTED')
    AND reviewer_id = auth.uid()
    AND reviewer_id <> user_id
    AND public.is_unbanned_active_admin()
  );

GRANT SELECT, INSERT, UPDATE ON public.creator_verification_requests TO authenticated;
GRANT ALL ON public.creator_verification_requests TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Immutable Append-Only Multi-Currency Creator Ledger
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor_units bigint NOT NULL CHECK (amount_minor_units <> 0),
  gross_amount_minor_units bigint NOT NULL DEFAULT 0,
  platform_fee_minor_units bigint NOT NULL DEFAULT 0,
  entry_type text NOT NULL CHECK (entry_type IN (
    'EARNING_CREDIT',
    'REFUND_REVERSAL',
    'DISPUTE_HOLD',
    'DISPUTE_RELEASE',
    'DISPUTE_LOSS',
    'MANUAL_ADJUSTMENT',
    'PAYOUT_RESERVE',
    'PAYOUT_SETTLED',
    'PAYOUT_REVERSAL'
  )),
  source_transaction_id uuid REFERENCES public.payment_transactions(id) ON DELETE RESTRICT,
  source_webhook_event_id uuid REFERENCES public.payment_webhook_events(id) ON DELETE RESTRICT,
  original_entry_id uuid REFERENCES public.creator_ledger_entries(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  settlement_eligible_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT ck_ledger_earning_credit_reconciles CHECK (
    entry_type <> 'EARNING_CREDIT'
    OR (
      amount_minor_units > 0
      AND gross_amount_minor_units > 0
      AND platform_fee_minor_units >= 0
      AND amount_minor_units + platform_fee_minor_units = gross_amount_minor_units
    )
  ),
  CONSTRAINT ck_ledger_negative_entries CHECK (
    entry_type NOT IN ('REFUND_REVERSAL', 'DISPUTE_HOLD', 'DISPUTE_LOSS', 'PAYOUT_RESERVE')
    OR amount_minor_units < 0
  ),
  CONSTRAINT ck_ledger_positive_release_entries CHECK (
    entry_type NOT IN ('DISPUTE_RELEASE', 'PAYOUT_REVERSAL')
    OR amount_minor_units > 0
  ),
  CONSTRAINT ck_ledger_not_self_referential CHECK (
    original_entry_id IS NULL OR original_entry_id <> id
  ),
  CONSTRAINT ck_ledger_metadata_no_sensitive_data CHECK (
    NOT (metadata ?| ARRAY[
      'card', 'card_number', 'bank_account', 'iban', 'routing_number',
      'ssn', 'tin', 'pan', 'tax_id', 'gov_id', 'passport',
      'guardian_email', 'birth_year_month'
    ])
  )
);

CREATE INDEX IF NOT EXISTS idx_creator_ledger_creator_currency_created
  ON public.creator_ledger_entries(creator_id, currency, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_creator_ledger_creator_currency_settlement
  ON public.creator_ledger_entries(creator_id, currency, settlement_eligible_at);

CREATE INDEX IF NOT EXISTS idx_creator_ledger_source_tx
  ON public.creator_ledger_entries(source_transaction_id)
  WHERE source_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_creator_ledger_original_entry
  ON public.creator_ledger_entries(original_entry_id)
  WHERE original_entry_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.prevent_creator_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Security Violation: creator_ledger_entries is an append-only immutable financial ledger and cannot be %.', TG_OP
    USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_creator_ledger_append_only ON public.creator_ledger_entries;
CREATE TRIGGER trg_creator_ledger_append_only
  BEFORE UPDATE OR DELETE ON public.creator_ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_creator_ledger_mutation();

ALTER TABLE public.creator_ledger_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "creator_ledger_select_own_or_admin" ON public.creator_ledger_entries;
CREATE POLICY "creator_ledger_select_own_or_admin"
  ON public.creator_ledger_entries FOR SELECT
  TO authenticated
  USING (auth.uid() = creator_id OR public.is_unbanned_active_admin());

GRANT SELECT ON public.creator_ledger_entries TO authenticated;
GRANT ALL ON public.creator_ledger_entries TO service_role;

-- ------------------------------------------------------------------------------
-- 3. Atomic Idempotent Ledger Recording RPC & Settlement Guard
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_creator_ledger_entry(
  p_creator_id uuid,
  p_currency text,
  p_amount_minor_units bigint,
  p_entry_type text,
  p_idempotency_key text,
  p_gross_amount_minor_units bigint DEFAULT 0,
  p_platform_fee_minor_units bigint DEFAULT 0,
  p_source_transaction_id uuid DEFAULT NULL,
  p_source_webhook_event_id uuid DEFAULT NULL,
  p_original_entry_id uuid DEFAULT NULL,
  p_settlement_eligible_at timestamptz DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_currency text := upper(trim(COALESCE(p_currency, '')));
  v_effective_settlement timestamptz := COALESCE(p_settlement_eligible_at, timezone('utc'::text, now()));
  v_orig record;
  v_entry_id uuid;
BEGIN
  IF v_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid ISO-4217 currency code: %', p_currency USING ERRCODE = '22000';
  END IF;

  IF p_idempotency_key IS NULL OR trim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'idempotency_key is required for creator ledger entries' USING ERRCODE = '22000';
  END IF;

  -- Check existing idempotency match first
  SELECT id INTO v_entry_id
  FROM public.creator_ledger_entries
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'entry_id', v_entry_id
    );
  END IF;

  -- Validate original_entry_id currency, creator ownership, and settlement hold boundaries
  IF p_original_entry_id IS NOT NULL THEN
    SELECT id, creator_id, currency, settlement_eligible_at
    INTO v_orig
    FROM public.creator_ledger_entries
    WHERE id = p_original_entry_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Original ledger entry not found: %', p_original_entry_id USING ERRCODE = '22000';
    END IF;

    IF v_orig.creator_id <> p_creator_id OR v_orig.currency <> v_currency THEN
      RAISE EXCEPTION 'Security Violation: Compensating entry creator/currency must match original entry.'
        USING ERRCODE = '42501';
    END IF;

    -- Do not permit releasing held funds earlier than the original T+N settlement hold
    IF p_entry_type = 'DISPUTE_RELEASE' AND v_effective_settlement < v_orig.settlement_eligible_at THEN
      v_effective_settlement := v_orig.settlement_eligible_at;
    END IF;
  END IF;

  INSERT INTO public.creator_ledger_entries (
    creator_id,
    currency,
    amount_minor_units,
    gross_amount_minor_units,
    platform_fee_minor_units,
    entry_type,
    source_transaction_id,
    source_webhook_event_id,
    original_entry_id,
    idempotency_key,
    settlement_eligible_at,
    metadata
  ) VALUES (
    p_creator_id,
    v_currency,
    p_amount_minor_units,
    COALESCE(p_gross_amount_minor_units, 0),
    COALESCE(p_platform_fee_minor_units, 0),
    p_entry_type,
    p_source_transaction_id,
    p_source_webhook_event_id,
    p_original_entry_id,
    p_idempotency_key,
    v_effective_settlement,
    COALESCE(p_metadata, '{}'::jsonb)
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO v_entry_id;

  IF v_entry_id IS NULL THEN
    SELECT id INTO v_entry_id
    FROM public.creator_ledger_entries
    WHERE idempotency_key = p_idempotency_key;

    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'entry_id', v_entry_id
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'entry_id', v_entry_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_creator_ledger_entry FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.record_creator_ledger_entry TO service_role;

-- ------------------------------------------------------------------------------
-- 4. Multi-Currency Ledger Aggregation RPC (Indexed GROUP BY Currency)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_creator_ledger_balances(
  p_creator_id uuid,
  p_as_of timestamptz DEFAULT timezone('utc'::text, now())
)
RETURNS TABLE (
  currency text,
  gross_minor_units bigint,
  platform_fee_minor_units bigint,
  net_minor_units bigint,
  pending_settlement_minor_units bigint,
  held_minor_units bigint,
  reversed_minor_units bigint,
  available_balance_minor_units bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_service boolean := current_setting('role', true) IN ('service_role', 'supabase_admin');
BEGIN
  IF NOT v_is_service THEN
    IF v_caller IS NULL OR (v_caller <> p_creator_id AND NOT public.is_unbanned_active_admin()) THEN
      RAISE EXCEPTION 'Access Denied: Cannot query another creator financial ledger.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN QUERY
  WITH entry_rollup AS (
    SELECT
      e.currency,
      e.id,
      e.entry_type,
      e.amount_minor_units,
      e.gross_amount_minor_units,
      e.platform_fee_minor_units,
      e.settlement_eligible_at,
      e.original_entry_id,
      orig.settlement_eligible_at AS orig_settlement_eligible_at
    FROM public.creator_ledger_entries e
    LEFT JOIN public.creator_ledger_entries orig
      ON orig.id = e.original_entry_id
    WHERE e.creator_id = p_creator_id
  ),
  dispute_net AS (
    SELECT
      er.currency,
      COALESCE(SUM(CASE
        WHEN er.entry_type = 'DISPUTE_HOLD' THEN -er.amount_minor_units
        WHEN er.entry_type = 'DISPUTE_RELEASE' THEN -er.amount_minor_units
        ELSE 0
      END), 0)::bigint AS net_dispute_held
    FROM entry_rollup er
    GROUP BY er.currency
  )
  SELECT
    er.currency,
    COALESCE(SUM(er.gross_amount_minor_units), 0)::bigint AS gross_minor_units,
    COALESCE(SUM(er.platform_fee_minor_units), 0)::bigint AS platform_fee_minor_units,
    COALESCE(SUM(CASE
      WHEN er.entry_type IN ('EARNING_CREDIT', 'REFUND_REVERSAL', 'DISPUTE_LOSS', 'MANUAL_ADJUSTMENT')
        THEN er.amount_minor_units
      ELSE 0
    END), 0)::bigint AS net_minor_units,
    -- Pending settlement: unsettled EARNING_CREDIT or unsettled DISPUTE_RELEASE plus adjustments linked to unsettled credits
    COALESCE(SUM(CASE
      WHEN er.entry_type = 'EARNING_CREDIT' AND er.settlement_eligible_at > p_as_of
        THEN er.amount_minor_units
      WHEN er.entry_type = 'DISPUTE_RELEASE' AND er.settlement_eligible_at > p_as_of
        THEN er.amount_minor_units
      WHEN er.entry_type IN ('REFUND_REVERSAL', 'DISPUTE_HOLD', 'DISPUTE_RELEASE', 'DISPUTE_LOSS')
        AND er.orig_settlement_eligible_at IS NOT NULL
        AND er.orig_settlement_eligible_at > p_as_of
        THEN er.amount_minor_units
      ELSE 0
    END), 0)::bigint AS pending_settlement_minor_units,
    GREATEST(COALESCE(MAX(dn.net_dispute_held), 0), 0)::bigint AS held_minor_units,
    COALESCE(SUM(CASE
      WHEN er.entry_type IN ('REFUND_REVERSAL', 'DISPUTE_LOSS')
        THEN -er.amount_minor_units
      ELSE 0
    END), 0)::bigint AS reversed_minor_units,
    -- Available balance: all settled earnings + adjustments/holds not absorbed into an unsettled original entry.
    -- Intentionally NOT floored at 0 so negative balances from post-payout refunds/disputes stay visible.
    COALESCE(SUM(CASE
      WHEN er.entry_type = 'EARNING_CREDIT' AND er.settlement_eligible_at > p_as_of
        THEN 0
      WHEN er.entry_type = 'DISPUTE_RELEASE' AND er.settlement_eligible_at > p_as_of
        THEN 0
      WHEN er.entry_type IN ('REFUND_REVERSAL', 'DISPUTE_HOLD', 'DISPUTE_RELEASE', 'DISPUTE_LOSS')
        AND er.orig_settlement_eligible_at IS NOT NULL
        AND er.orig_settlement_eligible_at > p_as_of
        THEN 0
      ELSE er.amount_minor_units
    END), 0)::bigint AS available_balance_minor_units
  FROM entry_rollup er
  LEFT JOIN dispute_net dn ON dn.currency = er.currency
  GROUP BY er.currency
  ORDER BY er.currency ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_creator_ledger_balances FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_creator_ledger_balances TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. Extend Atomic Webhook RPC (013) to Record Multi-Currency Creator Ledger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_monetization_webhook(
  p_event_id uuid,
  p_user_id uuid,
  p_provider public.payment_provider,
  p_provider_transaction_id text DEFAULT NULL,
  p_amount_cents integer DEFAULT 0,
  p_currency text DEFAULT 'USD',
  p_tier text DEFAULT NULL,
  p_provider_subscription_id text DEFAULT NULL,
  p_provider_customer_id text DEFAULT NULL,
  p_current_period_start timestamptz DEFAULT NULL,
  p_current_period_end timestamptz DEFAULT NULL,
  p_cancel_at_period_end boolean DEFAULT false,
  p_subscription_status text DEFAULT NULL,
  p_entitlement_status text DEFAULT NULL,
  p_is_refund boolean DEFAULT false,
  p_is_partial_refund boolean DEFAULT false,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event record;
  v_subscription_id uuid := NULL;
  v_transaction_id uuid := NULL;
  v_entitlement_id uuid := NULL;
  v_tier text;
  v_features text[];
  v_entitlement_status text;
  v_sub_status public.subscription_status;
  v_creator_id uuid := NULL;
  v_hold_days integer := 7;
  v_fee_minor bigint;
  v_net_minor bigint;
  v_currency text := upper(trim(COALESCE(p_currency, 'USD')));
BEGIN
  SELECT * INTO v_event
  FROM public.payment_webhook_events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Webhook event not found'
    );
  END IF;

  IF v_event.status = 'SUCCESS' THEN
    RETURN jsonb_build_object(
      'success', true,
      'message', 'Event already processed successfully'
    );
  END IF;

  IF p_provider_subscription_id IS NOT NULL AND p_provider_subscription_id <> '' THEN
    v_sub_status := CASE
      WHEN p_subscription_status IN ('ACTIVE', 'PAST_DUE', 'CANCELED', 'INCOMPLETE')
        THEN p_subscription_status::public.subscription_status
      ELSE 'ACTIVE'::public.subscription_status
    END;

    INSERT INTO public.subscriptions (
      user_id,
      provider,
      provider_customer_id,
      provider_subscription_id,
      status,
      tier,
      current_period_start,
      current_period_end,
      cancel_at_period_end,
      created_at,
      updated_at
    ) VALUES (
      p_user_id,
      p_provider,
      COALESCE(p_provider_customer_id, ''),
      p_provider_subscription_id,
      v_sub_status,
      COALESCE(p_tier, 'PRO_LEARNER'),
      COALESCE(p_current_period_start, timezone('utc'::text, now())),
      COALESCE(p_current_period_end, timezone('utc'::text, now()) + interval '30 days'),
      COALESCE(p_cancel_at_period_end, false),
      timezone('utc'::text, now()),
      timezone('utc'::text, now())
    )
    ON CONFLICT (provider_subscription_id) DO UPDATE SET
      status = EXCLUDED.status,
      tier = COALESCE(EXCLUDED.tier, subscriptions.tier),
      current_period_start = COALESCE(EXCLUDED.current_period_start, subscriptions.current_period_start),
      current_period_end = COALESCE(EXCLUDED.current_period_end, subscriptions.current_period_end),
      cancel_at_period_end = EXCLUDED.cancel_at_period_end,
      updated_at = timezone('utc'::text, now())
    RETURNING id INTO v_subscription_id;
  END IF;

  IF p_provider_transaction_id IS NOT NULL AND p_provider_transaction_id <> '' THEN
    INSERT INTO public.payment_transactions (
      user_id,
      provider,
      provider_transaction_id,
      subscription_id,
      amount_cents,
      currency,
      status,
      metadata,
      created_at
    ) VALUES (
      p_user_id,
      p_provider,
      p_provider_transaction_id,
      v_subscription_id,
      p_amount_cents,
      v_currency,
      CASE
        WHEN p_is_refund THEN 'REFUNDED'
        WHEN v_sub_status = 'PAST_DUE' OR v_sub_status = 'INCOMPLETE' THEN 'PENDING'
        ELSE 'SUCCEEDED'
      END,
      COALESCE(p_metadata, '{}'::jsonb),
      timezone('utc'::text, now())
    )
    ON CONFLICT (provider_transaction_id) DO UPDATE SET
      status = EXCLUDED.status,
      metadata = EXCLUDED.metadata
    RETURNING id INTO v_transaction_id;
  END IF;

  -- P2.2 Multi-Currency Creator Ledger Sync (idempotent per transaction/webhook event)
  IF v_transaction_id IS NOT NULL
    AND p_amount_cents > 0
    AND p_metadata IS NOT NULL
    AND (p_metadata->>'creator_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  THEN
    v_creator_id := (p_metadata->>'creator_id')::uuid;
    v_hold_days := GREATEST(COALESCE((p_metadata->>'settlement_hold_days')::integer, 7), 0);
    v_fee_minor := ROUND(p_amount_cents * 0.15)::bigint;
    v_net_minor := p_amount_cents::bigint - v_fee_minor;

    IF v_net_minor > 0 THEN
      IF p_is_refund THEN
        PERFORM public.record_creator_ledger_entry(
          v_creator_id,
          v_currency,
          -v_net_minor,
          'REFUND_REVERSAL',
          'refund:' || p_provider::text || ':' || COALESCE(p_provider_transaction_id, v_transaction_id::text),
          -p_amount_cents::bigint,
          -v_fee_minor,
          v_transaction_id,
          p_event_id,
          NULL,
          timezone('utc'::text, now()),
          jsonb_build_object(
            'provider', p_provider::text,
            'is_partial_refund', COALESCE(p_is_partial_refund, false)
          )
        );
      ELSIF v_sub_status IS NULL OR v_sub_status NOT IN ('PAST_DUE', 'INCOMPLETE') THEN
        PERFORM public.record_creator_ledger_entry(
          v_creator_id,
          v_currency,
          v_net_minor,
          'EARNING_CREDIT',
          'earning:' || p_provider::text || ':' || COALESCE(p_provider_transaction_id, v_transaction_id::text),
          p_amount_cents::bigint,
          v_fee_minor,
          v_transaction_id,
          p_event_id,
          NULL,
          timezone('utc'::text, now()) + make_interval(days => v_hold_days),
          jsonb_build_object(
            'provider', p_provider::text,
            'course_id', p_metadata->>'course_id'
          )
        );
      END IF;
    END IF;
  END IF;

  IF p_is_refund AND NOT p_is_partial_refund THEN
    v_tier := 'FREE';
    v_entitlement_status := 'REVOKED';
  ELSIF p_subscription_status = 'CANCELED' AND NOT COALESCE(p_cancel_at_period_end, false) THEN
    v_tier := 'FREE';
    v_entitlement_status := 'REVOKED';
  ELSE
    v_tier := COALESCE(p_tier, 'PRO_LEARNER');
    v_entitlement_status := COALESCE(p_entitlement_status, 'ACTIVE');
  END IF;

  v_features := CASE v_tier
    WHEN 'ENTERPRISE' THEN ARRAY[
      'community_access', 'basic_courses', 'free_discussions',
      'pro_courses', 'ai_companion', 'offline_downloads',
      'course_creation', 'creator_analytics', 'community_hosting',
      'monetization_payouts', 'sso_saml', 'priority_support', 'dedicated_instance'
    ]
    WHEN 'CREATOR_PRO' THEN ARRAY[
      'community_access', 'basic_courses', 'free_discussions',
      'pro_courses', 'ai_companion', 'offline_downloads',
      'course_creation', 'creator_analytics', 'community_hosting',
      'monetization_payouts'
    ]
    WHEN 'PRO_LEARNER' THEN ARRAY[
      'community_access', 'basic_courses', 'free_discussions',
      'pro_courses', 'ai_companion', 'offline_downloads'
    ]
    ELSE ARRAY[
      'community_access', 'basic_courses', 'free_discussions'
    ]
  END;

  INSERT INTO public.user_entitlements (
    user_id,
    tier,
    features,
    status,
    active_subscription_id,
    expires_at,
    created_at,
    updated_at
  ) VALUES (
    p_user_id,
    v_tier,
    v_features,
    v_entitlement_status,
    v_subscription_id,
    p_current_period_end,
    timezone('utc'::text, now()),
    timezone('utc'::text, now())
  )
  ON CONFLICT (user_id) DO UPDATE SET
    tier = EXCLUDED.tier,
    features = EXCLUDED.features,
    status = EXCLUDED.status,
    active_subscription_id = COALESCE(EXCLUDED.active_subscription_id, user_entitlements.active_subscription_id),
    expires_at = COALESCE(EXCLUDED.expires_at, user_entitlements.expires_at),
    updated_at = timezone('utc'::text, now())
  RETURNING id INTO v_entitlement_id;

  UPDATE public.payment_webhook_events
  SET status = 'SUCCESS',
      processed_at = timezone('utc'::text, now()),
      error_message = NULL,
      last_attempted_at = timezone('utc'::text, now())
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_transaction_id,
    'subscription_id', v_subscription_id,
    'entitlement_id', v_entitlement_id
  );
END;
$$;
