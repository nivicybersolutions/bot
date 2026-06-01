-- Add error tracking columns to public.payments table for better failure audit logs.
-- Safe to run on existing databases: IF NOT EXISTS guards.

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS error_code TEXT,
  ADD COLUMN IF NOT EXISTS error_description TEXT;

COMMENT ON COLUMN public.payments.error_code IS 'Optional Razorpay payment failure error code.';
COMMENT ON COLUMN public.payments.error_description IS 'Optional Razorpay payment failure error description.';
