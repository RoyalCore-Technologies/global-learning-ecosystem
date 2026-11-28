-- ==============================================================================
-- LEARNOVA PLATFORM — ROLLBACK: GLOBAL LOCALIZATION (012)
-- Milestone: P4 — Global Localization, Multilingual AI & Regional Accessibility
-- Description: Safely drops localization columns, constraints, and indexes
--              added in 012_global_localization.sql.
-- ==============================================================================

-- 1. Rollback notifications localization metadata
DROP INDEX IF EXISTS public.idx_notifications_template_key;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS ck_notifications_template_key;
ALTER TABLE public.notifications DROP COLUMN IF EXISTS template_params;
ALTER TABLE public.notifications DROP COLUMN IF EXISTS template_key;

-- 2. Rollback courses content language
DROP INDEX IF EXISTS public.idx_courses_discovery_lang;
DROP INDEX IF EXISTS public.idx_courses_language;
ALTER TABLE public.courses DROP CONSTRAINT IF EXISTS ck_courses_language;
ALTER TABLE public.courses DROP COLUMN IF EXISTS language;

-- 3. Restore handle_new_user() to migration 002 definition
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_assigned_role public.user_role;
  v_raw_role text;
  v_username text;
  v_display_name text;
BEGIN
  v_raw_role := NEW.raw_user_meta_data->>'role';

  IF v_raw_role IN ('STUDENT', 'BEGINNER') THEN
    v_assigned_role := v_raw_role::public.user_role;
  ELSE
    v_assigned_role := 'STUDENT'::public.user_role;
  END IF;

  v_username := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
    'user_' || substr(NEW.id::text, 1, 8)
  );

  v_display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name'), ''),
    'Learner'
  );

  INSERT INTO public.profiles (
    id,
    username,
    display_name,
    role,
    avatar_url
  ) VALUES (
    NEW.id,
    v_username,
    v_display_name,
    v_assigned_role,
    NEW.raw_user_meta_data->>'avatar_url'
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres;
DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
  GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_admin;
END IF; END $$;

-- 4. Rollback profiles preferred UI language
DROP INDEX IF EXISTS public.idx_profiles_preferred_language;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS ck_profiles_preferred_language;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS preferred_language;
