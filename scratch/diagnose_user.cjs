const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function diagnose() {
  const targetEmail = 'nivicybersolutions@gmail.com';
  console.log(`🔍 Diagnosing: ${targetEmail}`);

  // 1. Check Auth
  const { data: { users }, error: authError } = await supabase.auth.admin.listUsers();
  const authUser = users.find(u => u.email === targetEmail);
  console.log('Auth User:', authUser ? `FOUND (ID: ${authUser.id})` : 'NOT FOUND');

  // 2. Check Profiles
  const { data: profile, error: pError } = await supabase.from('profiles').select('*').eq('email', targetEmail).maybeSingle();
  console.log('Profile:', profile ? 'FOUND' : 'NOT FOUND', pError ? `(Error: ${pError.message})` : '');

  // 3. Check Admins
  const { data: admin, error: aError } = await supabase.from('admins').select('*').eq('email', targetEmail).maybeSingle();
  console.log('Admin:', admin ? 'FOUND' : 'NOT FOUND', aError ? `(Error: ${aError.message})` : '');

  if (authUser && !profile) {
    console.log('⚠️ ORPHAN DETECTED: Auth exists but profile is missing.');
  }
}

diagnose();
