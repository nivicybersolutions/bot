import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve('.env') });

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY
);

async function check() {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', 'spmteja09@gmail.com')
    .maybeSingle();

  if (error) {
    console.error("Error fetching profile:", error);
  } else {
    console.log("Profile Data:");
    console.log("ID:", profile?.id);
    console.log("Email:", profile?.email);
    console.log("Telegram ID:", profile?.telegram_id);
    console.log("Telegram Username:", profile?.telegram_username);
    console.log("Telegram Verified:", profile?.telegram_verified);
    console.log("Status:", profile?.status);
    console.log("Credits:", profile?.credits);
  }
}

check().catch(console.error);
