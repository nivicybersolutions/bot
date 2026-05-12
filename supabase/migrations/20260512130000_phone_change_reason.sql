ALTER TABLE public.phone_change_requests
  ADD COLUMN IF NOT EXISTS reason text;

COMMENT ON COLUMN public.phone_change_requests.reason IS 'User-provided justification for phone number change (admin review). Retention follows org policy; treat as sensitive.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.conname = 'phone_change_requests_reason_length_check'
      AND n.nspname = 'public'
  ) THEN
    ALTER TABLE public.phone_change_requests
      ADD CONSTRAINT phone_change_requests_reason_length_check
      CHECK (reason IS NULL OR char_length(reason) <= 1000);
  END IF;
END $$;
