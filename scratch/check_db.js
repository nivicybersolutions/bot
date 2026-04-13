import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function check() {
  console.log('--- DB DIAGNOSTICS ---');
  
  // 1. Check Profiles Table
  console.log('\n[1] Checking profiles table...');
  const { data: pData, error: pError } = await supabase.from('profiles').select('*').limit(1);
  if (pError) console.error('Profiles Error:', pError);
  else {
    console.log('Profiles columns:', Object.keys(pData[0] || {}));
    console.log('Sample data:', pData[0]);
  }

  // 2. Check Admins Table
  console.log('\n[2] Checking admins table...');
  const { data: aData, error: aError } = await supabase.from('admins').select('*').limit(1);
  if (aError) console.error('Admins Error:', aError);
  else {
    console.log('Admins columns:', Object.keys(aData[0] || {}));
    console.log('Sample data:', aData[0]);
  }

  // 3. Search for the specific user in Auth
  console.log('\n[3] Searching for 06srirani@gmail.com in Auth...');
  const { data: userData, error: userError } = await supabase.auth.admin.listUsers();
  const targetUser = userData?.users.find(u => u.email === '06srirani@gmail.com');
  
  if (targetUser) {
    console.log('Found user in Auth:', targetUser.id);
    
    // Check if they are in profiles
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', targetUser.id).maybeSingle();
    console.log('In profiles table?', !!prof);
    
    // Check if they are in admins
    const { data: adm } = await supabase.from('admins').select('*').eq('id', targetUser.id).maybeSingle();
    console.log('In admins table?', !!adm);
  } else {
    console.log('User 06srirani@gmail.com NOT found in Auth.');
  }
}

check();
