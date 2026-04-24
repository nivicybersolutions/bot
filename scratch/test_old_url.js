const { createClient } = require('@supabase/supabase-js');

const oldUrl = 'https://wpqpweadqgywwtbdsvfl.supabase.co';
const newAnonKey = 'sb_publishable_HyUzHLHXC2Fk7vAuxRybvA_wnIYP__8';

const supabase = createClient(oldUrl, newAnonKey);

async function test() {
  console.log('Testing connectivity to OLD URL with NEW ANON KEY...');
  const { data, error } = await supabase.from('profiles').select('count', { count: 'exact', head: true });
  if (error) {
    console.error('Connection failed:', error.message);
  } else {
    console.log('Connection successful!');
  }
}

test();
