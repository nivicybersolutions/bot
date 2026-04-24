import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkTables() {
  const tables = ['profiles', 'verified_profiles', 'unbinding_requests', 'pending_registrations'];
  
  console.log("--- TABLE STATUS CHECK ---");
  for (const table of tables) {
    const { count, error } = await supabase
      .from(table)
      .select('*', { count: 'exact', head: true });
    
    if (error) {
      console.log(`[${table}]: MISSING OR ERROR (${error.code}) - ${error.message}`);
    } else {
      console.log(`[${table}]: EXISTS - Count: ${count}`);
    }
  }
  
  // Check unbinding_requests specifically
  const { data: requests, error: reqErr } = await supabase
    .from('unbinding_requests')
    .select('*')
    .limit(5);
  
  if (reqErr) {
    console.log("Error fetching unbinding_requests:", reqErr.message);
  } else {
    console.log("Sample unbinding_requests:", JSON.stringify(requests, null, 2));
  }
}

checkTables();
