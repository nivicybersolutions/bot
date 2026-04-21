import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function test() {
  console.log('Testing insert with level into pending_registrations...');
  const { data, error } = await supabase
    .from('pending_registrations')
    .insert({
      email: 'test_level@example.com',
      password: 'password',
      full_name: 'Test Level',
      level: 3
    });
    
  if (error) {
    if (error.message.includes('column "level" of relation "pending_registrations" does not exist')) {
      console.log('❌ level column does NOT exist.');
    } else {
      console.error('Error:', error.message);
    }
  } else {
    console.log('✅ level column exists and insert succeeded.');
    // Cleanup
    await supabase.from('pending_registrations').delete().eq('email', 'test_level@example.com');
  }
}

test();
