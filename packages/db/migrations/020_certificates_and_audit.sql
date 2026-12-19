-- ==============================================================================
-- Migration 020: Course Certificate Persistence, Revocation & Verification Audit
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.course_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL UNIQUE REFERENCES public.course_enrollments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  verification_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  revoked_at timestamptz,
  revoked_reason text,
  revoked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  issued_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT chk_revoked_timestamp CHECK (
    (status = 'ACTIVE' AND revoked_at IS NULL) OR
    (status = 'REVOKED' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_course_certificates_user ON public.course_certificates(user_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_course_certificates_course ON public.course_certificates(course_id);
CREATE INDEX IF NOT EXISTS idx_course_certificates_code ON public.course_certificates(verification_code);

CREATE TABLE IF NOT EXISTS public.certificate_verification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_id uuid REFERENCES public.course_certificates(id) ON DELETE CASCADE,
  verification_code text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('VALID', 'REVOKED', 'INVALID', 'NOT_FOUND')),
  verified_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_cert_verification_logs_cert ON public.certificate_verification_logs(certificate_id, verified_at DESC);

ALTER TABLE public.course_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_certificates FORCE ROW LEVEL SECURITY;

ALTER TABLE public.certificate_verification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_verification_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "course_certificates_select_own" ON public.course_certificates;
CREATE POLICY "course_certificates_select_own"
  ON public.course_certificates FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON public.course_certificates FROM PUBLIC, anon;
GRANT SELECT ON public.course_certificates TO authenticated;
GRANT ALL ON public.course_certificates TO service_role;

REVOKE ALL ON public.certificate_verification_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.certificate_verification_logs TO service_role;
