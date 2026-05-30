import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve } from 'path';
import { executeIntelligenceQuery } from '../bot/dist/execution-engine/engine.js';

dotenv.config({ path: resolve('.env') });

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY
);

async function test() {
  console.log("Fetching profile...");
  const { data: profile, error: pErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', 'spmteja09@gmail.com')
    .single();

  if (pErr) throw pErr;

  console.log("Executing intelligence query...");
  // Let's pass the exact module and sub-module labels
  const result = await executeIntelligenceQuery(
    profile,
    "Phone ",
    "phone data breach",
    "919248512382"
  );

  console.log("Execution Result:", JSON.stringify(result, null, 2));
}

test().catch(console.error);
