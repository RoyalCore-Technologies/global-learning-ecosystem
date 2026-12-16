-- ==============================================================================
-- MIGRATION 018: EXCLUSIVE FOUNDER MASTER ROLE & PRIVILEGE BOUNDARY
-- Zero hardcoded passwords, emails, UUIDs, or backdoors.
-- Founder identity MUST be established exclusively via offline owner-authorized SQL.
-- ==============================================================================

-- 1. Extend public.user_role enum with FOUNDER
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'FOUNDER';

-- 2. Harden zero-trust role trigger so:
--    (a) neither authenticated users NOR ordinary ADMIN JWT contexts can assign/modify FOUNDER
--    (b) at most ONE FOUNDER profile can ever exist (serialized via advisory lock)
CREATE OR REPLACE FUNCTION public.prevent_unauthorized_role_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  jwt_role text;
  jwt_claims jsonb;
BEGIN
  jwt_claims := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  jwt_role := COALESCE(jwt_claims->>'role', '');

  -- Rule 0: FOUNDER role mutations are strictly prohibited for authenticated/JWT callers
  -- and permitted ONLY under direct offline database owner execution (postgres/supabase_admin).
  IF (
    (TG_OP = 'INSERT' AND NEW.role::text = 'FOUNDER')
    OR (TG_OP = 'UPDATE' AND (NEW.role::text = 'FOUNDER' OR OLD.role::text = 'FOUNDER') AND NEW.role IS DISTINCT FROM OLD.role)
  ) THEN
    IF jwt_role IN ('authenticated', 'anon') OR current_user NOT IN ('postgres', 'supabase_admin') THEN
      RAISE EXCEPTION 'Security Violation: Exclusive FOUNDER role can only be established by offline database owner authorization.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.role::text = 'FOUNDER' THEN
      PERFORM pg_advisory_xact_lock(hashtext('learnova:single_founder_lock'));
      IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE role::text = 'FOUNDER'
          AND id <> NEW.id
      ) THEN
        RAISE EXCEPTION 'Security Violation: Only one FOUNDER Master Account may exist on Learnova.'
          USING ERRCODE = '23505';
      END IF;
    END IF;
  END IF;

  -- Priority 1: Authenticated end-user restrictions
  IF (jwt_role = 'authenticated') THEN
    IF (TG_OP = 'INSERT') THEN
      IF NEW.role::text IN ('EDUCATOR', 'CREATOR', 'RESEARCHER', 'ADMIN', 'FOUNDER') THEN
        RAISE EXCEPTION 'Access Denied: Self-assignment of privileged role [%] is strictly forbidden.', NEW.role
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF (TG_OP = 'UPDATE') THEN
      IF (NEW.role IS DISTINCT FROM OLD.role) THEN
        RAISE EXCEPTION 'Access Denied: Direct role modifications are prohibited.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  -- Priority 2: Service role / migrations / DB owner
  IF (jwt_role = 'service_role' OR current_user = 'postgres' OR current_user = 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_unauthorized_role_assignment() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prevent_unauthorized_role_assignment() TO postgres;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    GRANT EXECUTE ON FUNCTION public.prevent_unauthorized_role_assignment() TO supabase_admin;
  END IF;
END $$;
