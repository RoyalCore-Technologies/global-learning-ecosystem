-- ==============================================================================
-- LEARNOVA PLATFORM — GLOBAL LOCALIZATION & MULTILINGUAL FOUNDATION (012)
-- Engine: PostgreSQL 15+ / Supabase
-- Milestone: P4 — Global Localization, Multilingual AI & Regional Accessibility
-- Description: Establishes database foundation for global multilingual operation:
--              1. Adds independent preferred UI language to user profiles.
--              2. Adds independent content language to courses.
--              3. Adds template-based localization metadata to notifications.
--              4. Enforces BCP 47 language format check constraints.
--              5. Provisions multi-column language discovery indexes.
--              6. Preserves existing RLS policies, permissions, and age safeguards.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Profiles: Independent Preferred UI Language
-- ------------------------------------------------------------------------------
-- English ('en') is the authoritative default for all existing and new profiles.
-- Fully decoupled from course content language and learner age classifications.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_language text NOT NULL DEFAULT 'en';

DO $$ BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT ck_profiles_preferred_language
    CHECK (preferred_language ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_preferred_language
  ON public.profiles(preferred_language);

-- Enhance handle_new_user() trigger function to preserve user-chosen UI language
-- if provided in auth.users.raw_user_meta_data during onboarding, while enforcing 'en' fallback.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_assigned_role public.user_role;
  v_raw_role text;
  v_username text;
  v_display_name text;
  v_preferred_lang text;
BEGIN
  v_raw_role := NEW.raw_user_meta_data->>'role';

  -- Strict sanitization: only unprivileged onboarding roles can be chosen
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

  -- Sanitize preferred language: fallback to 'en' if missing or non-BCP47
  v_preferred_lang := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'preferred_language', 'en')));
  IF v_preferred_lang !~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$' THEN
    v_preferred_lang := 'en';
  END IF;

  INSERT INTO public.profiles (
    id,
    username,
    display_name,
    role,
    avatar_url,
    preferred_language
  ) VALUES (
    NEW.id,
    v_username,
    v_display_name,
    v_assigned_role,
    NEW.raw_user_meta_data->>'avatar_url',
    v_preferred_lang
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres;
DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
  GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_admin;
END IF; END $$;

-- ------------------------------------------------------------------------------
-- 2. Courses: Independent Content Language
-- ------------------------------------------------------------------------------
-- Instructors can publish courses in any language independently of the learner's UI.
-- Default is 'en' for all existing courses.
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';

DO $$ BEGIN
  ALTER TABLE public.courses
    ADD CONSTRAINT ck_courses_language
    CHECK (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE INDEX IF NOT EXISTS idx_courses_language
  ON public.courses(language);

-- Multilingual Course Discovery Index: accelerates queries filtering published
-- courses by language, tier, and level.
CREATE INDEX IF NOT EXISTS idx_courses_discovery_lang
  ON public.courses(is_published, language, level, tier)
  WHERE is_published = true;

-- ------------------------------------------------------------------------------
-- 3. Notifications: Localization Template Metadata
-- ------------------------------------------------------------------------------
-- Evaluated against existing trigger architecture: maintains title and body as
-- NOT NULL fallback fields for legacy and external clients, while storing
-- template_key and structured template_params (JSONB) for client-side i18n rendering.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS template_key text,
  ADD COLUMN IF NOT EXISTS template_params jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$ BEGIN
  ALTER TABLE public.notifications
    ADD CONSTRAINT ck_notifications_template_key
    CHECK (template_key IS NULL OR (char_length(template_key) >= 3 AND char_length(template_key) <= 100));
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE INDEX IF NOT EXISTS idx_notifications_template_key
  ON public.notifications(template_key)
  WHERE template_key IS NOT NULL;
