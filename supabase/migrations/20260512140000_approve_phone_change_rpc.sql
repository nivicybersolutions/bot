-- Align FK with ON DELETE SET NULL for existing databases (no-op if already applied)
ALTER TABLE public.phone_change_requests
  DROP CONSTRAINT IF EXISTS phone_change_requests_reviewed_by_fkey;

ALTER TABLE public.phone_change_requests
  ADD CONSTRAINT phone_change_requests_reviewed_by_fkey
  FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_phone_change_requests_user_id ON public.phone_change_requests(user_id);

-- Replace legacy signatures (removed p_new_phone — approved value comes from request row only)
DROP FUNCTION IF EXISTS public.approve_phone_change(uuid, uuid, text, uuid);
DROP FUNCTION IF EXISTS public.approve_phone_change(uuid, uuid, uuid);

CREATE OR REPLACE FUNCTION public.approve_phone_change(
  p_request_id uuid,
  p_target_user_id uuid,
  p_reviewer_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_phone text;
  v_rows int;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF p_reviewer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'reviewer mismatch';
  END IF;

  SELECT requested_phone INTO v_new_phone
  FROM public.phone_change_requests
  WHERE id = p_request_id
    AND user_id = p_target_user_id
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND OR v_new_phone IS NULL THEN
    RAISE EXCEPTION 'request not found or not pending';
  END IF;

  IF trim(v_new_phone) !~ '^\+?[0-9]{10,15}$' THEN
    RAISE EXCEPTION 'invalid phone format';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.phone = v_new_phone AND p.id <> p_target_user_id
  ) THEN
    RAISE EXCEPTION 'phone already assigned to another profile';
  END IF;

  UPDATE public.profiles SET phone = v_new_phone WHERE id = p_target_user_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'subject not found';
  END IF;

  UPDATE public.phone_change_requests
  SET
    status = 'approved',
    reviewed_at = now(),
    reviewed_by = p_reviewer_id
  WHERE id = p_request_id AND user_id = p_target_user_id AND status = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'request could not be finalized';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_phone_change(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_phone_change(uuid, uuid, uuid) TO authenticated;
