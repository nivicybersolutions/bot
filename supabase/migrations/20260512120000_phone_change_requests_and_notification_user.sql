-- Phone change approval queue + per-user admin notifications

ALTER TABLE public.admin_notifications
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_admin_notifications_user_id ON public.admin_notifications(user_id);

CREATE TABLE IF NOT EXISTS public.phone_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_phone text,
  requested_phone text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_phone_change_requests_user_id ON public.phone_change_requests(user_id);

CREATE INDEX IF NOT EXISTS idx_phone_change_pending ON public.phone_change_requests(status)
  WHERE status = 'pending';

ALTER TABLE public.phone_change_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users insert own phone change requests" ON public.phone_change_requests;
CREATE POLICY "Users insert own phone change requests" ON public.phone_change_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own phone change requests" ON public.phone_change_requests;
CREATE POLICY "Users read own phone change requests" ON public.phone_change_requests
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins manage phone change requests" ON public.phone_change_requests;
CREATE POLICY "Admins manage phone change requests" ON public.phone_change_requests
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admins WHERE admins.id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admins WHERE admins.id = auth.uid()));

-- Subjects can read alerts addressed to them
DROP POLICY IF EXISTS "Users read own admin_notifications" ON public.admin_notifications;
CREATE POLICY "Users read own admin_notifications" ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (user_id IS NOT NULL AND auth.uid() = user_id);
