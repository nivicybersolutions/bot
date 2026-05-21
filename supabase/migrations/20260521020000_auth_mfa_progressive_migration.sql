-- Migration: Progressive MFA Migration and RLS Recursion Fix
-- Date: 2026-05-21

-- 1. Alter public.profiles table
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS mfa_migration_completed boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS legacy_otp_enabled boolean DEFAULT true;

-- 2. Drop the infinite recursion policy
DROP POLICY IF EXISTS "profiles_no_mfa_bypass_on_update" ON public.profiles;
