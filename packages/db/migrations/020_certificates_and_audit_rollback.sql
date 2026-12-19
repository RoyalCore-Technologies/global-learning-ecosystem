-- Rollback for 020_certificates_and_audit.sql
DROP POLICY IF EXISTS "course_certificates_select_own" ON public.course_certificates;
DROP TABLE IF EXISTS public.certificate_verification_logs CASCADE;
DROP TABLE IF EXISTS public.course_certificates CASCADE;
