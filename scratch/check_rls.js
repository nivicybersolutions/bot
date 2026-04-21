import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

async function check() {
  const serviceClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const anonClient = createClient(SUPABASE_URL, ANON_KEY);

  console.log('--- RLS CHECK ---');
  
  // 2. Count (Anon Role - No Auth)
  const { count: aCountP } = await anonClient.from('profiles').select('*', { count: 'exact', head: true });
  console.log(`Profiles (Anon): ${aCountP}`);

  const { count: aCountA } = await anonClient.from('admins').select('*', { count: 'exact', head: true });
  console.log(`Admins (Anon): ${aCountA}`);
  
  // 3. Search for sri rani
  const { data: sriRani } = await serviceClient.from('profiles').select('id').eq('email', 'srirani@nivicybersolutions.net').maybeSingle();
  if (sriRani) {
    console.log(`Sri Rani ID: ${sriRani.id}`);
  }
}

check();
