-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: CHILD SAFETY & PRIVACY (011)
-- ==============================================================================

BEGIN;

-- 1. Drop Triggers
DROP TRIGGER IF EXISTS trg_prevent_safety_settings_tampering ON public.profile_safety_settings;
DROP TRIGGER IF EXISTS trg_prevent_child_safety_tampering ON public.profiles;
DROP TRIGGER IF EXISTS trg_minor_privacy_defaults ON public.profiles;
DROP TRIGGER IF EXISTS trg_profiles_safety_settings ON public.profiles;

DROP FUNCTION IF EXISTS public.prevent_safety_settings_tampering();
DROP FUNCTION IF EXISTS public.prevent_child_safety_tampering();
DROP FUNCTION IF EXISTS public.enforce_minor_privacy_defaults();
DROP FUNCTION IF EXISTS public.handle_new_user_safety_settings();

-- 2. Restore 002 Baseline RLS Policies (Must precede dropping dependent functions)
DROP POLICY IF EXISTS "profiles_select_privacy_aware" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_public_adults" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_public" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "profiles_update_owner" ON public.profiles;
CREATE POLICY "profiles_update_owner" ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "conversation_participants_insert_safe" ON public.conversation_participants;
CREATE POLICY "conversation_participants_insert" ON public.conversation_participants FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_conversation_member(conversation_id, auth.uid())
    OR NOT EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = conversation_participants.conversation_id
    )
  );

DROP POLICY IF EXISTS "messages_insert_dynamic_safe" ON public.messages;
CREATE POLICY "messages_insert" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND public.is_conversation_member(conversation_id, auth.uid()));

DROP POLICY IF EXISTS "reports_select_restricted" ON public.reports;
CREATE POLICY "reports_select_admin" ON public.reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.is_platform_admin(auth.uid()));

-- 3. Drop RPCs
DROP FUNCTION IF EXISTS public.is_active_admin();
DROP FUNCTION IF EXISTS public.execute_user_privacy_tombstone(uuid);
DROP FUNCTION IF EXISTS public.revoke_guardian_consent(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.redeem_guardian_consent_token(text, uuid, jsonb);
DROP FUNCTION IF EXISTS public.can_post_in_conversation(uuid, uuid);
DROP FUNCTION IF EXISTS public.can_send_direct_message(uuid, uuid);
DROP FUNCTION IF EXISTS public.can_send_direct_message_internal(uuid, uuid);
DROP FUNCTION IF EXISTS public.has_active_educational_nexus(uuid, uuid);
DROP FUNCTION IF EXISTS public.calculate_conservative_age(varchar);

-- 4. Revert Migration 009 Constraint
ALTER TABLE public.ai_learning_sessions
  DROP CONSTRAINT IF EXISTS ai_sessions_age_group_check;

UPDATE public.ai_learning_sessions SET age_group = 'ADULT' WHERE age_group = 'UNKNOWN';

ALTER TABLE public.ai_learning_sessions
  ADD CONSTRAINT ai_sessions_age_group_check CHECK (age_group IN ('CHILD', 'TEEN', 'ADULT'));

-- 5. Drop Tables
DROP TABLE IF EXISTS public.user_privacy_requests CASCADE;
DROP TABLE IF EXISTS public.user_blocks CASCADE;
DROP TABLE IF EXISTS public.guardian_approved_contacts CASCADE;
DROP TABLE IF EXISTS public.guardian_consents CASCADE;
DROP TABLE IF EXISTS public.profile_safety_settings CASCADE;

-- 6. Drop Added Columns
ALTER TABLE public.reports
  DROP COLUMN IF EXISTS assigned_specialist_id,
  DROP COLUMN IF EXISTS is_child_safety_alert,
  DROP COLUMN IF EXISTS severity;

ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS is_tombstoned,
  DROP COLUMN IF EXISTS messaging_permission,
  DROP COLUMN IF EXISTS is_private,
  DROP COLUMN IF EXISTS age_bracket;

-- 7. Drop Types
DROP TYPE IF EXISTS public.safety_report_severity;
DROP TYPE IF EXISTS public.privacy_request_status;
DROP TYPE IF EXISTS public.privacy_request_type;
DROP TYPE IF EXISTS public.consent_verification_method;
DROP TYPE IF EXISTS public.consent_status_type;
DROP TYPE IF EXISTS public.messaging_permission_type;
DROP TYPE IF EXISTS public.age_assurance_level;
DROP TYPE IF EXISTS public.age_bracket_type;

-- 8. Revert report_target Enum (Reconstruct pristine 002 baseline)
DO $$
BEGIN
  -- Fail-safe: Refuse rollback if active MESSAGE reports exist
  IF EXISTS (SELECT 1 FROM public.reports WHERE target_type::text = 'MESSAGE') THEN
    RAISE EXCEPTION 'Rollback Aborted: public.reports contains active records with target_type = ''MESSAGE''. Decommission or migrate these records before rolling back migration 011.'
      USING ERRCODE = '23514';
  END IF;

  -- Rename extended enum
  ALTER TYPE public.report_target RENAME TO report_target_old;

  -- Recreate original 002 baseline enum without MESSAGE
  CREATE TYPE public.report_target AS ENUM (
    'POST',
    'COMMENT',
    'USER',
    'COMMUNITY'
  );

  -- Migrate dependent column on public.reports
  ALTER TABLE public.reports 
    ALTER COLUMN target_type TYPE public.report_target 
    USING target_type::text::public.report_target;

  -- Drop temporary enum
  DROP TYPE public.report_target_old;
END $$;

COMMIT;
