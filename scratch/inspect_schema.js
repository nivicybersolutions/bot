
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectSchema() {
  console.log("--- Inspecting 'unbinding_requests' ---");
  const { data: cols1 } = await supabase.rpc('get_table_columns', { table_name: 'unbinding_requests' });
  console.log("Columns:", cols1 || "Fallback to select *");
  
  const { data: sample } = await supabase.from('unbinding_requests').select('*, profiles(*)').limit(1);
  if (sample) console.log("Direct Join Worked!");
  else console.log("Direct Join Failed.");
}

// Since I don't have a direct rpc for columns, I'll just try different join syntaxes
async function testJoins() {
  const tests = [
    'id, user_id, profiles(full_name)',
    'id, user_id, profiles:user_id(full_name)',
    'id, user_id, profiles!inner(full_name)',
  ];

  for (const t of tests) {
    console.log(`Testing: ${t}`);
    const { error } = await supabase.from('unbinding_requests').select(t).limit(1);
    if (error) console.log(`  FAILED: ${error.message}`);
    else console.log(`  SUCCESS!`);
  }
}

testJoins();
