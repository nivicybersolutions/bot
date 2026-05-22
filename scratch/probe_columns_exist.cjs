const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function probe() {
  const cols = ['id', 'user_id', 'mac_address', 'fingerprint_hash', 'device_token', 'browser', 'os', 'ip_address', 'trusted', 'status', 'created_at'];
  for (const col of cols) {
    const { error } = await supabase.from('devices').select(col).limit(1);
    if (error) {
      console.log(`Column '${col}': DOES NOT EXIST (${error.message})`);
    } else {
      console.log(`Column '${col}': EXISTS`);
    }
  }
}

probe();
