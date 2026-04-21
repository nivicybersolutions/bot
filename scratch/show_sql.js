import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  console.log("Adding Google Drive columns to DB...");
  
  // We use RPC if available, but since we don't have exec_sql, we'll just check if we can do it via a simple update 
  // actually, we can't run ALTER TABLE via the JS client.
  // The user MUST run the SQL in the dashboard.
  
  console.log("SQL to run in Supabase Dashboard:");
  console.log(`
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS id_proof_drive_id TEXT;
    ALTER TABLE public.pending_registrations ADD COLUMN IF NOT EXISTS id_proof_drive_id TEXT;
    ALTER TABLE public.pending_registrations ADD COLUMN IF NOT EXISTS id_proof_url TEXT;
  `);
}

run();
