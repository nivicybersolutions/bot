const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(".env.local") });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*');

  if (error) {
    console.error("ERROR:");
    console.error(error);
  } else {
    const pendingList = data.filter(p => p.status === 'pending');
    console.log("Total Profiles:", data.length);
    console.log("Pending Profiles:", pendingList.length);
    console.log("All Profiles Data:", JSON.stringify(data, null, 2));
  }
}

run();
