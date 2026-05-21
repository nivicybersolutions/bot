-- 1. Alter public.profiles to add Telegram-specific columns
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS telegram_id bigint UNIQUE,
  ADD COLUMN IF NOT EXISTS telegram_username text,
  ADD COLUMN IF NOT EXISTS telegram_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS telegram_linked_at timestamptz;

-- 2. Create public.telegram_pairing_tokens table
CREATE TABLE IF NOT EXISTS public.telegram_pairing_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  session_id text,
  device_id text,
  expires_at timestamptz NOT NULL,
  used boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.telegram_pairing_tokens ENABLE ROW LEVEL SECURITY;

-- 4. Create Security Policies for telegram_pairing_tokens
CREATE POLICY "Telegram pairing tokens: Users can view own tokens"
  ON public.telegram_pairing_tokens FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Telegram pairing tokens: Users can create own tokens"
  ON public.telegram_pairing_tokens FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Telegram pairing tokens: Admins manage all"
  ON public.telegram_pairing_tokens FOR ALL
  TO authenticated
  USING (public.is_admin());
