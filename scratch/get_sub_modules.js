import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve('.env') });

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY
);

async function run() {
  const { data, error } = await supabase.from('sub_modules').select('id, name, module_id, cost');
  if (error) console.error(error);
  else console.log(JSON.stringify(data, null, 2));
}

run().catch(console.error);
