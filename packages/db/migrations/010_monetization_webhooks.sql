-- ==============================================================================
-- LEARNOVA PLATFORM — MONETIZATION WEBHOOKS & ENTITLEMENTS (010)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: M6.2 — Provider-Independent Monetization & Webhook Ingestion API
-- Description: Establishes webhook idempotency log, user entitlements table,
--              and payment transactions with RLS policies and indexes.
-- ==============================================================================

-- 1. Webhook Ingestion Events (Idempotency, Replay Protection & Audit Log)
-- Ensures duplicate webhook deliveries from Stripe, Lemon Squeezy, or Razorpay
-- never trigger duplicate financial or entitlement operations.
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider public.payment_provider NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  signature_header text,
  status text NOT NULL DEFAULT 'PROCESSING' CHECK (status IN ('PROCESSING', 'SUCCESS', 'DUPLICATE', 'FAILED', 'IGNORED')),
  error_message text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_payment_webhook_provider_event UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_webhooks_provider_event
  ON public.payment_webhook_events(provider, provider_event_id);
CREATE INDEX IF NOT EXISTS idx_payment_webhooks_status
  ON public.payment_webhook_events(status, created_at DESC);

-- 2. User Entitlements (Authoritative Server-Governed Tier & Feature Access)
-- Never trusts client-supplied claims; synchronized strictly from server/webhook routines.
CREATE TABLE IF NOT EXISTS public.user_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tier text NOT NULL DEFAULT 'FREE' CHECK (tier IN ('FREE', 'PRO_LEARNER', 'CREATOR_PRO', 'ENTERPRISE')),
  features text[] NOT NULL DEFAULT ARRAY['community_access', 'basic_courses', 'free_discussions'],
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  active_subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_user_entitlements_user UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_entitlements_user ON public.user_entitlements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_entitlements_tier_status ON public.user_entitlements(tier, status);

-- 3. Payment Transactions Ledger (Zero Card/Sensitive Data Stored)
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider public.payment_provider NOT NULL,
  provider_transaction_id text UNIQUE NOT NULL,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('SUCCEEDED', 'PENDING', 'FAILED', 'REFUNDED')),
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_user ON public.payment_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_provider_tx ON public.payment_transactions(provider, provider_transaction_id);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

-- 5. Strict Non-Recursive RLS Policies
-- Webhook events: strictly restricted to platform admins and service_role
CREATE POLICY "webhook_events_admin_select"
  ON public.payment_webhook_events FOR SELECT
  TO authenticated
  USING (public.is_platform_admin(auth.uid()));

-- Entitlements: users can view their own entitlement, admins can view all
CREATE POLICY "user_entitlements_select_own"
  ON public.user_entitlements FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));

-- Transactions: users can view their own transactions, admins can view all
CREATE POLICY "payment_transactions_select_own"
  ON public.payment_transactions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));
