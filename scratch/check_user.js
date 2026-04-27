
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing credentials!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkUser(email) {
  console.log(`Checking for: ${email}`);
  
  const { data: profile } = await supabase.from('profiles').select('*').ilike('email', email).maybeSingle();
  const { data: admin } = await supabase.from('admins').select('*').ilike('email', email).maybeSingle();
  
  console.log("Profile Found:", profile ? "YES" : "NO");
  if (profile) console.log("Profile Details:", { id: profile.id, email: profile.email, is_admin: profile.is_admin });
  
  console.log("Admin Found:", admin ? "YES" : "NO");
  if (admin) console.log("Admin Details:", { id: admin.id, email: admin.email });
}

checkUser('spmteja09@gmail.com');
checkUser('spmteja09@gmail.com'.toUpperCase());
