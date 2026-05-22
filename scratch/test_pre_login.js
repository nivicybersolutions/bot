import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

console.log("SUPABASE_URL:", SUPABASE_URL);
console.log("SERVICE_ROLE_KEY length:", SERVICE_ROLE_KEY ? SERVICE_ROLE_KEY.length : 0);

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function run() {
  const emailInput = 'spmteja09@gmail.com';
  try {
    console.log("Querying db for identity verification...");
    const [{ data: profile, error: pErr }, { data: adminRecord, error: aErr }] = await Promise.all([
      supabaseAdmin.from('profiles').select('id, is_admin, status, full_name').ilike('email', emailInput),
      supabaseAdmin.from('admins').select('id, full_name').ilike('email', emailInput)
    ]);

    if (pErr) console.error("pErr:", pErr);
    if (aErr) console.error("aErr:", aErr);

    console.log("profile data:", profile);
    console.log("adminRecord data:", adminRecord);

    const profileData = profile?.[0];
    const adminData = adminRecord?.[0];

    console.log("profileData:", profileData);
    console.log("adminData:", adminData);
    console.log("is_admin bypass:", !!(adminData || profileData?.is_admin));
  } catch (err) {
    console.error("Caught error in promise:", err);
  }
}

run();
