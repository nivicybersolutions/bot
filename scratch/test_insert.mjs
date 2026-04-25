import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function testInsert() {
  console.log("--- TESTING PAYMENTS INSERT ---");
  const { data, error } = await supabase.from('payments').insert({
    user_id: 'e5839efe-fb82-4b5d-92d9-69327a652a62', // nidhicyber9
    amount: 100,
    credits_added: 900,
    type: 'test-insert',
    status: 'completed',
    razorpay_payment_id: 'pay_test_' + Date.now(),
    razorpay_order_id: 'order_test_' + Date.now()
  });

  if (error) {
    console.error("Insert Error:", error.message);
    console.error("Details:", JSON.stringify(error, null, 2));
  } else {
    console.log("Insert Success:", data);
  }
}

testInsert();
