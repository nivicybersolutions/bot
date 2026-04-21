import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function run() {
  console.log('Attempting to add "level" column to "pending_registrations"...');
  
  // Try to use a common RPC name for SQL execution
  const { error } = await supabase.rpc('exec_sql', { 
    sql: 'ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS level INTEGER DEFAULT 1;' 
  });
  
  if (error) {
    console.error('RPC exec_sql failed:', error.message);
    console.log('\n[!] MANUAL ACTION REQUIRED:');
    console.log('Please run the following SQL in your Supabase SQL Editor:');
    console.log('ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS level INTEGER DEFAULT 1;');
  } else {
    console.log('✅ Successfully added "level" column.');
  }
}

run();
