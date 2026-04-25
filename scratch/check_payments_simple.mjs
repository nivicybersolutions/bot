import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkPaymentsSimple() {
  console.log("--- PAYMENTS (SIMPLE) ---");
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .limit(5);

  if (error) {
    console.error("Error:", error.message);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

checkPaymentsSimple();
