import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function checkTables() {
  try {
    const { data, error } = await supabase.from('modules').select('*').limit(1);
    if (error) {
      console.log("Modules table missing or inaccessible:", error.message);
    } else {
      console.log("Modules table confirmed.");
    }
  } catch (err) {
    console.log("Check failed:", err.message);
  }
}

checkTables();
