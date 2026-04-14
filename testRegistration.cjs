const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(".env.local") });

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const email = `testuser_${Date.now()}@test.com`;
  
  console.log("1. Signing up user:", email);
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password: "Password123!",
    options: {
      data: {
        full_name: "Test User",
        phone: "1234567890",
        role: "student",
      }
    }
  });

  if (authError) {
    console.error("Auth Error:", authError);
    return;
  }
  
  console.log("User ID:", authData.user.id);

  console.log("2. Checking profiles table for user...");
  // Wait a moment for trigger
  await new Promise(r => setTimeout(r, 2000));

  const { data: profile, error: profError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authData.user.id);

  if (profError) {
    console.error("Profile Query Error:", profError);
  } else {
    console.log("Profile Data:", profile);
  }
}

run();
