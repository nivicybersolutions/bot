-- Auth security hardening: MFA completion, abuse logging, RLS, RPC lockdown
-- Apply via: supabase db push / migration runner

-- ─── Security event log (monitoring: Sentry, Grafana, Supabase logs) ───
CREATE TABLE IF NOT EXISTS public.auth_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  ip_address text,
  email_hash text,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_security_events_created ON public.auth_security_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_security_events_type ON public.auth_security_events (event_type);

ALTER TABLE public.auth_security_events ENABLE ROW LEVEL SECURITY;

-- No client access; service role / backend only
REVOKE ALL ON public.auth_security_events FROM anon, authenticated;

-- ─── Server-only MFA completion (never trust client to clear pending_mfa) ───
CREATE OR REPLACE FUNCTION public.complete_mfa_verification_svc(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;
  UPDATE public.profiles
  SET
    pending_mfa = false,
    failed_otp_attempts = 0,
    updated_at = now()
  WHERE id = p_user_id
    AND pending_mfa = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'mfa_not_pending';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_mfa_verification_svc(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.complete_mfa_verification_svc(uuid) FROM anon, authenticated;

-- Harden set_pending_mfa: clients may only SET true (lock), never clear MFA
CREATE OR REPLACE FUNCTION public.set_pending_mfa(mfa_value boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF mfa_value = false THEN
    RAISE EXCEPTION 'mfa_clear_forbidden_use_server';
  END IF;
  UPDATE public.profiles
  SET pending_mfa = true, updated_at = now()
  WHERE id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_pending_mfa(boolean) TO authenticated;

-- Prevent authenticated users from clearing pending_mfa via direct UPDATE (Burp bypass)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'profiles_no_mfa_bypass_on_update'
  ) THEN
    -- RESTRICTIVE (PG15+): AND-combined with permissive policies — blocks MFA flag tampering
    CREATE POLICY profiles_no_mfa_bypass_on_update ON public.profiles
      AS RESTRICTIVE
      FOR UPDATE TO authenticated
      USING (auth.uid() = id)
      WITH CHECK (
        auth.uid() = id
        AND pending_mfa IS NOT DISTINCT FROM (
          SELECT p.pending_mfa FROM public.profiles p WHERE p.id = auth.uid()
        )
      );
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Revoke dangerous anon access on sensitive tables (defense in depth)
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'credit_transactions', 'payments', 'audit_logs', 'admins', 'api_nodes'
  ]) LOOP
    BEGIN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXCEPTION WHEN undefined_table THEN NULL;
    END;
  END LOOP;
END $$;

-- Storage: ensure no public buckets (adjust bucket names to your project)
DO $$
BEGIN
  UPDATE storage.buckets SET public = false WHERE public = true;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

COMMENT ON TABLE public.auth_security_events IS
  'Append-only security telemetry: OTP failures, CAPTCHA failures, rate limits. Ingest to Grafana/Sentry.';

COMMENT ON FUNCTION public.complete_mfa_verification_svc(uuid) IS
  'Service-role only. Clears pending_mfa after Supabase verifyOtp + validated JWT on API.';
