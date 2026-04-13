import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function testInvite() {
  const email = '06srirani@gmail.com';
  console.log(`Testing invite for: ${email}`);
  
  // Method 1: inviteUserByEmail
  const { data: iData, error: iError } = await supabase.auth.admin.inviteUserByEmail(email);
  if (iError) console.log('Invite Error:', iError.message);
  else console.log('Invite Success, User ID:', iData.user.id);

  // Method 2: generateLink (magiclink)
  const { data: lData, error: lError } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email: email
  });
  if (lError) console.log('Link Error:', lError.message);
  else console.log('Link Success, User ID:', lData.user.id);
}

testInvite();
