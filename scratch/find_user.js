import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function findUser() {
  const email = '06srirani@gmail.com';
  console.log(`Searching for email: ${email}`);
  
  // listUsers doesn't support filtering by email in the function call usually, 
  // but we can try to list multiple pages.
  let found = false;
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    if (error) {
      console.error('List Error:', error);
      break;
    }
    const user = data.users.find(u => u.email === email);
    if (user) {
      console.log('FOUND USER:', user);
      found = true;
      break;
    }
    if (data.users.length < 100) break;
  }
  
  if (!found) console.log('User not found after 10 pages.');
}

findUser();
