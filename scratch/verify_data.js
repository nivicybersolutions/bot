const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL || 'https://wpqpweadqgywwtbdswfl.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'YOUR_SUPABASE_SERVICE_ROLE_KEY';

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runDiagnostics() {
  console.log('--- STARTING DIAGNOSIS ---');

  // 1. Check pending_registrations schema & data
  console.log('\n[1] Checking pending_registrations...');
  const { data: pending, error: pError } = await supabase.from('pending_registrations').select('*').limit(5);
  if (pError) console.error('Pending Error:', pError);
  else {
    console.log('Pending count:', pending.length);
    if (pending.length > 0) {
      console.log('Sample Columns:', Object.keys(pending[0]));
      console.log('Sample Data (TEST1?):', pending.find(p => p.full_name === 'TEST1') || pending[0]);
    }
  }

  // 2. Check devices schema & data
  console.log('\n[2] Checking devices...');
  const { data: devices, error: dError } = await supabase.from('devices').select('*').limit(5);
  if (dError) console.error('Devices Error:', dError);
  else {
    console.log('Devices count:', devices.length);
    if (devices.length > 0) {
      console.log('Sample Columns:', Object.keys(devices[0]));
    }
  }

  // 3. Check profiles schema
  console.log('\n[3] Checking profiles...');
  const { data: profiles, error: prError } = await supabase.from('profiles').select('*').limit(1);
  if (prError) console.error('Profiles Error:', prError);
  else {
    if (profiles.length > 0) console.log('Profiles Columns:', Object.keys(profiles[0]));
  }
}

runDiagnostics();
