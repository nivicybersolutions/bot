-- Align pending_registrations with application expectations.
-- Safe to run on existing databases: IF NOT EXISTS guards.

ALTER TABLE public.pending_registrations
  ADD COLUMN IF NOT EXISTS department TEXT;

ALTER TABLE public.pending_registrations
  ADD COLUMN IF NOT EXISTS level INTEGER DEFAULT 1;

COMMENT ON COLUMN public.pending_registrations.department IS 'Optional clearance label (e.g. L1/L2/L3); level is authoritative when set.';
