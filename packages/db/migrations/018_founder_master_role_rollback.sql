-- ==============================================================================
-- ROLLBACK 018: Remove single-founder index and restore 001 role trigger
-- Note: PostgreSQL does not support dropping a single ENUM value safely in-place;
-- ensure no profile holds role='FOUNDER' before rolling back application code.
-- ==============================================================================
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role::text = 'FOUNDER') THEN
    RAISE EXCEPTION 'Rollback aborted: at least one FOUNDER profile exists.';
  END IF;
END $$;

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

  IF (jwt_role = 'authenticated') THEN
    IF (TG_OP = 'INSERT') THEN
      IF NEW.role IN ('EDUCATOR', 'CREATOR', 'RESEARCHER', 'ADMIN') THEN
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

  IF (jwt_role = 'service_role' OR current_user = 'postgres' OR current_user = 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;
