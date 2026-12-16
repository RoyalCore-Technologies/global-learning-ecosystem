-- ==============================================================================
-- LEARNOVA PLATFORM — P3 TRUST, SAFETY, PRIVACY & MODERATION HARDENING (017)
-- Engine: PostgreSQL 15+ / Supabase / PGlite
-- Milestone: P3 — Child Safety, Protection, Privacy & Trust Infrastructure
-- Description: Hardens profile_safety_settings tampering triggers, replaces stale
--              admin/CSO checks with active unbanned checks, secures outbound
--              child/unknown DM boundaries, adds circular guardian blocking,
--              extends reporting/appeals with append-only moderation_audit_logs,
--              and prevents moderator self-review or target self-dismissal.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Active Child Safety Officer Authority Helper (Banned/Tombstoned Fail-Closed)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_child_safety_officer()
RETURNS boolean AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM public.profile_safety_settings s
    JOIN public.profiles p ON p.id = s.user_id
    WHERE s.user_id = auth.uid()
      AND s.is_child_safety_officer = true
      AND p.is_banned = false
      AND p.is_tombstoned = false
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.is_active_child_safety_officer() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_child_safety_officer() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_mutually_blocked(p_user_a uuid, p_user_b uuid)
RETURNS boolean AS $$
DECLARE
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '');
  v_is_service boolean := (
    current_setting('role', true) IN ('service_role', 'supabase_admin', 'postgres')
    OR v_jwt_role = 'service_role'
    OR (current_user IN ('postgres', 'supabase_admin') AND v_jwt_role NOT IN ('authenticated', 'anon'))
  );
BEGIN
  IF p_user_a IS NULL OR p_user_b IS NULL OR p_user_a = p_user_b THEN
    RETURN false;
  END IF;

  -- Prevent third-party block-list enumeration by anon or uninvolved authenticated callers
  IF NOT v_is_service THEN
    IF auth.uid() IS NULL OR (auth.uid() <> p_user_a AND auth.uid() <> p_user_b AND NOT public.is_active_child_safety_officer()) THEN
      RAISE EXCEPTION 'Access Denied: Cannot query block relationship between unrelated accounts.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_blocks b
    WHERE (b.blocker_id = p_user_a AND b.blocked_id = p_user_b)
       OR (b.blocker_id = p_user_b AND b.blocked_id = p_user_a)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.is_mutually_blocked(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_mutually_blocked(uuid, uuid) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. Harden prevent_safety_settings_tampering() (Closes 011 No-Op Trigger)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_safety_settings_tampering()
RETURNS trigger AS $$
DECLARE
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '');
  -- Trigger runs as SECURITY INVOKER so direct authenticated/anon mutations have current_user IN ('authenticated','anon'),
  -- whereas trusted SECURITY DEFINER RPCs (redeem/revoke/tombstone) run with current_user = 'postgres'.
  v_is_service boolean := (
    current_user IN ('service_role', 'supabase_admin', 'postgres')
    AND NOT (current_setting('role', true) IN ('none', '') AND v_jwt_role IN ('authenticated', 'anon'))
  );
BEGIN

  -- Prevent circular guardianship (if user_id has guardian G, G cannot have user_id as guardian)
  IF NEW.guardian_id IS NOT NULL THEN
    IF NEW.guardian_id = NEW.user_id THEN
      RAISE EXCEPTION 'Security Violation: User cannot be their own guardian.' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.profile_safety_settings g
      WHERE g.user_id = NEW.guardian_id
        AND g.guardian_id = NEW.user_id
    ) THEN
      RAISE EXCEPTION 'Security Violation: Circular guardian relationships are prohibited.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT v_is_service THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_child_safety_officer = true THEN
        RAISE EXCEPTION 'Access Denied: Cannot self-assign child safety officer designation.' USING ERRCODE = '42501';
      END IF;
      IF NEW.guardian_id IS NOT NULL OR NEW.age_assurance_level NOT IN ('NONE', 'DECLARED') THEN
        RAISE EXCEPTION 'Access Denied: Verified guardian or elevated age assurance cannot be self-assigned.'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.is_child_safety_officer IS DISTINCT FROM OLD.is_child_safety_officer THEN
        RAISE EXCEPTION 'Access Denied: Cannot modify child safety officer designation.' USING ERRCODE = '42501';
      END IF;
      IF NEW.guardian_id IS DISTINCT FROM OLD.guardian_id THEN
        RAISE EXCEPTION 'Access Denied: Cannot alter guardian linkage directly.' USING ERRCODE = '42501';
      END IF;
      IF NEW.age_assurance_level IS DISTINCT FROM OLD.age_assurance_level
        AND NEW.age_assurance_level NOT IN ('NONE', 'DECLARED') THEN
        RAISE EXCEPTION 'Access Denied: Cannot modify age_assurance_level directly.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 3. Harden Guardian Redemption & Revocation (Circular, Banned & Audit Checks)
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
  v_guardian_ok boolean := false;
  v_existing_guardian uuid;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_guardian_user_id THEN
    RAISE EXCEPTION 'Unauthorized: Caller must be authenticated as the guardian.' USING ERRCODE = '42501';
  END IF;

  -- Confirm guardian profile is active (unbanned & untombstoned)
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_guardian_user_id
      AND p.is_banned = false
      AND p.is_tombstoned = false
  ) INTO v_guardian_ok;

  IF NOT v_guardian_ok THEN
    RAISE EXCEPTION 'Access Denied: Guardian account is inactive or restricted.' USING ERRCODE = '42501';
  END IF;

  SELECT u.email INTO v_guardian_email
  FROM auth.users u
  WHERE u.id = p_guardian_user_id
    AND u.email_confirmed_at IS NOT NULL;

  IF v_guardian_email IS NULL THEN
    RAISE EXCEPTION 'Access Denied: Guardian account must possess a confirmed email address.' USING ERRCODE = '42501';
  END IF;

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

  -- Confirm child profile is also active and not tombstoned/banned
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles cp
    WHERE cp.id = v_consent.child_id
      AND cp.is_banned = false
      AND cp.is_tombstoned = false
  ) THEN
    RAISE EXCEPTION 'Access Denied: Target minor account is inactive or tombstoned.' USING ERRCODE = '42501';
  END IF;

  IF v_consent.child_id = p_guardian_user_id THEN
    RAISE EXCEPTION 'Security Violation: Minor cannot serve as their own guardian.' USING ERRCODE = '42501';
  END IF;

  IF lower(trim(v_guardian_email)) <> lower(trim(v_consent.guardian_email)) THEN
    RAISE EXCEPTION 'Access Denied: Authenticated account email does not match consent token email.' USING ERRCODE = '42501';
  END IF;

  -- Circular guardian prevention
  IF EXISTS (
    SELECT 1 FROM public.profile_safety_settings g
    WHERE g.user_id = p_guardian_user_id AND g.guardian_id = v_consent.child_id
  ) THEN
    RAISE EXCEPTION 'Security Violation: Circular guardian relationships are prohibited.' USING ERRCODE = '42501';
  END IF;

  SELECT s.guardian_id INTO v_existing_guardian
  FROM public.profile_safety_settings s
  WHERE s.user_id = v_consent.child_id
  FOR UPDATE;

  UPDATE public.guardian_consents gc
  SET status = 'EXPIRED',
      updated_at = timezone('utc'::text, now())
  WHERE gc.child_id = v_consent.child_id
    AND gc.id <> v_consent.id
    AND gc.status = 'ACTIVE';

  UPDATE public.guardian_consents gc
  SET status = 'ACTIVE',
      guardian_user_id = p_guardian_user_id,
      consented_at = timezone('utc'::text, now()),
      audit_metadata = p_metadata,
      updated_at = timezone('utc'::text, now())
  WHERE gc.id = v_consent.id;

  UPDATE public.profile_safety_settings s
  SET guardian_id = p_guardian_user_id,
      age_assurance_level = 'GUARDIAN_VERIFIED',
      updated_at = timezone('utc'::text, now())
  WHERE s.user_id = v_consent.child_id;

  INSERT INTO public.system_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_guardian_user_id,
    'GUARDIAN_CONSENT_REDEEMED',
    'GUARDIAN_CONSENT',
    v_consent.id,
    jsonb_build_object(
      'child_id', v_consent.child_id,
      'guardian_user_id', p_guardian_user_id
    )
  );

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
  IF auth.uid() IS NULL OR (auth.uid() <> p_revoking_user_id AND NOT public.is_unbanned_active_admin()) THEN
    RAISE EXCEPTION 'Unauthorized revocation request.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.guardian_consents
  SET status = 'REVOKED',
      revoked_at = timezone('utc'::text, now()),
      revocation_reason = p_reason,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_consent_id
    AND (guardian_user_id = p_revoking_user_id OR public.is_unbanned_active_admin())
    AND status = 'ACTIVE'
  RETURNING child_id INTO v_child_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active consent record not found or unauthorized.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profile_safety_settings
  SET guardian_id = NULL,
      age_assurance_level = 'NONE',
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_child_id;

  UPDATE public.profiles
  SET messaging_permission = 'NOBODY',
      is_private = true
  WHERE id = v_child_id;

  DELETE FROM public.guardian_approved_contacts WHERE child_id = v_child_id;

  INSERT INTO public.system_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_revoking_user_id,
    'GUARDIAN_CONSENT_REVOKED',
    'GUARDIAN_CONSENT',
    p_consent_id,
    jsonb_build_object('child_id', v_child_id, 'reason', left(COALESCE(p_reason, ''), 200))
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 4. Harden Educational Nexus, Messaging Matrix & Group Conversation Guards
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_active_educational_nexus(p_educator_id uuid, p_student_id uuid)
RETURNS boolean AS $$
DECLARE
  v_educator_ok boolean := false;
  v_student_ok boolean := false;
BEGIN
  IF p_educator_id IS NULL OR p_student_id IS NULL OR p_educator_id = p_student_id THEN
    RETURN false;
  END IF;

  -- Require educator to be active and verified EDUCATOR/ADMIN
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_educator_id
      AND p.role IN ('EDUCATOR', 'ADMIN')
      AND p.verification_status = 'VERIFIED'
      AND p.is_banned = false
      AND p.is_tombstoned = false
  ) INTO v_educator_ok;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_student_id
      AND p.is_banned = false
      AND p.is_tombstoned = false
  ) INTO v_student_ok;

  IF NOT v_educator_ok OR NOT v_student_ok THEN
    RETURN false;
  END IF;

  -- Nexus A: Enrolled in an instructional course taught by educator
  IF EXISTS (
    SELECT 1
    FROM public.courses c
    JOIN public.course_enrollments e ON e.course_id = c.id
    WHERE c.instructor_id = p_educator_id
      AND e.user_id = p_student_id
  ) THEN
    RETURN true;
  END IF;

  -- Nexus B: Educator leads or moderates a learning community the student joined (not arbitrary open co-membership)
  IF EXISTS (
    SELECT 1
    FROM public.community_members m1
    JOIN public.community_members m2 ON m1.community_id = m2.community_id
    WHERE m1.user_id = p_educator_id
      AND m1.role IN ('LEAD', 'MODERATOR')
      AND m2.user_id = p_student_id
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.is_guardian_approved_contact_valid(
  p_child_id uuid,
  p_other_id uuid
)
RETURNS boolean AS $$
DECLARE
  v_guardian_id uuid;
  v_guardian_active boolean := false;
BEGIN
  IF p_child_id IS NULL OR p_other_id IS NULL OR p_child_id = p_other_id THEN
    RETURN false;
  END IF;

  SELECT s.guardian_id
  INTO v_guardian_id
  FROM public.profile_safety_settings s
  WHERE s.user_id = p_child_id;

  IF v_guardian_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles gp
    WHERE gp.id = v_guardian_id
      AND gp.is_banned = false
      AND gp.is_tombstoned = false
  ) INTO v_guardian_active;

  IF NOT v_guardian_active THEN
    RETURN false;
  END IF;

  -- Verified guardian themselves
  IF p_other_id = v_guardian_id THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.guardian_approved_contacts gac
    JOIN public.guardian_consents gc ON gc.child_id = gac.child_id
      AND gc.guardian_user_id = v_guardian_id
      AND gc.status = 'ACTIVE'
      AND gc.revoked_at IS NULL
      AND gc.expires_at > timezone('utc'::text, now())
    JOIN public.profiles op ON op.id = gac.approved_user_id
      AND op.is_banned = false
      AND op.is_tombstoned = false
    WHERE gac.child_id = p_child_id
      AND gac.approved_user_id = p_other_id
      AND (
        gac.relationship = 'PARENT_GUARDIAN'
        OR (
          gac.relationship = 'VERIFIED_EDUCATOR'
          AND COALESCE((gc.scope->>'direct_messaging_educators')::boolean, false) = true
          AND op.role IN ('EDUCATOR', 'ADMIN')
          AND op.verification_status = 'VERIFIED'
        )
        OR (
          gac.relationship = 'PEER_FAMILY_FRIEND'
          AND COALESCE((gc.scope->>'direct_messaging_peers')::boolean, false) = true
        )
      )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.is_guardian_approved_contact_valid(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_guardian_approved_contact_valid(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.can_send_direct_message_internal(p_sender_id uuid, p_recipient_id uuid)
RETURNS boolean AS $$
DECLARE
  v_recipient_bracket public.age_bracket_type;
  v_recipient_permission public.messaging_permission_type;
  v_recipient_banned boolean;
  v_recipient_tombstoned boolean;
  v_recipient_role public.user_role;
  v_recipient_verified public.verification_status;
  v_sender_bracket public.age_bracket_type;
  v_sender_permission public.messaging_permission_type;
  v_sender_role public.user_role;
  v_sender_verified public.verification_status;
  v_sender_banned boolean;
  v_sender_tombstoned boolean;
  v_teen_allows_educators boolean := true;
  v_teen_allows_peers boolean := true;
BEGIN
  IF p_sender_id IS NULL OR p_recipient_id IS NULL OR p_sender_id = p_recipient_id THEN
    RETURN false;
  END IF;

  -- Mutual blocks check (both directions)
  IF EXISTS (
    SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = p_recipient_id AND blocked_id = p_sender_id)
       OR (blocker_id = p_sender_id AND blocked_id = p_recipient_id)
  ) THEN
    RETURN false;
  END IF;

  SELECT p.age_bracket, p.messaging_permission, p.role, p.verification_status, p.is_banned, p.is_tombstoned
  INTO v_recipient_bracket, v_recipient_permission, v_recipient_role, v_recipient_verified, v_recipient_banned, v_recipient_tombstoned
  FROM public.profiles p
  WHERE p.id = p_recipient_id;

  IF NOT FOUND OR v_recipient_banned = true OR v_recipient_tombstoned = true THEN
    RETURN false;
  END IF;

  SELECT p.age_bracket, p.messaging_permission, p.role, p.verification_status, p.is_banned, p.is_tombstoned
  INTO v_sender_bracket, v_sender_permission, v_sender_role, v_sender_verified, v_sender_banned, v_sender_tombstoned
  FROM public.profiles p
  WHERE p.id = p_sender_id;

  IF NOT FOUND OR v_sender_banned = true OR v_sender_tombstoned = true THEN
    RETURN false;
  END IF;

  -- Fail-closed on UNKNOWN bracket for either party
  IF v_recipient_bracket = 'UNKNOWN' OR v_sender_bracket = 'UNKNOWN' THEN
    RETURN false;
  END IF;

  -- Never message a recipient whose permission is locked to NOBODY
  IF v_recipient_permission = 'NOBODY' OR v_sender_permission = 'NOBODY' THEN
    RETURN false;
  END IF;

  -- CHILD rules: if EITHER party is CHILD, BOTH any CHILD participant(s) MUST have valid scoped guardian approval!
  IF v_sender_bracket = 'CHILD' THEN
    IF v_sender_permission <> 'GUARDIAN_APPROVED'
      OR NOT public.is_guardian_approved_contact_valid(p_sender_id, p_recipient_id) THEN
      RETURN false;
    END IF;
  END IF;

  IF v_recipient_bracket = 'CHILD' THEN
    IF v_recipient_permission <> 'GUARDIAN_APPROVED'
      OR NOT public.is_guardian_approved_contact_valid(p_recipient_id, p_sender_id) THEN
      RETURN false;
    END IF;
    -- Child recipient has verified and scoped approval of sender (and child sender also verified if applicable)
    RETURN true;
  END IF;

  -- If sender was CHILD and recipient is TEEN/ADULT (not CHILD, and not NOBODY):
  IF v_sender_bracket = 'CHILD' THEN
    IF v_recipient_permission = 'GUARDIAN_APPROVED' THEN
      RETURN public.is_guardian_approved_contact_valid(p_recipient_id, p_sender_id);
    END IF;
    -- Child -> Teen/Adult already verified by child's guardian approved contact + scope; adult recipient permits incoming
    IF v_recipient_bracket = 'TEEN' THEN
      RETURN public.is_guardian_approved_contact_valid(p_recipient_id, p_sender_id);
    END IF;
    RETURN true;
  END IF;

  -- ADULT <-> TEEN symmetric safeguard (no unrestricted adult contact in EITHER direction!)
  IF (v_sender_bracket = 'ADULT' AND v_recipient_bracket = 'TEEN')
     OR (v_sender_bracket = 'TEEN' AND v_recipient_bracket = 'ADULT') THEN
    DECLARE
      v_teen_id uuid := CASE WHEN v_sender_bracket = 'TEEN' THEN p_sender_id ELSE p_recipient_id END;
      v_adult_id uuid := CASE WHEN v_sender_bracket = 'ADULT' THEN p_sender_id ELSE p_recipient_id END;
      v_teen_perm public.messaging_permission_type := CASE
        WHEN v_sender_bracket = 'TEEN' THEN v_sender_permission
        ELSE v_recipient_permission
      END;
    BEGIN
      -- Active guardian or scoped guardian-approved contact is always allowed unless NOBODY
      IF public.is_guardian_approved_contact_valid(v_teen_id, v_adult_id) THEN
        RETURN true;
      END IF;

      -- If teen requires GUARDIAN_APPROVED explicitly, non-approved adults are rejected even with nexus
      IF v_teen_perm = 'GUARDIAN_APPROVED' THEN
        RETURN false;
      END IF;

      -- Check if teen has an active guardian consent that explicitly disabled educator DMs
      SELECT COALESCE(
        (SELECT (gc.scope->>'direct_messaging_educators')::boolean
         FROM public.guardian_consents gc
         WHERE gc.child_id = v_teen_id
           AND gc.status = 'ACTIVE'
           AND gc.revoked_at IS NULL
           AND gc.expires_at > timezone('utc'::text, now())
         ORDER BY gc.created_at DESC LIMIT 1),
        true
      ) INTO v_teen_allows_educators;

      IF NOT v_teen_allows_educators THEN
        RETURN false;
      END IF;

      -- Otherwise require verified EDUCATOR/ADMIN with active educational nexus
      RETURN public.has_active_educational_nexus(v_adult_id, v_teen_id);
    END;
  END IF;

  -- TEEN <-> TEEN rules
  IF v_sender_bracket = 'TEEN' AND v_recipient_bracket = 'TEEN' THEN
    -- Respect guardian consent peer restriction if active consent explicitly set direct_messaging_peers = false
    SELECT COALESCE(
      (SELECT (gc.scope->>'direct_messaging_peers')::boolean
       FROM public.guardian_consents gc
       WHERE gc.child_id = p_sender_id
         AND gc.status = 'ACTIVE'
         AND gc.revoked_at IS NULL
         AND gc.expires_at > timezone('utc'::text, now())
       ORDER BY gc.created_at DESC LIMIT 1),
      true
    ) INTO v_teen_allows_peers;

    IF NOT v_teen_allows_peers AND NOT public.is_guardian_approved_contact_valid(p_sender_id, p_recipient_id) THEN
      RETURN false;
    END IF;

    SELECT COALESCE(
      (SELECT (gc.scope->>'direct_messaging_peers')::boolean
       FROM public.guardian_consents gc
       WHERE gc.child_id = p_recipient_id
         AND gc.status = 'ACTIVE'
         AND gc.revoked_at IS NULL
         AND gc.expires_at > timezone('utc'::text, now())
       ORDER BY gc.created_at DESC LIMIT 1),
      true
    ) INTO v_teen_allows_peers;

    IF NOT v_teen_allows_peers AND NOT public.is_guardian_approved_contact_valid(p_recipient_id, p_sender_id) THEN
      RETURN false;
    END IF;

    IF v_sender_permission = 'GUARDIAN_APPROVED'
       AND NOT public.is_guardian_approved_contact_valid(p_sender_id, p_recipient_id) THEN
      RETURN false;
    END IF;

    IF v_recipient_permission = 'GUARDIAN_APPROVED' THEN
      RETURN public.is_guardian_approved_contact_valid(p_recipient_id, p_sender_id);
    END IF;

    IF v_recipient_permission = 'VERIFIED_EDUCATORS_WITH_NEXUS' THEN
      -- Two teens are not verified educators; explicit guardian approval required
      RETURN public.is_guardian_approved_contact_valid(p_recipient_id, p_sender_id);
    END IF;

    -- MUTUAL_CONNECTIONS (or downgraded EVERYONE -> fail closed to MUTUAL_CONNECTIONS for teens)
    RETURN EXISTS (
      SELECT 1 FROM public.follows f1
      JOIN public.follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
      WHERE f1.follower_id = p_sender_id AND f1.following_id = p_recipient_id
    );
  END IF;

  -- ADULT <-> ADULT rules
  IF v_recipient_permission = 'GUARDIAN_APPROVED' THEN
    RETURN false;
  END IF;

  IF v_recipient_permission = 'VERIFIED_EDUCATORS_WITH_NEXUS' THEN
    RETURN public.has_active_educational_nexus(p_sender_id, p_recipient_id);
  END IF;

  IF v_recipient_permission = 'MUTUAL_CONNECTIONS' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.follows f1
      JOIN public.follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
      WHERE f1.follower_id = p_sender_id AND f1.following_id = p_recipient_id
    );
  END IF;

  -- 'EVERYONE' (ADULT <-> ADULT)
  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- Harden can_post_in_conversation for DIRECT & GROUP threads
CREATE OR REPLACE FUNCTION public.can_post_in_conversation(p_conversation_id uuid, p_sender_id uuid)
RETURNS boolean AS $$
DECLARE
  v_conv_type public.conversation_type;
  v_sender_banned boolean := true;
  v_sender_tombstoned boolean := true;
  v_sender_bracket public.age_bracket_type := 'UNKNOWN';
BEGIN
  SELECT is_banned, is_tombstoned, age_bracket
  INTO v_sender_banned, v_sender_tombstoned, v_sender_bracket
  FROM public.profiles
  WHERE id = p_sender_id;

  IF NOT FOUND OR v_sender_banned = true OR v_sender_tombstoned = true OR v_sender_bracket = 'UNKNOWN' THEN
    RETURN false;
  END IF;

  SELECT type INTO v_conv_type FROM public.conversations WHERE id = p_conversation_id;

  IF v_conv_type = 'DIRECT' THEN
    RETURN NOT EXISTS (
      SELECT 1
      FROM public.conversation_participants cp
      WHERE cp.conversation_id = p_conversation_id
        AND cp.user_id <> p_sender_id
        AND NOT (
          public.can_send_direct_message_internal(p_sender_id, cp.user_id)
          AND public.can_send_direct_message_internal(cp.user_id, p_sender_id)
        )
    );
  END IF;

  -- GROUP conversations: deny if mutually blocked with any participant, or if minor participant cannot communicate safely with sender
  IF EXISTS (
    SELECT 1
    FROM public.conversation_participants cp
    JOIN public.profiles mp ON mp.id = cp.user_id
    LEFT JOIN public.user_blocks b
      ON (b.blocker_id = cp.user_id AND b.blocked_id = p_sender_id)
      OR (b.blocker_id = p_sender_id AND b.blocked_id = cp.user_id)
    WHERE cp.conversation_id = p_conversation_id
      AND cp.user_id <> p_sender_id
      AND (
        b.id IS NOT NULL
        OR (
          (v_sender_bracket = 'CHILD' OR mp.age_bracket = 'CHILD')
          AND NOT public.can_send_direct_message_internal(p_sender_id, cp.user_id)
        )
        OR (
          ((v_sender_bracket = 'ADULT' AND mp.age_bracket = 'TEEN') OR (v_sender_bracket = 'TEEN' AND mp.age_bracket = 'ADULT'))
          AND NOT public.can_send_direct_message_internal(p_sender_id, cp.user_id)
        )
      )
  ) THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- Close conversation_participants self-insert bypass from 011
DROP POLICY IF EXISTS "conversation_participants_insert_safe" ON public.conversation_participants;
CREATE POLICY "conversation_participants_insert_safe"
  ON public.conversation_participants FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      auth.uid() = user_id
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.is_banned = false
          AND p.is_tombstoned = false
          AND p.age_bracket <> 'UNKNOWN'
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.conversation_participants cp
        WHERE cp.conversation_id = conversation_participants.conversation_id
      )
    )
    OR (
      auth.uid() <> user_id
      AND public.is_conversation_member(conversation_id, auth.uid())
      AND public.can_send_direct_message(auth.uid(), user_id)
      AND public.can_send_direct_message(user_id, auth.uid())
      AND (
        (SELECT c.type FROM public.conversations c WHERE c.id = conversation_participants.conversation_id) <> 'DIRECT'
        OR (SELECT count(*) FROM public.conversation_participants cp WHERE cp.conversation_id = conversation_participants.conversation_id) < 2
      )
    )
  );

-- ------------------------------------------------------------------------------
-- 5. Unified Reporting Categories, Lifecycle States, Appeals & Moderation Audit
-- ------------------------------------------------------------------------------
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'OTHER'
    CHECK (category IN (
      'HARASSMENT',
      'INAPPROPRIATE_CONTACT',
      'IMPERSONATION',
      'UNSAFE_CONTENT',
      'PRIVACY_VIOLATION',
      'SPAM',
      'SUSPICIOUS_ACTIVITY',
      'OTHER'
    )),
  ADD COLUMN IF NOT EXISTS workflow_state text NOT NULL DEFAULT 'NEW'
    CHECK (workflow_state IN (
      'NEW',
      'TRIAGED',
      'UNDER_REVIEW',
      'ACTION_REQUIRED',
      'RESOLVED',
      'DISMISSED',
      'ESCALATED'
    )),
  ADD COLUMN IF NOT EXISTS appeal_status text NOT NULL DEFAULT 'NONE'
    CHECK (appeal_status IN ('NONE', 'PENDING', 'APPROVED', 'DENIED')),
  ADD COLUMN IF NOT EXISTS appeal_reason text
    CHECK (appeal_reason IS NULL OR char_length(appeal_reason) <= 1000),
  ADD COLUMN IF NOT EXISTS appealed_at timestamptz,
  ADD COLUMN IF NOT EXISTS appeal_reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS appeal_decision_notes text
    CHECK (appeal_decision_notes IS NULL OR char_length(appeal_decision_notes) <= 1000);

ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS ck_report_no_self_moderation;
ALTER TABLE public.reports
  ADD CONSTRAINT ck_report_no_self_moderation CHECK (
    (resolved_by IS NULL OR resolved_by <> reporter_id)
    AND (resolved_by IS NULL OR target_type::text <> 'USER' OR resolved_by <> target_id)
    AND (appeal_reviewed_by IS NULL OR appeal_reviewed_by <> resolved_by)
    AND (appeal_reviewed_by IS NULL OR appeal_reviewed_by <> reporter_id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_reports_active_per_target
  ON public.reports(reporter_id, target_type, target_id)
  WHERE workflow_state IN ('NEW', 'TRIAGED', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'ESCALATED');

CREATE TABLE IF NOT EXISTS public.moderation_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  from_state text,
  to_state text NOT NULL,
  action_taken text NOT NULL,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  is_automated_triage boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_moderation_audit_logs_report
  ON public.moderation_audit_logs(report_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.prevent_moderation_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Security Violation: moderation_audit_logs is append-only and cannot be %.', TG_OP
    USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_moderation_audit_append_only ON public.moderation_audit_logs;
CREATE TRIGGER trg_moderation_audit_append_only
  BEFORE UPDATE OR DELETE ON public.moderation_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_moderation_audit_mutation();

ALTER TABLE public.moderation_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "moderation_audit_select_authorized" ON public.moderation_audit_logs;
CREATE POLICY "moderation_audit_select_authorized"
  ON public.moderation_audit_logs FOR SELECT
  TO authenticated
  USING (
    public.is_active_child_safety_officer()
    OR (
      public.is_unbanned_active_admin()
      AND EXISTS (
        SELECT 1 FROM public.reports r
        WHERE r.id = report_id AND r.is_child_safety_alert = false
      )
    )
  );

DROP POLICY IF EXISTS "moderation_audit_service_role_all" ON public.moderation_audit_logs;
CREATE POLICY "moderation_audit_service_role_all"
  ON public.moderation_audit_logs FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON public.moderation_audit_logs TO authenticated;
GRANT ALL ON public.moderation_audit_logs TO service_role;

-- ------------------------------------------------------------------------------
-- 6. Upgrade Migration 011 RLS Policies to Enforce Active Unbanned Authority
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_privacy_aware" ON public.profiles;
CREATE POLICY "profiles_select_privacy_aware"
  ON public.profiles FOR SELECT
  USING (
    auth.uid() = id
    OR public.is_unbanned_active_admin()
    OR public.is_active_child_safety_officer()
    OR EXISTS (
      SELECT 1 FROM public.profile_safety_settings s
      WHERE s.user_id = public.profiles.id AND s.guardian_id = auth.uid()
    )
    OR (
      is_private = false
      AND age_bracket = 'ADULT'
      AND is_banned = false
      AND is_tombstoned = false
      AND (auth.uid() IS NULL OR NOT public.is_mutually_blocked(auth.uid(), public.profiles.id))
    )
  );

DROP POLICY IF EXISTS "reports_select_restricted" ON public.reports;
CREATE POLICY "reports_select_restricted"
  ON public.reports FOR SELECT
  TO authenticated
  USING (
    auth.uid() = reporter_id
    OR (
      public.is_unbanned_active_admin()
      AND is_child_safety_alert = false
    )
    OR (
      is_child_safety_alert = true
      AND (
        public.is_active_child_safety_officer()
        OR (public.is_unbanned_active_admin() AND assigned_specialist_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "reports_update_admin" ON public.reports;
CREATE POLICY "reports_update_admin"
  ON public.reports FOR UPDATE
  TO authenticated
  USING (
    public.is_active_child_safety_officer()
    OR (public.is_unbanned_active_admin() AND is_child_safety_alert = false)
  )
  WITH CHECK (
    public.is_active_child_safety_officer()
    OR (public.is_unbanned_active_admin() AND is_child_safety_alert = false)
  );

DROP POLICY IF EXISTS "guardian_consents_select" ON public.guardian_consents;
CREATE POLICY "guardian_consents_select"
  ON public.guardian_consents FOR SELECT
  TO authenticated
  USING (
    auth.uid() = child_id
    OR auth.uid() = guardian_user_id
    OR public.is_active_child_safety_officer()
  );

DROP POLICY IF EXISTS "privacy_requests_select_own" ON public.user_privacy_requests;
CREATE POLICY "privacy_requests_select_own"
  ON public.user_privacy_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_unbanned_active_admin());

