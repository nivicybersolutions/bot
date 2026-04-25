import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function testTxInsert() {
  console.log("--- TESTING CREDIT_TRANSACTIONS INSERT ---");
  const { data, error } = await supabase.from('credit_transactions').insert({
    user_id: 'e5839efe-fb82-4b5d-92d9-69327a652a62',
    amount: 900,
    type: 'credit',
    description: 'test-insert'
  });

  if (error) {
    console.error("Error:", error.message);
  } else {
    console.log("Success! Columns inserted.");
    const { data: rows } = await supabase.from('credit_transactions').select('*').limit(1);
    console.log("Available columns:", Object.keys(rows[0]));
  }
}

testTxInsert();
