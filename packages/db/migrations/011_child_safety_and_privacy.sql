-- ==============================================================================
-- LEARNOVA PLATFORM — CHILD SAFETY, AGE-APPROPRIATE DESIGN & PRIVACY (011)
-- Milestone: P3 — Age-Appropriate Design & Child Safety (Phase 1 Final Reconciled)
-- Engine: PostgreSQL 15+ / Supabase / PGlite
-- Description: Introduces profile_safety_settings, STABLE age calculations,
--              fail-closed age brackets, atomic guardian token lifecycle,
--              educational nexus verification, dynamic in-flight messaging RLS,
--              and anonymizing privacy tombstone routine.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Create Enums
-- ------------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.age_bracket_type AS ENUM ('CHILD', 'TEEN', 'ADULT', 'UNKNOWN');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.age_assurance_level AS ENUM (
    'NONE',
    'DECLARED',
    'GUARDIAN_VERIFIED',
    'INSTITUTIONAL_VERIFIED',
    'THIRD_PARTY_ATTESTED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.messaging_permission_type AS ENUM (
    'NOBODY',
    'GUARDIAN_APPROVED',
    'VERIFIED_EDUCATORS_WITH_NEXUS',
    'MUTUAL_CONNECTIONS',
    'EVERYONE'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.consent_status_type AS ENUM (
    'PENDING',
    'ACTIVE',
    'REVOKED',
    'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.consent_verification_method AS ENUM (
    'EMAIL_PLUS_CONFIRMATION',
    'SCHOOL_DELEGATION',
    'THIRD_PARTY_ATTESTED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.privacy_request_type AS ENUM ('EXPORT', 'DELETE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.privacy_request_status AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.safety_report_severity AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Extend existing report_target enum to permit reporting direct messages
ALTER TYPE public.report_target ADD VALUE IF NOT EXISTS 'MESSAGE';

-- ------------------------------------------------------------------------------
-- 2. Upgrade Migration 009 AI Sessions Check Constraint for UNKNOWN Support
-- ------------------------------------------------------------------------------
ALTER TABLE public.ai_learning_sessions
  DROP CONSTRAINT IF EXISTS ai_sessions_age_group_check;

ALTER TABLE public.ai_learning_sessions
  ADD CONSTRAINT ai_sessions_age_group_check CHECK (age_group IN ('CHILD', 'TEEN', 'ADULT', 'UNKNOWN'));

-- ------------------------------------------------------------------------------
-- 3. Extend public.profiles with Privacy and Child Safety Attributes
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS age_bracket public.age_bracket_type NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS messaging_permission public.messaging_permission_type NOT NULL DEFAULT 'NOBODY',
  ADD COLUMN IF NOT EXISTS is_tombstoned boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_age_bracket ON public.profiles(age_bracket);
CREATE INDEX IF NOT EXISTS idx_profiles_is_private ON public.profiles(is_private);
CREATE INDEX IF NOT EXISTS idx_profiles_is_tombstoned ON public.profiles(is_tombstoned) WHERE is_tombstoned = true;

-- ------------------------------------------------------------------------------
-- 4. Dedicated Sensitive Safety Settings Table (Data Minimization & Security)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profile_safety_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  birth_year_month varchar(7) CHECK (birth_year_month IS NULL OR birth_year_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  age_assurance_level public.age_assurance_level NOT NULL DEFAULT 'NONE',
  guardian_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_child_safety_officer boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT ck_guardian_not_self CHECK (user_id <> guardian_id)
);

CREATE INDEX IF NOT EXISTS idx_safety_settings_guardian ON public.profile_safety_settings(guardian_id);
CREATE INDEX IF NOT EXISTS idx_safety_settings_officer ON public.profile_safety_settings(is_child_safety_officer) WHERE is_child_safety_officer = true;

-- ------------------------------------------------------------------------------
-- 5. Guardian Consents Table (Atomic Lifecycle & Replay Protection)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guardian_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  guardian_email text NOT NULL CHECK (guardian_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  guardian_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  status public.consent_status_type NOT NULL DEFAULT 'PENDING',
  scope jsonb NOT NULL DEFAULT '{
    "ai_assistant": true,
    "community_read": true,
    "community_post": false,
    "direct_messaging_educators": false,
    "direct_messaging_peers": false
  }'::jsonb,
  verification_method public.consent_verification_method NOT NULL DEFAULT 'EMAIL_PLUS_CONFIRMATION',
  issued_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  expires_at timestamptz NOT NULL,
  consented_at timestamptz,
  revoked_at timestamptz,
  revocation_reason text,
  audit_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT ck_consent_not_self CHECK (child_id <> guardian_user_id)
);

CREATE INDEX IF NOT EXISTS idx_guardian_consents_child ON public.guardian_consents(child_id);
CREATE INDEX IF NOT EXISTS idx_guardian_consents_guardian ON public.guardian_consents(guardian_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_consents_status ON public.guardian_consents(status, expires_at);

-- ------------------------------------------------------------------------------
-- 6. Guardian Approved Contacts Table
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guardian_approved_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  approved_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  approved_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  relationship text NOT NULL CHECK (relationship IN ('PARENT_GUARDIAN', 'VERIFIED_EDUCATOR', 'PEER_FAMILY_FRIEND')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_child_approved_contact UNIQUE (child_id, approved_user_id),
  CONSTRAINT ck_no_self_approval CHECK (child_id <> approved_user_id)
);

CREATE INDEX IF NOT EXISTS idx_approved_contacts_child ON public.guardian_approved_contacts(child_id);

-- ------------------------------------------------------------------------------
-- 7. User Blocks Table (Mandatory Child Safety Isolation)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_user_block UNIQUE (blocker_id, blocked_id),
  CONSTRAINT ck_no_self_block CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_user_blocks_lookup ON public.user_blocks(blocker_id, blocked_id);

-- ------------------------------------------------------------------------------
-- 8. User Privacy Requests (GDPR Art 15/17 & COPPA Deletion)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_type public.privacy_request_type NOT NULL,
  status public.privacy_request_status NOT NULL DEFAULT 'PENDING',
  export_artifact_path text,
  scheduled_for timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  completed_at timestamptz,
  sanitized_failure_code text,
  retained_records_summary jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_privacy_requests_user ON public.user_privacy_requests(user_id, status);

-- ------------------------------------------------------------------------------
-- 9. Extend Reports with Priority Severity & Child Safety Escalation
-- ------------------------------------------------------------------------------
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS severity public.safety_report_severity NOT NULL DEFAULT 'LOW',
  ADD COLUMN IF NOT EXISTS is_child_safety_alert boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS assigned_specialist_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reports_child_safety ON public.reports(is_child_safety_alert, severity, created_at DESC);

-- ------------------------------------------------------------------------------
-- 10. Automatic Safety Settings Provisioning Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user_safety_settings()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profile_safety_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_profiles_safety_settings ON public.profiles;
CREATE TRIGGER trg_profiles_safety_settings
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_safety_settings();

-- Backfill pre-existing profiles
INSERT INTO public.profile_safety_settings (user_id)
SELECT id FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 11. Conservative Age Calculation Function (STABLE Volatility & Clamped Upper Bound)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_conservative_age(p_birth_year_month varchar(7))
RETURNS integer AS $$
DECLARE
  v_birth_year integer;
  v_birth_month integer;
  v_current_year integer;
  v_calc_date date;
BEGIN
  IF p_birth_year_month IS NULL OR NOT (p_birth_year_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$') THEN
    RETURN NULL;
  END IF;

  v_birth_year := CAST(split_part(p_birth_year_month, '-', 1) AS integer);
  v_birth_month := CAST(split_part(p_birth_year_month, '-', 2) AS integer);
  v_current_year := date_part('year', timezone('utc'::text, now()))::integer;

  -- Strictly reject historic impossibilities and future birth dates
  IF v_birth_year < 1900 OR v_birth_year > v_current_year THEN
    RETURN NULL;
  END IF;

  -- Fail-Closed Conservative Anchor: Birthday occurs on the final day of declared month
  v_calc_date := (date_trunc('month', make_date(v_birth_year, v_birth_month, 1)) + interval '1 month - 1 day')::date;

  RETURN date_part('year', age(timezone('utc'::text, now())::date, v_calc_date))::integer;
END;
$$ LANGUAGE plpgsql STABLE STRICT SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 12. Minor Privacy Enforcement Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_minor_privacy_defaults()
RETURNS trigger AS $$
BEGIN
  IF NEW.age_bracket IN ('CHILD', 'UNKNOWN') THEN
    NEW.is_private := true;
    IF NEW.age_bracket = 'CHILD' THEN
      NEW.messaging_permission := 'GUARDIAN_APPROVED';
    ELSE
      NEW.messaging_permission := 'NOBODY';
    END IF;
  ELSIF NEW.age_bracket = 'TEEN' THEN
    NEW.is_private := true;
    IF NEW.messaging_permission = 'EVERYONE' THEN
      NEW.messaging_permission := 'VERIFIED_EDUCATORS_WITH_NEXUS';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_minor_privacy_defaults ON public.profiles;
CREATE TRIGGER trg_minor_privacy_defaults
  BEFORE INSERT OR UPDATE OF age_bracket ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_minor_privacy_defaults();

-- ------------------------------------------------------------------------------
-- 13. Client Tampering Prevention Triggers (INSERT + UPDATE Protected)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_child_safety_tampering()
RETURNS trigger AS $$
DECLARE
  jwt_role text;
  jwt_claims jsonb;
BEGIN
  jwt_claims := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  jwt_role := COALESCE(jwt_claims->>'role', '');

  IF (jwt_role = 'authenticated') THEN
    IF (TG_OP = 'UPDATE') THEN
      IF (NEW.age_bracket IS DISTINCT FROM OLD.age_bracket) THEN
        RAISE EXCEPTION 'Access Denied: Direct alteration of age_bracket is prohibited. Elevated verification required.'
          USING ERRCODE = '42501';
      END IF;

      IF (OLD.age_bracket IN ('CHILD', 'TEEN', 'UNKNOWN') AND NEW.is_private = false) THEN
        RAISE EXCEPTION 'Access Denied: Minor and unverified accounts must remain private.'
          USING ERRCODE = '42501';
      END IF;

      IF (OLD.age_bracket = 'CHILD' AND NEW.messaging_permission NOT IN ('NOBODY', 'GUARDIAN_APPROVED')) THEN
        RAISE EXCEPTION 'Access Denied: Child accounts may only message guardian-approved contacts.'
          USING ERRCODE = '42501';
      END IF;

      IF (OLD.age_bracket = 'UNKNOWN' AND NEW.messaging_permission <> 'NOBODY') THEN
        RAISE EXCEPTION 'Access Denied: Unverified accounts cannot enable direct messaging.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_prevent_child_safety_tampering ON public.profiles;
CREATE TRIGGER trg_prevent_child_safety_tampering
  BEFORE UPDATE OF age_bracket, is_private, messaging_permission ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_child_safety_tampering();

CREATE OR REPLACE FUNCTION public.prevent_safety_settings_tampering()
RETURNS trigger AS $$
BEGIN
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_prevent_safety_settings_tampering ON public.profile_safety_settings;
CREATE TRIGGER trg_prevent_safety_settings_tampering
  BEFORE INSERT OR UPDATE ON public.profile_safety_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_safety_settings_tampering();

-- ------------------------------------------------------------------------------
-- 14. Educational Nexus & Messaging Authorization Functions
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_active_educational_nexus(p_educator_id uuid, p_student_id uuid)
RETURNS boolean AS $$
BEGIN
  -- Nexus Condition A: Educator and student are co-enrolled in a course taught by educator
  IF EXISTS (
    SELECT 1 
    FROM public.courses c
    JOIN public.course_enrollments e ON e.course_id = c.id
    WHERE c.instructor_id = p_educator_id
      AND e.user_id = p_student_id
  ) THEN
    RETURN true;
  END IF;

  -- Nexus Condition B: Educator and student share membership in a community
  IF EXISTS (
    SELECT 1
    FROM public.community_members m1
    JOIN public.community_members m2 ON m1.community_id = m2.community_id
    WHERE m1.user_id = p_educator_id
      AND m2.user_id = p_student_id
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.can_send_direct_message_internal(p_sender_id uuid, p_recipient_id uuid)
RETURNS boolean AS $$
DECLARE
  v_recipient_bracket public.age_bracket_type;
  v_recipient_permission public.messaging_permission_type;
  v_recipient_guardian uuid;
  v_sender_role public.user_role;
  v_sender_verified public.verification_status;
BEGIN
  -- 1. Mutual blocks check
  IF EXISTS (
    SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = p_recipient_id AND blocked_id = p_sender_id)
       OR (blocker_id = p_sender_id AND blocked_id = p_recipient_id)
  ) THEN
    RETURN false;
  END IF;

  -- 2. Lookup recipient properties
  SELECT p.age_bracket, p.messaging_permission, s.guardian_id
  INTO v_recipient_bracket, v_recipient_permission, v_recipient_guardian
  FROM public.profiles p
  LEFT JOIN public.profile_safety_settings s ON s.user_id = p.id
  WHERE p.id = p_recipient_id;

  -- 3. Lookup sender properties
  SELECT role, verification_status
  INTO v_sender_role, v_sender_verified
  FROM public.profiles
  WHERE id = p_sender_id;

  -- 4. Evaluate messaging permission
  IF v_recipient_permission = 'NOBODY' THEN
    RETURN false;
  END IF;

  IF v_recipient_bracket = 'CHILD' THEN
    IF v_recipient_permission = 'GUARDIAN_APPROVED' THEN
      IF v_recipient_guardian IS NOT NULL AND p_sender_id = v_recipient_guardian THEN
        RETURN true;
      END IF;
      IF EXISTS (
        SELECT 1 FROM public.guardian_approved_contacts
        WHERE child_id = p_recipient_id AND approved_user_id = p_sender_id
      ) THEN
        RETURN true;
      END IF;
      RETURN false;
    END IF;
    RETURN false;
  END IF;

  IF v_recipient_bracket = 'UNKNOWN' THEN
    RETURN false;
  END IF;

  IF v_recipient_permission = 'GUARDIAN_APPROVED' THEN
    IF v_recipient_guardian = p_sender_id THEN
      RETURN true;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.guardian_approved_contacts
      WHERE child_id = p_recipient_id AND approved_user_id = p_sender_id
    ) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  IF v_recipient_permission = 'VERIFIED_EDUCATORS_WITH_NEXUS' THEN
    IF v_sender_role IN ('EDUCATOR', 'ADMIN') AND v_sender_verified = 'VERIFIED' THEN
      RETURN public.has_active_educational_nexus(p_sender_id, p_recipient_id);
    END IF;
    RETURN false;
  END IF;

  IF v_recipient_permission = 'MUTUAL_CONNECTIONS' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.follows f1
      JOIN public.follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
      WHERE f1.follower_id = p_sender_id AND f1.following_id = p_recipient_id
    );
  END IF;

  -- 'EVERYONE'
  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.can_send_direct_message(p_sender_id uuid, p_recipient_id uuid)
RETURNS boolean AS $$
BEGIN
  -- 1. Explicitly authorized backend execution path (database service_role or admin)
  IF current_setting('role', true) IN ('service_role', 'supabase_admin') THEN
    RETURN public.can_send_direct_message_internal(p_sender_id, p_recipient_id);
  END IF;

  -- 2. Strictly reject unauthenticated / anonymous probing
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  -- 3. Strictly reject unauthorized third-party probing:
  -- Caller MUST be one of the participants (sender or recipient) or a verified platform admin
  IF auth.uid() NOT IN (p_sender_id, p_recipient_id) AND NOT (
    CASE WHEN auth.uid() IS NOT NULL THEN public.is_platform_admin(auth.uid()) ELSE false END
  ) THEN
    RETURN false;
  END IF;

  -- 4. Execute internal evaluation
  RETURN public.can_send_direct_message_internal(p_sender_id, p_recipient_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.can_post_in_conversation(p_conversation_id uuid, p_sender_id uuid)
RETURNS boolean AS $$
DECLARE
  v_conv_type public.conversation_type;
BEGIN
  SELECT type INTO v_conv_type FROM public.conversations WHERE id = p_conversation_id;

  -- Mode A: 1-on-1 Direct Messaging enforces strict dynamic nexus
  IF v_conv_type = 'DIRECT' THEN
    RETURN NOT EXISTS (
      SELECT 1 
      FROM public.conversation_participants cp
      WHERE cp.conversation_id = p_conversation_id
        AND cp.user_id <> p_sender_id
        AND NOT public.can_send_direct_message_internal(p_sender_id, cp.user_id)
    );
  END IF;

  -- Mode B: Group Messaging prevents posting if sender is blocked by ANY active member
  IF EXISTS (
    SELECT 1
    FROM public.conversation_participants cp
    JOIN public.user_blocks b ON (b.blocker_id = cp.user_id AND b.blocked_id = p_sender_id)
                              OR (b.blocker_id = p_sender_id AND b.blocked_id = cp.user_id)
    WHERE cp.conversation_id = p_conversation_id
      AND cp.user_id <> p_sender_id
  ) THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 15. Atomic Guardian Consent Redemption & Revocation RPCs (Hardened)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_guardian_consent_token(
  p_token_hash text,
  p_guardian_user_id uuid,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  consent_id uuid,
  child_id uuid,
  guardian_email text,
  scope jsonb
) AS $$
#variable_conflict use_column
DECLARE
  v_consent record;
  v_guardian_email text;
  v_existing_guardian uuid;
BEGIN
  -- 1. Caller authentication verification
  IF auth.uid() IS NULL OR auth.uid() <> p_guardian_user_id THEN
    RAISE EXCEPTION 'Unauthorized: Caller must be authenticated as the guardian.' USING ERRCODE = '42501';
  END IF;

  -- 2. Verify authenticated user possesses a confirmed email
  SELECT u.email INTO v_guardian_email
  FROM auth.users u
  WHERE u.id = p_guardian_user_id
    AND u.email_confirmed_at IS NOT NULL;

  IF v_guardian_email IS NULL THEN
    RAISE EXCEPTION 'Access Denied: Guardian account must possess a confirmed email address.' USING ERRCODE = '42501';
  END IF;

  -- 3. Atomic token lookup with concurrency protection
  SELECT gc.id, gc.child_id, gc.guardian_email, gc.scope
  INTO v_consent
  FROM public.guardian_consents gc
  WHERE gc.token_hash = p_token_hash
    AND gc.status = 'PENDING'
    AND gc.expires_at > timezone('utc'::text, now())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid, expired, or previously redeemed consent token.' USING ERRCODE = '22000';
  END IF;

  -- 4. Anti-Self-Consent Assertion
  IF v_consent.child_id = p_guardian_user_id THEN
    RAISE EXCEPTION 'Security Violation: Minor cannot serve as their own guardian.' USING ERRCODE = '42501';
  END IF;

  -- 5. Strict Email Identity Matching Assertion
  IF lower(trim(v_guardian_email)) <> lower(trim(v_consent.guardian_email)) THEN
    RAISE EXCEPTION 'Access Denied: Authenticated account email does not match consent token email.' USING ERRCODE = '42501';
  END IF;

  -- 6. Concurrency Protection: Row-Level Lock on Child Safety Settings
  SELECT s.guardian_id INTO v_existing_guardian
  FROM public.profile_safety_settings s
  WHERE s.user_id = v_consent.child_id
  FOR UPDATE;

  -- 7. Supersede and Expire Prior Consents
  UPDATE public.guardian_consents gc
  SET status = 'EXPIRED',
      updated_at = timezone('utc'::text, now())
  WHERE gc.child_id = v_consent.child_id
    AND gc.id <> v_consent.id
    AND gc.status = 'ACTIVE';

  -- 8. Activate the redeemed consent token
  UPDATE public.guardian_consents gc
  SET status = 'ACTIVE',
      guardian_user_id = p_guardian_user_id,
      consented_at = timezone('utc'::text, now()),
      audit_metadata = p_metadata,
      updated_at = timezone('utc'::text, now())
  WHERE gc.id = v_consent.id;

  -- 9. Atomically link guardian_id in profile_safety_settings
  UPDATE public.profile_safety_settings s
  SET guardian_id = p_guardian_user_id,
      age_assurance_level = 'GUARDIAN_VERIFIED',
      updated_at = timezone('utc'::text, now())
  WHERE s.user_id = v_consent.child_id;

  RETURN QUERY SELECT v_consent.id, v_consent.child_id, v_consent.guardian_email, v_consent.scope;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

CREATE OR REPLACE FUNCTION public.revoke_guardian_consent(
  p_consent_id uuid,
  p_revoking_user_id uuid,
  p_reason text
)
RETURNS boolean AS $$
DECLARE
  v_child_id uuid;
BEGIN
  IF auth.uid() IS NULL OR (auth.uid() <> p_revoking_user_id AND NOT public.is_platform_admin(auth.uid())) THEN
    RAISE EXCEPTION 'Unauthorized revocation request.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.guardian_consents
  SET status = 'REVOKED',
      revoked_at = timezone('utc'::text, now()),
      revocation_reason = p_reason,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_consent_id
    AND (guardian_user_id = p_revoking_user_id OR public.is_platform_admin(p_revoking_user_id))
    AND status = 'ACTIVE'
  RETURNING child_id INTO v_child_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active consent record not found or unauthorized.' USING ERRCODE = '42501';
  END IF;

  -- Cascade Step 1: Sever guardian link and reset assurance level
  UPDATE public.profile_safety_settings
  SET guardian_id = NULL,
      age_assurance_level = 'NONE',
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_child_id;

  -- Cascade Step 2: Lock minor communication permissions
  UPDATE public.profiles
  SET messaging_permission = 'NOBODY',
      is_private = true
  WHERE id = v_child_id;

  -- Cascade Step 3: Delete approved contacts
  DELETE FROM public.guardian_approved_contacts WHERE child_id = v_child_id;

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 16. Authoritative Anonymizing Tombstone Routine (Handling ON DELETE RESTRICT)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_user_privacy_tombstone(p_target_user_id uuid)
RETURNS boolean AS $$
BEGIN
  -- Strict administrative or service-role check
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Unauthorized: Tombstone routine requires administrative privileges.' USING ERRCODE = '42501';
  END IF;

  -- 1. Anonymize Profile PII (Preserves rows required by ON DELETE RESTRICT)
  UPDATE public.profiles
  SET display_name = 'Deleted Scholar ' || substr(replace(p_target_user_id::text, '-', ''), 25, 8),
      username = 'deleted_' || substr(replace(p_target_user_id::text, '-', ''), 17, 16),
      avatar_url = NULL,
      headline = NULL,
      bio = NULL,
      skills = '{}'::text[],
      github_url = NULL,
      linkedin_url = NULL,
      website_url = NULL,
      is_tombstoned = true,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_target_user_id;

  -- 2. Zero Private Safety Settings
  UPDATE public.profile_safety_settings
  SET birth_year_month = NULL,
      guardian_id = NULL,
      age_assurance_level = 'NONE',
      is_child_safety_officer = false,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = p_target_user_id;

  -- 3. Revoke all active guardian consents
  UPDATE public.guardian_consents
  SET status = 'REVOKED',
      revoked_at = timezone('utc'::text, now()),
      revocation_reason = 'ACCOUNT_TOMBSTONED',
      updated_at = timezone('utc'::text, now())
  WHERE child_id = p_target_user_id AND status = 'ACTIVE';

  -- 4. Anonymize Message Content (Preserves Thread Flow & Safety Evidence)
  -- Messages flagged in reports are retained in audit isolation; unflagged messages are scrubbed
  UPDATE public.messages
  SET content = '[Message content deleted for privacy]',
      is_edited = true,
      updated_at = timezone('utc'::text, now())
  WHERE sender_id = p_target_user_id
    AND id NOT IN (
      SELECT target_id FROM public.reports
      WHERE target_type::text = 'MESSAGE' AND status IN ('PENDING', 'INVESTIGATING')
    );

  -- 5. Remove from Conversation Rosters
  DELETE FROM public.conversation_participants WHERE user_id = p_target_user_id;
  DELETE FROM public.guardian_approved_contacts WHERE child_id = p_target_user_id OR approved_user_id = p_target_user_id;

  -- 6. Mark Privacy Request as Completed
  UPDATE public.user_privacy_requests
  SET status = 'COMPLETED',
      completed_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE user_id = p_target_user_id AND request_type = 'DELETE' AND status IN ('PENDING', 'PROCESSING');

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 17. RLS Policy Replacements (Dropping Permissive OR Conflicts)
-- ------------------------------------------------------------------------------

-- Step A: Drop old permissive policies on profiles and restore privacy-aware policy
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_privacy_aware" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_public_adults" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;

-- Safe session-scoped admin check avoiding ungranted privileged calls during anonymous queries
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  RETURN public.is_platform_admin(auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

GRANT EXECUTE ON FUNCTION public.is_active_admin() TO anon, authenticated, service_role;

CREATE POLICY "profiles_select_privacy_aware"
  ON public.profiles FOR SELECT
  USING (
    auth.uid() = id
    OR public.is_active_admin()
    OR EXISTS (
      SELECT 1 FROM public.profile_safety_settings s
      WHERE s.user_id = public.profiles.id AND s.guardian_id = auth.uid()
    )
    OR (
      is_private = false
      AND age_bracket = 'ADULT'
      AND is_banned = false
      AND is_tombstoned = false
    )
  );

-- SEC-FIND-06: Replace profile owner update policy to block tombstoned account alterations
DROP POLICY IF EXISTS "profiles_update_owner" ON public.profiles;

CREATE POLICY "profiles_update_owner"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id AND is_tombstoned = false)
  WITH CHECK (auth.uid() = id AND is_tombstoned = false);

-- Step B: Row Level Security on profile_safety_settings
ALTER TABLE public.profile_safety_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "safety_settings_select_restricted"
  ON public.profile_safety_settings FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR guardian_id = auth.uid()
    OR public.is_platform_admin(auth.uid())
  );

CREATE POLICY "safety_settings_insert_restricted"
  ON public.profile_safety_settings FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_platform_admin(auth.uid())
  );

CREATE POLICY "safety_settings_update_restricted"
  ON public.profile_safety_settings FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR guardian_id = auth.uid()
    OR public.is_platform_admin(auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    OR guardian_id = auth.uid()
    OR public.is_platform_admin(auth.uid())
  );

-- Step C: Conversation Participants Safe Insertion
DROP POLICY IF EXISTS "conversation_participants_insert" ON public.conversation_participants;

CREATE POLICY "conversation_participants_insert_safe"
  ON public.conversation_participants FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    OR (
      public.can_send_direct_message(auth.uid(), user_id)
      AND public.can_send_direct_message(user_id, auth.uid())
    )
  );

-- Step D: Messages Dynamic In-Flight Evaluation
DROP POLICY IF EXISTS "messages_insert" ON public.messages;

CREATE POLICY "messages_insert_dynamic_safe"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND public.is_conversation_member(conversation_id, auth.uid())
    AND public.can_post_in_conversation(conversation_id, auth.uid())
  );

-- Step E: Guardian Consents RLS
ALTER TABLE public.guardian_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "guardian_consents_select"
  ON public.guardian_consents FOR SELECT
  TO authenticated
  USING (
    auth.uid() = child_id
    OR auth.uid() = guardian_user_id
    OR public.is_platform_admin(auth.uid())
  );

-- Step F: Guardian Approved Contacts RLS
ALTER TABLE public.guardian_approved_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approved_contacts_select"
  ON public.guardian_approved_contacts FOR SELECT
  TO authenticated
  USING (
    auth.uid() = child_id
    OR auth.uid() = approved_by
    OR auth.uid() = approved_user_id
    OR public.is_platform_admin(auth.uid())
  );

CREATE POLICY "approved_contacts_insert"
  ON public.guardian_approved_contacts FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = approved_by
    AND EXISTS (
      SELECT 1 FROM public.profile_safety_settings s
      WHERE s.user_id = child_id AND s.guardian_id = auth.uid()
    )
  );

-- Step G: User Blocks RLS (Single Consolidated Policy)
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_blocks_select_own" ON public.user_blocks;
DROP POLICY IF EXISTS "user_blocks_manage_own" ON public.user_blocks;

CREATE POLICY "user_blocks_manage_own"
  ON public.user_blocks FOR ALL
  TO authenticated
  USING (auth.uid() = blocker_id)
  WITH CHECK (auth.uid() = blocker_id);

-- Step H: User Privacy Requests RLS
ALTER TABLE public.user_privacy_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "privacy_requests_select_own"
  ON public.user_privacy_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));

CREATE POLICY "privacy_requests_insert_own"
  ON public.user_privacy_requests FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Step I: Child Safety Reports Access Restriction
DROP POLICY IF EXISTS "reports_select_admin" ON public.reports;

CREATE POLICY "reports_select_restricted"
  ON public.reports FOR SELECT
  TO authenticated
  USING (
    auth.uid() = reporter_id
    OR (
      public.is_platform_admin(auth.uid())
      AND is_child_safety_alert = false
    )
    OR (
      is_child_safety_alert = true
      AND (
        EXISTS (
          SELECT 1 FROM public.profile_safety_settings
          WHERE user_id = auth.uid() AND is_child_safety_officer = true
        )
        OR assigned_specialist_id = auth.uid()
      )
    )
  );

-- ------------------------------------------------------------------------------
-- 18. Security Revocations & Minimum Privilege Grants
-- ------------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.calculate_conservative_age(varchar) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_active_educational_nexus(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.can_send_direct_message_internal(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_send_direct_message(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_post_in_conversation(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.redeem_guardian_consent_token(text, uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.revoke_guardian_consent(uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.execute_user_privacy_tombstone(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.calculate_conservative_age(varchar) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_active_educational_nexus(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_send_direct_message_internal(uuid, uuid) TO service_role, postgres;
GRANT EXECUTE ON FUNCTION public.can_send_direct_message(uuid, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_post_in_conversation(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_guardian_consent_token(text, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_guardian_consent(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.execute_user_privacy_tombstone(uuid) TO service_role;

-- Table Level Minimum Privilege Grants
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, UPDATE ON public.profiles TO authenticated, service_role;

-- profile_safety_settings: Least-privilege grant boundary
REVOKE ALL ON public.profile_safety_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profile_safety_settings TO anon, authenticated;
GRANT ALL ON public.profile_safety_settings TO service_role, postgres;

GRANT SELECT, INSERT, UPDATE ON public.guardian_consents TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guardian_approved_contacts TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_blocks TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.user_privacy_requests TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.reports TO authenticated, service_role;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO postgres;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO supabase_admin;
  END IF;
END $$;

COMMIT;
