import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing credentials!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function diagnose() {
  console.log("=== SUPABASE INFO ===");
  console.log("URL:", supabaseUrl);
  
  // 1. Fetch auth users
  console.log("\n=== AUTH USERS ===");
  const { data: { users }, error: authError } = await supabase.auth.admin.listUsers();
  if (authError) {
    console.error("Error listing auth users:", authError);
  } else {
    console.log(`Total Auth Users: ${users.length}`);
    users.forEach(u => {
      console.log(`- ID: ${u.id}, Email: ${u.email}`);
    });
  }

  // 2. Fetch profiles
  console.log("\n=== PROFILES ===");
  const { data: profiles, error: pError } = await supabase.from('profiles').select('*');
  if (pError) {
    console.error("Error listing profiles:", pError);
  } else {
    console.log(`Total Profiles: ${profiles.length}`);
    profiles.forEach(p => {
      console.log(`- ID: ${p.id}, Email: ${p.email}, Role: ${p.role}, IsAdmin: ${p.is_admin}, Status: ${p.status}, PendingMFA: ${p.pending_mfa}`);
    });
  }

  // 3. Fetch admins
  console.log("\n=== ADMINS ===");
  const { data: admins, error: aError } = await supabase.from('admins').select('*');
  if (aError) {
    console.error("Error listing admins:", aError);
  } else {
    console.log(`Total Admins: ${admins.length}`);
    admins.forEach(a => {
      console.log(`- ID: ${a.id}, Email: ${a.email}`);
    });
  }
}

diagnose();
