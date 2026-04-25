import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function findColumns() {
  console.log("--- PROBING PAYMENTS COLUMNS ---");
  // Try to select 1 row to see what we get
  const { data, error } = await supabase.from('payments').select('*').limit(1);
  if (error) {
    console.error("Error:", error.message);
  } else {
    if (data.length > 0) {
      console.log("Available columns:", Object.keys(data[0]));
    } else {
      console.log("Table is empty, can't probe columns this way.");
    }
  }
}

findColumns();
