-- Migration: Redefine get_profile_precheck to return MFA and legacy OTP flags
-- Date: 2026-05-21

DROP FUNCTION IF EXISTS public.get_profile_precheck(text);

CREATE OR REPLACE FUNCTION public.get_profile_precheck(search_email text)
 RETURNS TABLE(email text, status text, mfa_enabled boolean, legacy_otp_enabled boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, pg_catalog
 AS $$
 BEGIN
   RETURN QUERY
   SELECT p.email, p.status, p.mfa_enabled, p.legacy_otp_enabled
   FROM public.profiles p
   WHERE p.email ILIKE search_email
   LIMIT 1;
 END;
 $$;
