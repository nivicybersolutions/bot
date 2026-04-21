import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  console.log("Checking pending_registrations for 'DOC TEST'...");
  const { data: pending, error: pError } = await supabase
    .from('pending_registrations')
    .select('*')
    .ilike('full_name', '%DOC TEST%');

  console.log("Pending Records:", pending);
  if (pError) console.error("P-Error:", pError);

  console.log("\nChecking profiles for 'DOC TEST'...");
  const { data: prof, error: prError } = await supabase
    .from('profiles')
    .select('*')
    .ilike('full_name', '%DOC TEST%');

  console.log("Profile Records:", prof);
  if (prError) console.error("Pr-Error:", prError);
}

run();
