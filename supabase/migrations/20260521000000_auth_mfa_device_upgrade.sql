-- 1. Drop fb_captures table
DROP TABLE IF EXISTS public.fb_captures CASCADE;

-- 2. Alter public.profiles
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS mfa_enabled boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS totp_secret text,
  ADD COLUMN IF NOT EXISTS recovery_codes jsonb DEFAULT '[]'::jsonb;

-- 3. Drop and recreate public.devices
DROP TABLE IF EXISTS public.devices CASCADE;

CREATE TABLE public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
  fingerprint_hash text NOT NULL,
  device_token text NOT NULL,
  browser text,
  os text,
  ip_address text,
  trusted boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  last_seen timestamptz DEFAULT now()
);

-- Enable RLS for devices
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

-- Create policies for devices
CREATE POLICY "Devices: Admin Manage All" 
  ON public.devices FOR ALL 
  TO authenticated 
  USING (public.is_admin());

CREATE POLICY "Devices: Manage Own" 
  ON public.devices FOR ALL 
  TO authenticated 
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 4. Create public.mfa_reset_requests table
CREATE TABLE IF NOT EXISTS public.mfa_reset_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending', -- pending, approved, rejected
  requested_at timestamptz DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid
);

ALTER TABLE public.mfa_reset_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view and manage reset requests"
  ON public.mfa_reset_requests FOR ALL
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Users can view and create own reset requests"
  ON public.mfa_reset_requests FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert own reset requests"
  ON public.mfa_reset_requests FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

-- 5. Create public.user_sessions table
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ip_address text,
  browser text,
  os text,
  login_time timestamptz DEFAULT now(),
  last_activity timestamptz DEFAULT now()
);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all user sessions"
  ON public.user_sessions FOR ALL
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Users can view own sessions"
  ON public.user_sessions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 6. Alter public.unbinding_requests to add rebind details
ALTER TABLE public.unbinding_requests
  ADD COLUMN IF NOT EXISTS old_device_id uuid,
  ADD COLUMN IF NOT EXISTS new_device_fingerprint text,
  ADD COLUMN IF NOT EXISTS request_ip text,
  ADD COLUMN IF NOT EXISTS request_browser text,
  ADD COLUMN IF NOT EXISTS risk_score numeric DEFAULT 0.0;
