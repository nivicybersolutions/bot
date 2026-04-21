const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(".env.local") });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  console.log("Checking pending_registrations table schema...");
  const { data, error } = await supabase
    .from('pending_registrations')
    .select('*')
    .limit(1);

  if (error) {
    console.error("Error:", error);
    if (error.message.includes('does not exist')) {
        console.log("Table 'pending_registrations' does not exist.");
    }
  } else {
    console.log("Columns in pending_registrations:", Object.keys(data[0] || {}));
    console.log("Sample row:", data[0]);
  }
}

run();
