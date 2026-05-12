-- Align FK with ON DELETE SET NULL for existing databases (no-op if already applied)
ALTER TABLE public.phone_change_requests
  DROP CONSTRAINT IF EXISTS phone_change_requests_reviewed_by_fkey;

ALTER TABLE public.phone_change_requests
  ADD CONSTRAINT phone_change_requests_reviewed_by_fkey
  FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_phone_change_requests_user_id ON public.phone_change_requests(user_id);

-- Atomic approve: profiles + request row in one transaction
CREATE OR REPLACE FUNCTION public.approve_phone_change(
  p_request_id uuid,
  p_target_user_id uuid,
  p_new_phone text,
  p_reviewer_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n int;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF p_reviewer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'reviewer mismatch';
  END IF;

  UPDATE public.profiles SET phone = p_new_phone WHERE id = p_target_user_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN
    RAISE EXCEPTION 'subject not found';
  END IF;

  UPDATE public.phone_change_requests
  SET
    status = 'approved',
    reviewed_at = now(),
    reviewed_by = p_reviewer_id
  WHERE id = p_request_id AND user_id = p_target_user_id AND status = 'pending';
END;
$$;

REVOKE ALL ON FUNCTION public.approve_phone_change(uuid, uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_phone_change(uuid, uuid, text, uuid) TO authenticated;
