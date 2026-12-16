-- ==============================================================================
-- LEARNOVA PLATFORM — PROVIDER-INDEPENDENT PAYOUT ARCHITECTURE & RESERVATIONS (016)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P2.4 — Payout State Machine, Concurrency Locks & Safe Isolation
-- Description: Adds non-PII provider onboarding registry, payout request state
--              machine with advisory-lock atomic ledger reservation/reversal RPCs,
--              simulation isolation constraints, and immutable audit events.
--              NOTE: Real payout execution stays LOCKED (payouts_enabled = false).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Non-PII Provider Onboarding Status Registry (No Bank/Tax/KYC Documents)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_payout_provider_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_code text NOT NULL CHECK (provider_code IN (
    'UNCONFIGURED',
    'STRIPE_CONNECT_STUB',
    'RAZORPAY_ROUTE_STUB'
  )),
  onboarding_status text NOT NULL DEFAULT 'NOT_STARTED' CHECK (onboarding_status IN (
    'NOT_STARTED',
    'PENDING_EXTERNAL_ONBOARDING',
    'RESTRICTED',
    'ACTIVE'
  )),
  payouts_enabled boolean NOT NULL DEFAULT false,
  is_simulation boolean NOT NULL DEFAULT false CHECK (is_simulation = false),
  requirements_pending text[] NOT NULL DEFAULT ARRAY[
    'PSP_UNDERWRITING_REQUIRED',
    'LEGAL_TAX_COMPLIANCE_REQUIRED'
  ]::text[],
  external_account_ref text CHECK (
    external_account_ref IS NULL OR char_length(external_account_ref) <= 128
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (creator_id, provider_code)
);

CREATE INDEX IF NOT EXISTS idx_creator_payout_provider_accounts_creator
  ON public.creator_payout_provider_accounts(creator_id, provider_code);

ALTER TABLE public.creator_payout_provider_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payout_provider_accounts_select_own_or_admin" ON public.creator_payout_provider_accounts;
CREATE POLICY "payout_provider_accounts_select_own_or_admin"
  ON public.creator_payout_provider_accounts FOR SELECT
  TO authenticated
  USING (auth.uid() = creator_id OR public.is_unbanned_active_admin());

DROP POLICY IF EXISTS "payout_provider_accounts_service_role_all" ON public.creator_payout_provider_accounts;
CREATE POLICY "payout_provider_accounts_service_role_all"
  ON public.creator_payout_provider_accounts FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON public.creator_payout_provider_accounts TO authenticated;
GRANT ALL ON public.creator_payout_provider_accounts TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Payout Request State Machine & Idempotent Reservation Records
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_payout_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor_units bigint NOT NULL CHECK (amount_minor_units > 0),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
    'INELIGIBLE',
    'DRAFT',
    'PENDING_REVIEW',
    'APPROVED',
    'PROVIDER_PENDING',
    'COMPLETED',
    'FAILED',
    'CANCELLED'
  )),
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) >= 3),
  provider_code text NOT NULL DEFAULT 'UNCONFIGURED' CHECK (provider_code IN (
    'UNCONFIGURED',
    'STRIPE_CONNECT_STUB',
    'RAZORPAY_ROUTE_STUB',
    'SIMULATED_TEST_PAYOUT'
  )),
  execution_mode text NOT NULL DEFAULT 'PRODUCTION' CHECK (execution_mode IN (
    'PRODUCTION',
    'SIMULATION'
  )),
  is_simulation boolean NOT NULL DEFAULT false,
  provider_payout_reference text,
  reconciliation_reference text NOT NULL CHECK (char_length(trim(reconciliation_reference)) >= 3),
  reserved_ledger_entry_id uuid REFERENCES public.creator_ledger_entries(id) ON DELETE RESTRICT,
  reversal_ledger_entry_id uuid REFERENCES public.creator_ledger_entries(id) ON DELETE RESTRICT,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  cancelled_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  cancelled_at timestamptz,
  provider_dispatched_at timestamptz,
  completed_at timestamptz,
  failed_at timestamptz,
  failure_code text CHECK (failure_code IS NULL OR char_length(failure_code) <= 80),
  failure_message text CHECK (failure_message IS NULL OR char_length(failure_message) <= 500),
  eligibility_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  policy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT ck_payout_req_simulation_isolation CHECK (
    (
      is_simulation = false
      AND execution_mode = 'PRODUCTION'
      AND provider_code <> 'SIMULATED_TEST_PAYOUT'
    )
    OR (
      is_simulation = true
      AND execution_mode = 'SIMULATION'
      AND provider_code = 'SIMULATED_TEST_PAYOUT'
      AND reserved_ledger_entry_id IS NULL
      AND reversal_ledger_entry_id IS NULL
    )
  ),
  CONSTRAINT ck_payout_req_not_self_reviewed CHECK (
    reviewed_by IS NULL OR reviewed_by <> creator_id
  ),
  CONSTRAINT ck_payout_req_reversal_requires_reserve CHECK (
    reversal_ledger_entry_id IS NULL OR reserved_ledger_entry_id IS NOT NULL
  ),
  CONSTRAINT ck_payout_req_no_pii CHECK (
    NOT (eligibility_snapshot ?| ARRAY[
      'card', 'card_number', 'bank_account', 'iban', 'routing_number',
      'ssn', 'tin', 'pan', 'tax_id', 'gov_id', 'passport',
      'guardian_email', 'birth_year_month'
    ])
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_creator_payout_provider_ref
  ON public.creator_payout_requests(provider_code, provider_payout_reference)
  WHERE provider_payout_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_creator_payout_requests_creator_currency
  ON public.creator_payout_requests(creator_id, currency, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_creator_payout_requests_status
  ON public.creator_payout_requests(status, created_at DESC);

ALTER TABLE public.creator_payout_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payout_requests_select_own_or_admin" ON public.creator_payout_requests;
CREATE POLICY "payout_requests_select_own_or_admin"
  ON public.creator_payout_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = creator_id OR public.is_unbanned_active_admin());

DROP POLICY IF EXISTS "payout_requests_service_role_all" ON public.creator_payout_requests;
CREATE POLICY "payout_requests_service_role_all"
  ON public.creator_payout_requests FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON public.creator_payout_requests TO authenticated;
GRANT ALL ON public.creator_payout_requests TO service_role;

-- ------------------------------------------------------------------------------
-- 3. Immutable Append-Only Payout State Audit History
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_payout_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_request_id uuid NOT NULL REFERENCES public.creator_payout_requests(id) ON DELETE RESTRICT,
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  from_status text,
  to_status text NOT NULL CHECK (to_status IN (
    'INELIGIBLE',
    'DRAFT',
    'PENDING_REVIEW',
    'APPROVED',
    'PROVIDER_PENDING',
    'COMPLETED',
    'FAILED',
    'CANCELLED'
  )),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_type text NOT NULL CHECK (actor_type IN (
    'CREATOR',
    'ADMIN',
    'SYSTEM',
    'PROVIDER_WEBHOOK',
    'SIMULATOR'
  )),
  is_simulation boolean NOT NULL DEFAULT false,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_creator_payout_audit_events_request
  ON public.creator_payout_audit_events(payout_request_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.prevent_creator_payout_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Security Violation: creator_payout_audit_events is append-only and cannot be %.', TG_OP
    USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_creator_payout_audit_append_only ON public.creator_payout_audit_events;
CREATE TRIGGER trg_creator_payout_audit_append_only
  BEFORE UPDATE OR DELETE ON public.creator_payout_audit_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_creator_payout_audit_mutation();

ALTER TABLE public.creator_payout_audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payout_audit_select_own_or_admin" ON public.creator_payout_audit_events;
CREATE POLICY "payout_audit_select_own_or_admin"
  ON public.creator_payout_audit_events FOR SELECT
  TO authenticated
  USING (auth.uid() = creator_id OR public.is_unbanned_active_admin());

DROP POLICY IF EXISTS "payout_audit_service_role_all" ON public.creator_payout_audit_events;
CREATE POLICY "payout_audit_service_role_all"
  ON public.creator_payout_audit_events FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON public.creator_payout_audit_events TO authenticated;
GRANT ALL ON public.creator_payout_audit_events TO service_role;

-- ------------------------------------------------------------------------------
-- 4. Server-Authoritative State Transition Guard Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_creator_payout_request_security()
RETURNS TRIGGER AS $$
DECLARE
  v_admin_ok boolean := false;
  v_provider_ready boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('DRAFT', 'INELIGIBLE') THEN
      RAISE EXCEPTION 'Security Violation: Payout requests must initialize as DRAFT or INELIGIBLE.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.reserved_ledger_entry_id IS NOT NULL OR NEW.reversal_ledger_entry_id IS NOT NULL THEN
      RAISE EXCEPTION 'Security Violation: Ledger reservations cannot be pre-attached at creation.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.creator_id <> NEW.creator_id
      OR OLD.currency <> NEW.currency
      OR OLD.amount_minor_units <> NEW.amount_minor_units
      OR OLD.idempotency_key <> NEW.idempotency_key
      OR OLD.provider_code <> NEW.provider_code
      OR OLD.is_simulation <> NEW.is_simulation
      OR OLD.execution_mode <> NEW.execution_mode
      OR OLD.reconciliation_reference <> NEW.reconciliation_reference
    THEN
      RAISE EXCEPTION 'Security Violation: Immutable payout request core fields cannot be altered.'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status = NEW.status THEN
      RETURN NEW;
    END IF;

    -- Terminal states are strictly closed
    IF OLD.status IN ('INELIGIBLE', 'COMPLETED', 'FAILED', 'CANCELLED') THEN
      RAISE EXCEPTION 'State Violation: Cannot transition out of terminal payout status %.', OLD.status
        USING ERRCODE = '22000';
    END IF;

    -- Allowed directed transition graph
    IF (OLD.status = 'DRAFT' AND NEW.status NOT IN ('PENDING_REVIEW', 'CANCELLED'))
      OR (OLD.status = 'PENDING_REVIEW' AND NEW.status NOT IN ('APPROVED', 'CANCELLED', 'FAILED'))
      OR (OLD.status = 'APPROVED' AND NEW.status NOT IN ('PROVIDER_PENDING', 'CANCELLED', 'FAILED'))
      OR (OLD.status = 'PROVIDER_PENDING' AND NEW.status NOT IN ('COMPLETED', 'FAILED'))
    THEN
      RAISE EXCEPTION 'State Violation: Invalid payout state transition from % to %.', OLD.status, NEW.status
        USING ERRCODE = '22000';
    END IF;

    -- Admin approval check
    IF NEW.status = 'APPROVED' THEN
      IF NEW.reviewed_by IS NULL OR NEW.reviewed_by = OLD.creator_id THEN
        RAISE EXCEPTION 'Security Violation: Payout approval requires a distinct active administrator.'
          USING ERRCODE = '42501';
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = NEW.reviewed_by
          AND p.role = 'ADMIN'
          AND p.is_banned = false
          AND p.is_tombstoned = false
      ) INTO v_admin_ok;

      IF NOT v_admin_ok THEN
        RAISE EXCEPTION 'Security Violation: Approving administrator is missing, banned, or demoted.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    -- Real-provider fail-closed lock: production requests NEVER reach PROVIDER_PENDING or COMPLETED
    -- without an active, payouts_enabled provider onboarding record.
    IF NEW.is_simulation = false AND NEW.status IN ('PROVIDER_PENDING', 'COMPLETED') THEN
      SELECT EXISTS (
        SELECT 1 FROM public.creator_payout_provider_accounts a
        WHERE a.creator_id = NEW.creator_id
          AND a.provider_code = NEW.provider_code
          AND a.onboarding_status = 'ACTIVE'
          AND a.payouts_enabled = true
          AND a.is_simulation = false
      ) INTO v_provider_ready;

      IF NOT v_provider_ready THEN
        RAISE EXCEPTION 'Security Violation: Real payout transfers are locked until PSP onboarding and approval gates are active.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_creator_payout_request_security ON public.creator_payout_requests;
CREATE TRIGGER trg_creator_payout_request_security
  BEFORE INSERT OR UPDATE ON public.creator_payout_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_creator_payout_request_security();

-- ------------------------------------------------------------------------------
-- 5. Concurrency-Safe Atomic Reservation & Reversal RPCs (service_role only)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reserve_creator_payout_request(
  p_request_id uuid,
  p_actor_id uuid,
  p_now timestamptz DEFAULT timezone('utc'::text, now())
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req record;
  v_profile record;
  v_safety record;
  v_avail bigint := 0;
  v_reserve_res jsonb;
  v_reserve_id uuid := NULL;
BEGIN
  SELECT * INTO v_req
  FROM public.creator_payout_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found: %', p_request_id USING ERRCODE = '22000';
  END IF;

  -- Advisory transaction lock serializes concurrent reservations per (creator_id, currency)
  PERFORM pg_advisory_xact_lock(hashtext(v_req.creator_id::text || ':' || v_req.currency));

  -- Re-fetch after advisory lock inside same tx snapshot
  SELECT * INTO v_req
  FROM public.creator_payout_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.status = 'PENDING_REVIEW' THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'request_id', v_req.id,
      'status', v_req.status,
      'reserved_ledger_entry_id', v_req.reserved_ledger_entry_id
    );
  END IF;

  IF v_req.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'State Violation: Only DRAFT payout requests can reserve funds (current: %).', v_req.status
      USING ERRCODE = '22000';
  END IF;

  IF p_actor_id IS NULL OR p_actor_id <> v_req.creator_id THEN
    RAISE EXCEPTION 'Security Violation: Only the creator owner may submit a payout reservation.'
      USING ERRCODE = '42501';
  END IF;

  -- Authoritative server-side creator eligibility & DOB re-check
  SELECT id, role, verification_status, age_bracket, is_banned, is_tombstoned
  INTO v_profile
  FROM public.profiles
  WHERE id = v_req.creator_id;

  IF NOT FOUND
    OR v_profile.is_banned = true
    OR v_profile.is_tombstoned = true
    OR v_profile.age_bracket <> 'ADULT'
    OR v_profile.verification_status <> 'VERIFIED'
    OR v_profile.role NOT IN ('CREATOR', 'EDUCATOR', 'RESEARCHER', 'ADMIN')
  THEN
    RAISE EXCEPTION 'Security Violation: Creator profile is not eligible to submit payout reservations.'
      USING ERRCODE = '42501';
  END IF;

  SELECT age_assurance_level, birth_year_month
  INTO v_safety
  FROM public.profile_safety_settings
  WHERE user_id = v_req.creator_id;

  IF NOT FOUND
    OR v_safety.age_assurance_level IS NULL
    OR v_safety.age_assurance_level NOT IN ('DECLARED', 'INSTITUTIONAL_VERIFIED', 'THIRD_PARTY_ATTESTED')
    OR (v_safety.birth_year_month IS NOT NULL AND public.calculate_conservative_age(v_safety.birth_year_month) < 18)
  THEN
    RAISE EXCEPTION 'Security Violation: Adult age assurance failed or contradicted birth date on payout reservation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_req.is_simulation = false THEN
    SELECT COALESCE(b.available_balance_minor_units, 0)
    INTO v_avail
    FROM public.get_creator_ledger_balances(v_req.creator_id, p_now) b
    WHERE b.currency = v_req.currency;

    v_avail := COALESCE(v_avail, 0);

    IF v_avail <= 0 OR v_avail < v_req.amount_minor_units THEN
      RAISE EXCEPTION 'Insufficient available % ledger balance (% < %).',
        v_req.currency, v_avail, v_req.amount_minor_units
        USING ERRCODE = '22000';
    END IF;

    v_reserve_res := public.record_creator_ledger_entry(
      v_req.creator_id,
      v_req.currency,
      -v_req.amount_minor_units,
      'PAYOUT_RESERVE',
      'payout_reserve:' || v_req.id::text,
      0,
      0,
      NULL,
      NULL,
      NULL,
      p_now,
      jsonb_build_object(
        'payout_request_id', v_req.id,
        'reconciliation_reference', v_req.reconciliation_reference
      )
    );

    v_reserve_id := (v_reserve_res->>'entry_id')::uuid;
  END IF;

  UPDATE public.creator_payout_requests
  SET status = 'PENDING_REVIEW',
      reserved_ledger_entry_id = v_reserve_id,
      updated_at = p_now
  WHERE id = v_req.id;

  INSERT INTO public.creator_payout_audit_events (
    payout_request_id, creator_id, from_status, to_status,
    actor_id, actor_type, is_simulation, reason, metadata
  ) VALUES (
    v_req.id,
    v_req.creator_id,
    'DRAFT',
    'PENDING_REVIEW',
    p_actor_id,
    CASE WHEN v_req.is_simulation THEN 'SIMULATOR' ELSE 'CREATOR' END,
    v_req.is_simulation,
    CASE
      WHEN v_req.is_simulation THEN 'Simulated payout submission (no real ledger reservation or transfer)'
      ELSE 'Submitted payout request and atomically reserved settled creator ledger balance'
    END,
    jsonb_build_object(
      'currency', v_req.currency,
      'amount_minor_units', v_req.amount_minor_units,
      'reserved_ledger_entry_id', v_reserve_id,
      'available_before_minor_units', v_avail
    )
  );

  INSERT INTO public.system_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_actor_id,
    CASE WHEN v_req.is_simulation THEN 'PAYOUT_SIMULATION_SUBMITTED' ELSE 'PAYOUT_REQUEST_RESERVED' END,
    'CREATOR_PAYOUT',
    v_req.id,
    jsonb_build_object(
      'creator_id', v_req.creator_id,
      'currency', v_req.currency,
      'amount_minor_units', v_req.amount_minor_units,
      'is_simulation', v_req.is_simulation,
      'reserved_ledger_entry_id', v_reserve_id
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'request_id', v_req.id,
    'status', 'PENDING_REVIEW',
    'reserved_ledger_entry_id', v_reserve_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_creator_payout_request FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.reserve_creator_payout_request TO service_role;

CREATE OR REPLACE FUNCTION public.transition_creator_payout_request(
  p_request_id uuid,
  p_target_status text,
  p_actor_id uuid,
  p_actor_type text,
  p_reason text DEFAULT NULL,
  p_provider_payout_reference text DEFAULT NULL,
  p_failure_code text DEFAULT NULL,
  p_now timestamptz DEFAULT timezone('utc'::text, now())
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req record;
  v_admin_ok boolean := false;
  v_rev_res jsonb;
  v_reversal_id uuid := NULL;
BEGIN
  IF p_actor_type NOT IN ('CREATOR', 'ADMIN', 'SYSTEM', 'PROVIDER_WEBHOOK', 'SIMULATOR') THEN
    RAISE EXCEPTION 'Security Violation: Unsupported actor type %.', p_actor_type USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req
  FROM public.creator_payout_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found: %', p_request_id USING ERRCODE = '22000';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_req.creator_id::text || ':' || v_req.currency));

  SELECT * INTO v_req
  FROM public.creator_payout_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.is_simulation = false AND p_actor_type = 'SIMULATOR' THEN
    RAISE EXCEPTION 'Security Violation: Simulator actor cannot mutate production payout requests.'
      USING ERRCODE = '42501';
  END IF;

  IF v_req.is_simulation = true AND p_actor_type = 'PROVIDER_WEBHOOK' THEN
    RAISE EXCEPTION 'Security Violation: Live provider webhook actor cannot target simulated requests.'
      USING ERRCODE = '42501';
  END IF;

  IF v_req.status = p_target_status THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'request_id', v_req.id,
      'status', v_req.status,
      'reversal_ledger_entry_id', v_req.reversal_ledger_entry_id
    );
  END IF;

  IF v_req.status IN ('INELIGIBLE', 'COMPLETED', 'FAILED', 'CANCELLED') THEN
    RAISE EXCEPTION 'State Violation: Cannot transition out of terminal payout status %.', v_req.status
      USING ERRCODE = '22000';
  END IF;

  IF p_actor_type = 'ADMIN' THEN
    IF p_actor_id IS NULL THEN
      RAISE EXCEPTION 'Security Violation: Admin transition requires actor ID.' USING ERRCODE = '42501';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = p_actor_id
        AND p.role = 'ADMIN'
        AND p.is_banned = false
        AND p.is_tombstoned = false
    ) INTO v_admin_ok;
    IF NOT v_admin_ok THEN
      RAISE EXCEPTION 'Security Violation: Administrator is missing, banned, or demoted.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Check non-self-admin approval & actor authorization
  IF p_target_status = 'APPROVED' THEN
    IF p_actor_type <> 'ADMIN' OR p_actor_id IS NULL OR p_actor_id = v_req.creator_id THEN
      RAISE EXCEPTION 'Security Violation: Payout approval requires a distinct active administrator.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_target_status = 'CANCELLED' AND p_actor_type = 'CREATOR' AND p_actor_id <> v_req.creator_id THEN
    RAISE EXCEPTION 'Security Violation: Creator actor cannot cancel another creator payout request.'
      USING ERRCODE = '42501';
  END IF;

  -- Never allow a creator/client to mark their own payout COMPLETED
  IF p_target_status = 'COMPLETED' AND p_actor_type NOT IN ('PROVIDER_WEBHOOK', 'SIMULATOR') THEN
    RAISE EXCEPTION 'Security Violation: Clients and admins cannot mark payouts COMPLETED directly.'
      USING ERRCODE = '42501';
  END IF;

  -- Release reserved ledger balance atomically when cancelling or failing after reservation
  IF p_target_status IN ('FAILED', 'CANCELLED')
    AND v_req.is_simulation = false
    AND v_req.reserved_ledger_entry_id IS NOT NULL
    AND v_req.reversal_ledger_entry_id IS NULL
  THEN
    v_rev_res := public.record_creator_ledger_entry(
      v_req.creator_id,
      v_req.currency,
      v_req.amount_minor_units,
      'PAYOUT_REVERSAL',
      'payout_reversal:' || v_req.id::text,
      0,
      0,
      NULL,
      NULL,
      v_req.reserved_ledger_entry_id,
      p_now,
      jsonb_build_object(
        'payout_request_id', v_req.id,
        'release_reason', p_target_status,
        'reconciliation_reference', v_req.reconciliation_reference
      )
    );
    v_reversal_id := (v_rev_res->>'entry_id')::uuid;
  END IF;

  UPDATE public.creator_payout_requests
  SET status = p_target_status,
      reviewed_by = CASE WHEN p_target_status = 'APPROVED' THEN p_actor_id ELSE reviewed_by END,
      reviewed_at = CASE WHEN p_target_status = 'APPROVED' THEN p_now ELSE reviewed_at END,
      cancelled_by = CASE WHEN p_target_status = 'CANCELLED' THEN p_actor_id ELSE cancelled_by END,
      cancelled_at = CASE WHEN p_target_status = 'CANCELLED' THEN p_now ELSE cancelled_at END,
      provider_dispatched_at = CASE WHEN p_target_status = 'PROVIDER_PENDING' THEN p_now ELSE provider_dispatched_at END,
      completed_at = CASE WHEN p_target_status = 'COMPLETED' THEN p_now ELSE completed_at END,
      failed_at = CASE WHEN p_target_status = 'FAILED' THEN p_now ELSE failed_at END,
      provider_payout_reference = COALESCE(p_provider_payout_reference, provider_payout_reference),
      failure_code = COALESCE(p_failure_code, failure_code),
      failure_message = CASE WHEN p_target_status = 'FAILED' THEN p_reason ELSE failure_message END,
      reversal_ledger_entry_id = COALESCE(v_reversal_id, reversal_ledger_entry_id),
      updated_at = p_now
  WHERE id = v_req.id;

  INSERT INTO public.creator_payout_audit_events (
    payout_request_id, creator_id, from_status, to_status,
    actor_id, actor_type, is_simulation, reason, metadata
  ) VALUES (
    v_req.id,
    v_req.creator_id,
    v_req.status,
    p_target_status,
    p_actor_id,
    p_actor_type,
    v_req.is_simulation,
    p_reason,
    jsonb_build_object(
      'provider_payout_reference', p_provider_payout_reference,
      'failure_code', p_failure_code,
      'reversal_ledger_entry_id', v_reversal_id
    )
  );

  INSERT INTO public.system_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_actor_id,
    'PAYOUT_STATUS_' || p_target_status,
    'CREATOR_PAYOUT',
    v_req.id,
    jsonb_build_object(
      'from_status', v_req.status,
      'to_status', p_target_status,
      'is_simulation', v_req.is_simulation,
      'reversal_ledger_entry_id', v_reversal_id
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'request_id', v_req.id,
    'from_status', v_req.status,
    'status', p_target_status,
    'reversal_ledger_entry_id', v_reversal_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transition_creator_payout_request FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.transition_creator_payout_request TO service_role;
