const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function repairNidhi() {
  const email = 'nidhicyber9@gmail.com';
  console.log(`🔍 Locating identity: ${email}...`);

  // 1. Get UID from profiles
  const { data: profile, error: pErr } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (pErr) return console.error('❌ Profile lookup failed:', pErr.message);
  if (!profile) return console.error('❌ Nidhi profile not found in database.');

  const userId = profile.id;
  console.log(`✅ UID Identified: ${userId}`);

  // 2. Force Level 3 & Active status in Profiles
  const { error: upErr } = await supabase
    .from('profiles')
    .update({ 
      status: 'active', 
      level: 3, 
      role: 'digital_forensic' 
    })
    .eq('id', userId);

  if (upErr) return console.error('❌ Profile update failed:', upErr.message);
  console.log('✅ Profiles table synchronized to L3 Master Admin.');

  // 3. Ensure record exists in Admins table
  const { error: adErr } = await supabase
    .from('admins')
    .upsert({ 
      id: userId, 
      full_name: 'Nidhi cyber',
      email: email,
      phone: '+919182879675', // From screenshot
      department: 'L3'
    }, { onConflict: 'id' });

  if (adErr) return console.error('❌ Admin table sync failed:', adErr.message);
  console.log('✅ Admins table synchronized.');

  console.log('\n🛡️ IDENTITY RESTORED: Nidhi cyber is now a verified L3 Master Admin.');
}

repairNidhi();
