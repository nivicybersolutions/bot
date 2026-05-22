const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function probe() {
  const { data, error } = await supabase.rpc('execute_sql', {
    query: "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'devices';"
  });

  if (error) {
    console.log("RPC execute_sql failed. Trying direct query of a mock record or standard query.");
    // Fallback: query a mock insert inside a transaction or just check if we can select
    // Since execute_sql might not be exposed, let's query profiles first to see if we can do anything
    // Or try selecting from devices
    const { data: devices, error: devErr } = await supabase.from('devices').select('*').limit(1);
    if (devErr) {
      console.error("Select devices error:", devErr.message);
    } else {
      console.log("Devices keys:", Object.keys(devices[0] || {}));
    }
  } else {
    console.log("Devices columns from schema:", data);
  }
}

probe();
