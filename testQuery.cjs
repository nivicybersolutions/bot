const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(".env.local") });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data, error } = await supabase
    .from('search_history')
    .select('*, profiles(full_name)')
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    console.error("ERROR:");
    console.error(error);
  } else {
    console.log("SUCCESS:");
    console.log(data);
  }
}

run();
