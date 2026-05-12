ALTER TABLE public.phone_change_requests
  ADD COLUMN IF NOT EXISTS reason text;

COMMENT ON COLUMN public.phone_change_requests.reason IS 'User-provided justification for phone number change (admin review).';
