/**
 * REPAIR USER SCRIPT
 * Synchronizes an existing Supabase Auth user with the `profiles` and `admins` tables.
 * Use this to fix "ghost" users who can login but don't show up in the dashboard.
 * 
 * Usage: node scripts/repair-user.js <email> <role> <level> <department>
 * Example: node scripts/repair-user.js 06srirani@gmail.com digital_forensic 3 L3
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing environment variables in .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const [email, role, level, department] = process.argv.slice(2);

if (!email) {
  console.error('❌ Usage: node scripts/repair-user.js <email> [role] [level] [department]');
  process.exit(1);
}

async function repair() {
  console.log(`\n--- REPAIRING IDENTITY: ${email} ---`);

  // 1. Find User in Auth
  console.log('[1/3] Searching Auth records...');
  let authUser = null;
  for (let page = 1; page <= 10; page++) {
    const { data } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    authUser = data?.users?.find(u => u.email === email);
    if (authUser || !data?.users?.length) break;
  }

  if (!authUser) {
    console.error('❌ User not found in Supabase Authentication.');
    return;
  }

  console.log(`   ✅ Found Auth ID: ${authUser.id}`);

  // 2. Sync Profile
  console.log('[2/3] Synchronizing Profile matrix...');
  const { error: pError } = await supabase.from('profiles').upsert({
    id: authUser.id,
    email: authUser.email,
    full_name: authUser.user_metadata?.full_name || 'Admin',
    role: role || 'digital_forensic',
    level: parseInt(level) || 3,
    status: 'active',
    credits: 1000000
  }, { onConflict: 'id' });

  if (pError) console.error('   ❌ Profile Error:', pError.message);
  else console.log('   ✅ Profile synced.');

  // 3. Sync Admin Table
  console.log('[3/3] Synchronizing Admin authority...');
  const { error: aError } = await supabase.from('admins').upsert({
    id: authUser.id,
    full_name: authUser.user_metadata?.full_name || 'Admin',
    email: authUser.email,
    department: department || 'L3'
  }, { onConflict: 'id' });

  if (aError) {
    console.error('   ❌ Admin Table Error:', aError.message);
    console.log('   💡 Make sure you have run the SQL script I provided to update the columns!');
  } else {
    console.log('   ✅ Admin authority synced.');
  }

  console.log('\n--- REPAIR PROTOCOL COMPLETE ---');
}

repair();
