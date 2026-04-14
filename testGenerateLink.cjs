const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(".env.local") });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const email = `testuser_${Date.now()}@test.com`;
  console.log("Generating link for:", email);
  
  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email: email
  });

  if (error) {
    console.error("Link Error:", error);
  } else {
    console.log("Link Data:", data);
  }
}

run();
