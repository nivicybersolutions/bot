import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve('.env') });

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY
);

async function check() {
  console.log("--- 1. CHECKING PROFILES ---");
  const { data: profiles, error: pErr } = await supabase
    .from('profiles')
    .select('*')
    .ilike('email', '%spmteja%');
  
  if (pErr) console.error("Profile query error:", pErr);
  else console.log("Matching Profiles:", JSON.stringify(profiles, null, 2));

  console.log("\n--- 2. CHECKING CONNECTED API NODES ---");
  const { data: nodes, error: nErr } = await supabase
    .from('api_nodes')
    .select('*');

  if (nErr) console.error("API Nodes query error:", nErr);
  else console.log("Connected API Nodes:", JSON.stringify(nodes, null, 2));

  console.log("\n--- 3. CHECKING MODULES ---");
  const { data: modules, error: mErr } = await supabase
    .from('modules')
    .select('*');

  if (mErr) console.error("Modules query error:", mErr);
  else console.log("Modules:", JSON.stringify(modules, null, 2));
}

check().catch(console.error);
