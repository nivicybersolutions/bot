import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkPayments() {
  console.log("--- LATEST PAYMENTS ---");
  const { data: payments, error: payErr } = await supabase
    .from('payments')
    .select('*, profiles(email, full_name, credits)')
    .order('created_at', { ascending: false })
    .limit(5);

  if (payErr) {
    console.error("Error fetching payments:", payErr.message);
  } else {
    console.log(JSON.stringify(payments, null, 2));
  }

  console.log("\n--- RECENT CREDIT TRANSACTIONS ---");
  const { data: txs, error: txErr } = await supabase
    .from('credit_transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5);

  if (txErr) {
    console.error("Error fetching transactions:", txErr.message);
  } else {
    console.log(JSON.stringify(txs, null, 2));
  }
}

checkPayments();
