-- Migration: Fix RLS Recursion on admins check
-- Date: 2026-05-21

-- 1. Fix unbinding_requests RLS policy recursion
DROP POLICY IF EXISTS "Admins can view and update all unbinding requests" ON public.unbinding_requests;
CREATE POLICY "Admins can view and update all unbinding requests" 
  ON public.unbinding_requests FOR ALL 
  TO authenticated 
  USING (public.is_admin());

-- 2. Fix audit_logs RLS policy recursion
DROP POLICY IF EXISTS "Admins can view all logs" ON public.audit_logs;
CREATE POLICY "Admins can view all logs" 
  ON public.audit_logs FOR SELECT 
  TO authenticated 
  USING (public.is_admin());

-- 3. Fix phone_change_requests RLS policy recursion
DROP POLICY IF EXISTS "Admins have full access to phone change requests" ON public.phone_change_requests;
CREATE POLICY "Admins have full access to phone change requests" 
  ON public.phone_change_requests FOR ALL 
  TO authenticated 
  USING (public.is_admin());
