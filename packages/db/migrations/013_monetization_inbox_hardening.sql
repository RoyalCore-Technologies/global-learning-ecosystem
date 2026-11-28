-- ==============================================================================
-- LEARNOVA PLATFORM — MONETIZATION INBOX HARDENING & ATOMIC RPC (013)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P1 — Live Provider Payment & Webhook Credentialing (Phase 1)
-- Description: Hardens webhook inbox with durable states (RECEIVED, RETRY_PENDING,
--              DEAD_LETTER), adds retry scheduling columns, polling index, and
--              an atomic stored procedure (RPC) for single-transaction ledger,
--              subscription, and entitlement synchronization.
-- ==============================================================================

-- 1. Expand Webhook Processing Status Check Constraint
ALTER TABLE public.payment_webhook_events
  DROP CONSTRAINT IF EXISTS payment_webhook_events_status_check;

ALTER TABLE public.payment_webhook_events
  ADD CONSTRAINT payment_webhook_events_status_check
  CHECK (status IN (
    'RECEIVED',
    'PROCESSING',
    'SUCCESS',
    'DUPLICATE',
    'FAILED',
    'RETRY_PENDING',
    'DEAD_LETTER',
    'IGNORED'
  ));

-- Set default inbox ingestion state to 'RECEIVED'
ALTER TABLE public.payment_webhook_events
  ALTER COLUMN status SET DEFAULT 'RECEIVED';

-- 2. Add Retry Scheduling & Telemetry Columns
ALTER TABLE public.payment_webhook_events
  ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_retry_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_attempted_at timestamptz;

-- 3. Partial Polling Index for Recoverable Webhook Consumer
CREATE INDEX IF NOT EXISTS idx_payment_webhooks_inbox_poll
  ON public.payment_webhook_events(next_retry_at, created_at)
  WHERE status IN ('RECEIVED', 'RETRY_PENDING');

-- 4. Atomic Webhook Processing Stored Procedure (RPC)
-- Executes ledger mutation, subscription upsert, entitlement synchronization,
-- and webhook event status update in a single Postgres transaction.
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
BEGIN
  -- 1. Lock and verify event exists in webhook inbox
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

  -- Idempotency check: if already processed successfully, exit cleanly
  IF v_event.status = 'SUCCESS' THEN
    RETURN jsonb_build_object(
      'success', true,
      'message', 'Event already processed successfully'
    );
  END IF;

  -- 2. Upsert Subscription Record (if subscription ID provided)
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

  -- 3. Upsert Payment Transaction Record (if transaction ID provided)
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
      COALESCE(p_currency, 'USD'),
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

  -- 4. Authoritative Server Entitlement Synchronization
  IF p_is_refund AND NOT p_is_partial_refund THEN
    -- Full refund revokes entitlement immediately
    v_tier := 'FREE';
    v_entitlement_status := 'REVOKED';
  ELSIF p_subscription_status = 'CANCELED' AND NOT COALESCE(p_cancel_at_period_end, false) THEN
    -- Immediate cancellation revokes entitlement
    v_tier := 'FREE';
    v_entitlement_status := 'REVOKED';
  ELSE
    -- Normal active or grace-period entitlement
    v_tier := COALESCE(p_tier, 'PRO_LEARNER');
    v_entitlement_status := COALESCE(p_entitlement_status, 'ACTIVE');
  END IF;

  -- Map tier to feature list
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

  -- 5. Mark Webhook Event as SUCCESS in Webhook Inbox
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

-- 5. Restrict RPC Execution to Service Role only (prevents authenticated privilege escalation)
REVOKE ALL ON FUNCTION public.process_monetization_webhook FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.process_monetization_webhook TO service_role;
