import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

console.log('SUPABASE_URL:', process.env.SUPABASE_URL);
console.log('SUPABASE_SERVICE_ROLE_KEY has value:', !!process.env.SUPABASE_SERVICE_ROLE_KEY);

const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const emailInput = '06srirani@gmail.com';

try {
  const [{ data: profile, error: pErr }, { data: adminRecord, error: aErr }] = await Promise.all([
    supabaseAdmin.from('profiles').select('id, is_admin, status, full_name').ilike('email', emailInput),
    supabaseAdmin.from('admins').select('id, full_name').ilike('email', emailInput)
  ]);

  console.log('profile:', profile, 'pErr:', pErr);
  console.log('adminRecord:', adminRecord, 'aErr:', aErr);
} catch (err) {
  console.error('Captured exception:', err);
}
