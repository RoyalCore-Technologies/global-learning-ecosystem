-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: P3 TRUST, SAFETY & MODERATION HARDENING (017)
-- Engine: PostgreSQL 15+ / Supabase / PGlite
-- Milestone: P3
-- ==============================================================================

DROP TRIGGER IF EXISTS trg_moderation_audit_append_only ON public.moderation_audit_logs;
DROP FUNCTION IF EXISTS public.prevent_moderation_audit_mutation();
DROP TABLE IF EXISTS public.moderation_audit_logs;

-- Restore 011 policies cleanly before dropping 017 helper functions
DROP POLICY IF EXISTS "profiles_select_privacy_aware" ON public.profiles;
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

DROP POLICY IF EXISTS "reports_select_restricted" ON public.reports;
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

DROP POLICY IF EXISTS "reports_update_admin" ON public.reports;
CREATE POLICY "reports_update_admin"
  ON public.reports FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin(auth.uid()))
  WITH CHECK (public.is_platform_admin(auth.uid()));

DROP POLICY IF EXISTS "guardian_consents_select" ON public.guardian_consents;
CREATE POLICY "guardian_consents_select"
  ON public.guardian_consents FOR SELECT
  TO authenticated
  USING (
    auth.uid() = child_id
    OR auth.uid() = guardian_user_id
    OR public.is_platform_admin(auth.uid())
  );

DROP POLICY IF EXISTS "privacy_requests_select_own" ON public.user_privacy_requests;
CREATE POLICY "privacy_requests_select_own"
  ON public.user_privacy_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));

DROP INDEX IF EXISTS public.uq_reports_active_per_target;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS ck_report_no_self_moderation;
ALTER TABLE public.reports
  DROP COLUMN IF EXISTS appeal_decision_notes,
  DROP COLUMN IF EXISTS appeal_reviewed_by,
  DROP COLUMN IF EXISTS appealed_at,
  DROP COLUMN IF EXISTS appeal_reason,
  DROP COLUMN IF EXISTS appeal_status,
  DROP COLUMN IF EXISTS workflow_state,
  DROP COLUMN IF EXISTS category;

DROP POLICY IF EXISTS "conversation_participants_insert_safe" ON public.conversation_participants;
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

DROP FUNCTION IF EXISTS public.is_mutually_blocked(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_active_child_safety_officer();
DROP FUNCTION IF EXISTS public.is_guardian_approved_contact_valid(uuid, uuid);
