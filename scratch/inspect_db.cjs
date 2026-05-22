const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in env!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function inspect() {
  console.log("Checking profiles table columns...");
  const { data: profilesData, error: profilesErr } = await supabase
    .from('profiles')
    .select('*')
    .limit(1);
  if (profilesErr) {
    console.error("Profiles error:", profilesErr);
  } else {
    console.log("Profiles columns:", Object.keys(profilesData[0] || {}));
  }

  console.log("\nChecking if fb_captures exists...");
  const { data: fbData, error: fbErr } = await supabase
    .from('fb_captures')
    .select('*')
    .limit(1);
  if (fbErr) {
    console.log("fb_captures does not exist or error:", fbErr.message);
  } else {
    console.log("fb_captures columns:", Object.keys(fbData[0] || {}), "Count:", fbData.length);
  }

  console.log("\nChecking devices table/columns...");
  const { data: devicesData, error: devicesErr } = await supabase
    .from('devices')
    .select('*')
    .limit(1);
  if (devicesErr) {
    console.log("devices error:", devicesErr.message);
  } else {
    console.log("devices columns:", Object.keys(devicesData[0] || {}));
  }

  console.log("\nChecking mac_bindings table/columns...");
  const { data: macData, error: macErr } = await supabase
    .from('mac_bindings')
    .select('*')
    .limit(1);
  if (macErr) {
    console.log("mac_bindings error:", macErr.message);
  } else {
    console.log("mac_bindings columns:", Object.keys(macData[0] || {}));
  }

  console.log("\nChecking unbinding_requests table/columns...");
  const { data: unbindData, error: unbindErr } = await supabase
    .from('unbinding_requests')
    .select('*')
    .limit(1);
  if (unbindErr) {
    console.log("unbinding_requests error:", unbindErr.message);
  } else {
    console.log("unbinding_requests columns:", Object.keys(unbindData[0] || {}));
  }
}

inspect();
