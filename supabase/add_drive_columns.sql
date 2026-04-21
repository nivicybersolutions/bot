-- 1. Update profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS id_proof_drive_id TEXT;

-- 2. Update pending_registrations table
ALTER TABLE public.pending_registrations 
ADD COLUMN IF NOT EXISTS id_proof_drive_id TEXT;

-- 3. Ensure id_proof_url exists
ALTER TABLE public.pending_registrations 
ADD COLUMN IF NOT EXISTS id_proof_url TEXT;

COMMENT ON COLUMN public.profiles.id_proof_drive_id IS 'Google Drive File ID for verification document';
COMMENT ON COLUMN public.pending_registrations.id_proof_drive_id IS 'Google Drive File ID for verification document';
