-- Migration: Fix All RLS Recursions and Duplicate Policies
-- Date: 2026-05-21

-- 1. Drop all existing RLS policies in the public schema to prevent duplicate conflicts
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN 
        SELECT policyname, tablename 
        FROM pg_policies 
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', pol.policyname, pol.tablename);
    END LOOP;
END $$;

-- 2. Define clean, non-recursive RLS policies for each table

-- ─── PROFILES ────────────────────────────────────────────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated 
  USING ((id = auth.uid()) OR public.is_admin());
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE TO authenticated 
  USING ((id = auth.uid()) OR public.is_admin()) 
  WITH CHECK ((id = auth.uid()) OR public.is_admin());
CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT 
  WITH CHECK (true);
CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE TO authenticated 
  USING (public.is_admin());

-- ─── ADMINS ──────────────────────────────────────────────────────────
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins_select" ON public.admins FOR SELECT TO authenticated 
  USING (id = auth.uid());
CREATE POLICY "admins_admin_all" ON public.admins FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── API_NODES ───────────────────────────────────────────────────────
ALTER TABLE public.api_nodes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "api_nodes_select" ON public.api_nodes FOR SELECT TO authenticated 
  USING (true);
CREATE POLICY "api_nodes_admin_all" ON public.api_nodes FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── MODULES ─────────────────────────────────────────────────────────
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "modules_select" ON public.modules FOR SELECT TO authenticated 
  USING (true);
CREATE POLICY "modules_admin_all" ON public.modules FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── SUB_MODULES ──────────────────────────────────────────────────────
ALTER TABLE public.sub_modules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sub_modules_select" ON public.sub_modules FOR SELECT TO authenticated 
  USING (true);
CREATE POLICY "sub_modules_admin_all" ON public.sub_modules FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── PENDING_REGISTRATIONS ───────────────────────────────────────────
ALTER TABLE public.pending_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pending_registrations_select" ON public.pending_registrations FOR SELECT TO authenticated 
  USING ((email = (auth.jwt()->>'email')) OR public.is_admin());
CREATE POLICY "pending_registrations_insert" ON public.pending_registrations FOR INSERT 
  WITH CHECK (true);
CREATE POLICY "pending_registrations_admin_all" ON public.pending_registrations FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── PAYMENTS ────────────────────────────────────────────────────────
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payments_select" ON public.payments FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "payments_admin_all" ON public.payments FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── PHONE_CHANGE_REQUESTS ────────────────────────────────────────────
ALTER TABLE public.phone_change_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "phone_change_requests_select" ON public.phone_change_requests FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "phone_change_requests_insert" ON public.phone_change_requests FOR INSERT TO authenticated 
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "phone_change_requests_admin_all" ON public.phone_change_requests FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── CREDIT_TRANSACTIONS ──────────────────────────────────────────────
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "credit_transactions_select" ON public.credit_transactions FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "credit_transactions_insert" ON public.credit_transactions FOR INSERT TO authenticated 
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "credit_transactions_admin_all" ON public.credit_transactions FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── UNBINDING_REQUESTS ───────────────────────────────────────────────
ALTER TABLE public.unbinding_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "unbinding_requests_select" ON public.unbinding_requests FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "unbinding_requests_insert" ON public.unbinding_requests FOR INSERT TO authenticated 
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "unbinding_requests_admin_all" ON public.unbinding_requests FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── AUDIT_LOGS ───────────────────────────────────────────────────────
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit_logs_select" ON public.audit_logs FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "audit_logs_insert" ON public.audit_logs FOR INSERT 
  WITH CHECK (true);
CREATE POLICY "audit_logs_admin_all" ON public.audit_logs FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── ADMIN_NOTIFICATIONS ──────────────────────────────────────────────
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_notifications_select" ON public.admin_notifications FOR SELECT TO authenticated 
  USING (public.is_admin());
CREATE POLICY "admin_notifications_admin_all" ON public.admin_notifications FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── SECURITY_CONFIG ──────────────────────────────────────────────────
ALTER TABLE public.security_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "security_config_select" ON public.security_config FOR SELECT TO authenticated 
  USING (true);
CREATE POLICY "security_config_admin_all" ON public.security_config FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── POLICY_SETTINGS ──────────────────────────────────────────────────
ALTER TABLE public.policy_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "policy_settings_select" ON public.policy_settings FOR SELECT TO authenticated 
  USING (true);
CREATE POLICY "policy_settings_admin_all" ON public.policy_settings FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── POLICY_LOGS ──────────────────────────────────────────────────────
ALTER TABLE public.policy_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "policy_logs_select" ON public.policy_logs FOR SELECT TO authenticated 
  USING (true);
CREATE POLICY "policy_logs_admin_all" ON public.policy_logs FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── SEARCH_HISTORY ───────────────────────────────────────────────────
ALTER TABLE public.search_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "search_history_select" ON public.search_history FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "search_history_insert" ON public.search_history FOR INSERT TO authenticated 
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "search_history_admin_all" ON public.search_history FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── TELEGRAM_PAIRING_TOKENS ──────────────────────────────────────────
ALTER TABLE public.telegram_pairing_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "telegram_pairing_tokens_select" ON public.telegram_pairing_tokens FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "telegram_pairing_tokens_insert" ON public.telegram_pairing_tokens FOR INSERT TO authenticated 
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "telegram_pairing_tokens_admin_all" ON public.telegram_pairing_tokens FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── DEVICES ──────────────────────────────────────────────────────────
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "devices_select" ON public.devices FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "devices_admin_all" ON public.devices FOR ALL TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());

-- ─── MFA_RESET_REQUESTS ───────────────────────────────────────────────
ALTER TABLE public.mfa_reset_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mfa_reset_requests_select" ON public.mfa_reset_requests FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "mfa_reset_requests_insert" ON public.mfa_reset_requests FOR INSERT TO authenticated 
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "mfa_reset_requests_admin_all" ON public.mfa_reset_requests FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── USER_SESSIONS ────────────────────────────────────────────────────
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_sessions_select" ON public.user_sessions FOR SELECT TO authenticated 
  USING ((user_id = auth.uid()) OR public.is_admin());
CREATE POLICY "user_sessions_admin_all" ON public.user_sessions FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── REFERRALS ────────────────────────────────────────────────────────
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "referrals_select" ON public.referrals FOR SELECT TO authenticated 
  USING (((auth.uid() = referrer_user_id) OR (auth.uid() = referred_user_id)) OR public.is_admin());
CREATE POLICY "referrals_admin_all" ON public.referrals FOR ALL TO authenticated 
  USING (public.is_admin());

-- ─── ACCESS_CONTROL ───────────────────────────────────────────────────
ALTER TABLE public.access_control ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access_control_all" ON public.access_control FOR ALL TO authenticated 
  USING (true);
