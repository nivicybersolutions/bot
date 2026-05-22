import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function checkMetadata() {
  try {
    // 1. Fetch modules
    const { data: modules } = await supabase.from('modules').select('*');
    console.log('\n--- ALL DATABASE MODULES ---');
    for (const m of modules || []) {
      console.log(`ID: ${m.id} | Name: "${m.name}" | Label: "${m.label}"`);
    }

    // 2. Fetch sub_modules
    const { data: subModules } = await supabase.from('sub_modules').select('*');
    console.log('\n--- ALL DATABASE SUB-MODULES ---');
    for (const sm of subModules || []) {
      console.log(`ID: ${sm.id} | ModuleID: ${sm.module_id} | Name: "${sm.name}" | Cost: ${sm.cost}`);
    }
  } catch (err) {
    console.error('Failed:', err.message);
  }
}

checkMetadata();
