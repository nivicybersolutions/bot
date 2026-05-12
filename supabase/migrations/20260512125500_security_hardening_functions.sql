-- Security hardening migration (conservative, non-breaking):
-- 1) Pin search_path for SECURITY DEFINER functions to avoid search_path hijacking.
-- 2) Revoke anon/authenticated EXECUTE only for server-only/admin-only RPCs.
--    NOTE: Do NOT revoke get_profile_precheck / set_pending_mfa because frontend auth flow uses them.

-- 1) Pin search_path for key SECURITY DEFINER functions
DO $$
BEGIN
  BEGIN
    ALTER FUNCTION public.generate_referral_code(uuid) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.process_referral_reward(uuid, uuid, text, integer, integer) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.adjust_credits(uuid, integer, text) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.add_credits(uuid, integer) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.deduct_credits(uuid, integer) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.refund_credits(uuid, integer) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.activate_subscription(uuid, integer, integer) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.check_master_access(text) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.is_admin() SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.rls_auto_enable() SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.update_policy_with_audit(text, text, text, uuid, text) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.set_pending_mfa(boolean) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.set_pending_mfa(uuid, boolean) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    ALTER FUNCTION public.get_profile_precheck(text) SET search_path = public, pg_catalog;
  EXCEPTION WHEN undefined_function THEN NULL; END;
END $$;

-- 2) Revoke RPC execution from public client roles for server-only functions
DO $$
BEGIN
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.add_credits(uuid, integer) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.deduct_credits(uuid, integer) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.adjust_credits(uuid, integer, text) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.refund_credits(uuid, integer) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.activate_subscription(uuid, integer, integer) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.generate_referral_code(uuid) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.process_referral_reward(uuid, uuid, text, integer, integer) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.check_master_access(text) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
  BEGIN
    REVOKE EXECUTE ON FUNCTION public.update_policy_with_audit(text, text, text, uuid, text) FROM anon, authenticated;
  EXCEPTION WHEN undefined_function THEN NULL; END;
END $$;
