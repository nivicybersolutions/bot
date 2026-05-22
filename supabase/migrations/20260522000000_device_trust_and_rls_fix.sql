-- Migration: Device Trust and RLS Fix
-- Date: 2026-05-22

-- 1. Drop the unique constraint devices_user_id_key from devices
ALTER TABLE public.devices DROP CONSTRAINT IF EXISTS devices_user_id_key;

-- 2. Redefine is_admin() to prevent recursion by checking the JWT metadata claim first, then falling back to admins check if no JWT is available (e.g. inside triggers/service role calls)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean SECURITY DEFINER AS $$
BEGIN
  -- Check JWT claim
  IF (auth.jwt() -> 'user_metadata' ->> 'is_admin')::boolean = true THEN
    RETURN true;
  END IF;
  
  -- Fallback for direct DB operations (e.g., service role / non-authenticated sessions)
  IF auth.uid() IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1 FROM public.admins WHERE id = auth.uid()
    );
  END IF;
  
  RETURN false;
END;
$$ LANGUAGE plpgsql;

-- 3. Create helper function to sync admin status
CREATE OR REPLACE FUNCTION public.sync_admin_status()
RETURNS trigger SECURITY DEFINER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Update profiles
    UPDATE public.profiles
    SET is_admin = true
    WHERE id = NEW.id;

    -- Update auth.users metadata
    UPDATE auth.users
    SET raw_user_meta_data = 
      coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('is_admin', true)
    WHERE id = NEW.id;
    
  ELSIF TG_OP = 'DELETE' THEN
    -- Update profiles
    UPDATE public.profiles
    SET is_admin = false
    WHERE id = OLD.id;

    -- Update auth.users metadata
    UPDATE auth.users
    SET raw_user_meta_data = 
      coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('is_admin', false)
    WHERE id = OLD.id;
  END IF;
  
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 4. Create trigger on public.admins
DROP TRIGGER IF EXISTS sync_admin_status_trigger ON public.admins;
CREATE TRIGGER sync_admin_status_trigger
AFTER INSERT OR DELETE ON public.admins
FOR EACH ROW EXECUTE FUNCTION public.sync_admin_status();

-- 5. One-time sync of current admins' metadata in auth.users and public.profiles
DO $$
DECLARE
  admin_rec RECORD;
BEGIN
  -- Set is_admin = true for all users in public.admins
  FOR admin_rec IN SELECT id FROM public.admins LOOP
    UPDATE public.profiles
    SET is_admin = true
    WHERE id = admin_rec.id;

    UPDATE auth.users
    SET raw_user_meta_data = 
      coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('is_admin', true)
    WHERE id = admin_rec.id;
  END LOOP;

  -- Set is_admin = false for all users NOT in public.admins but marked as is_admin = true in public.profiles
  FOR admin_rec IN SELECT id FROM public.profiles WHERE is_admin = true AND id NOT IN (SELECT id FROM public.admins) LOOP
    UPDATE public.profiles
    SET is_admin = false
    WHERE id = admin_rec.id;

    UPDATE auth.users
    SET raw_user_meta_data = 
      coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('is_admin', false)
    WHERE id = admin_rec.id;
  END LOOP;
END $$;
