const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function verifySync() {
  console.log('🛡️ SYSTEM AUDIT: Verifying Admin/Profile Tier Synchronization...\n');

  // 1. Fetch all admins
  const { data: admins, error: adminErr } = await supabase
    .from('admins')
    .select('id, full_name, email, department');

  if (adminErr) {
    console.error('❌ Failed to fetch admins:', adminErr.message);
    return;
  }

  // 2. Fetch all profiles for those admins
  const adminIds = admins.map(a => a.id);
  const { data: profiles, error: profileErr } = await supabase
    .from('profiles')
    .select('id, level, status')
    .in('id', adminIds);

  if (profileErr) {
    console.error('❌ Failed to fetch corresponding profiles:', profileErr.message);
    return;
  }

  console.log(`Checking ${admins.length} Admin records...\n`);

  admins.forEach(admin => {
    const profile = profiles.find(p => p.id === admin.id);
    console.log(`👤 IDENT: ${admin.full_name} (${admin.email})`);
    
    if (!profile) {
      console.log('   ❌ ERROR: No profile found for this admin (ORPHAN)');
    } else {
      const tierMap = { 'L1': 1, 'L2': 2, 'L3': 3 };
      const expectedLevel = tierMap[admin.department] || 3;
      
      const levelSync = profile.level === expectedLevel;
      const statusSync = profile.status === 'active';

      console.log(`   Level: ${profile.level} (Expected: ${expectedLevel}) ${levelSync ? '✅' : '❌ MISMATCH'}`);
      console.log(`   Status: ${profile.status} ${statusSync ? '✅' : '❌ NOT ACTIVE'}`);
    }
    console.log('---');
  });
}

verifySync();
