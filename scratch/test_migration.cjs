const { createClient } = require('@supabase/supabase-js');

// Testing if the old URL works with the new keys
const oldUrl = 'https://wpqpweadqgywwtbdsvfl.supabase.co';
const newAnonKey = 'sb_publishable_HyUzHLHXC2Fk7vAuxRybvA_wnIYP__8';

const supabase = createClient(oldUrl, newAnonKey);

async function test() {
  console.log('Testing connectivity to OLD URL (svfl) with NEW ANON KEY...');
  const { data, error } = await supabase.from('profiles').select('count', { count: 'exact', head: true });
  if (error) {
    console.error('Connection failed:', error.message);
    if (error.message.includes('Invalid API key')) {
        console.log('Confirmed: The new keys DO NOT belong to the old project.');
    }
  } else {
    console.log('Connection successful! The keys are for the old project ID.');
  }
}

test();
