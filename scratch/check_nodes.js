import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function checkNodes() {
  console.log('--- ALL API NODES ---');
  try {
    const { data: nodes, error } = await supabase
      .from('api_nodes')
      .select('*');

    if (error) {
      console.error('Error fetching api_nodes:', error);
      return;
    }

    console.log(`Fetched ${nodes.length} nodes from database.`);
    for (const node of nodes) {
      console.log('=============================================');
      console.log(`ID: ${node.id}`);
      console.log(`Name: ${node.name}`);
      console.log(`Module: ${node.module}`);
      console.log(`Action: ${node.action}`);
      console.log(`Status: ${node.status}`);
      console.log(`URL: ${node.url}`);
      console.log(`Auth Type: ${node.auth_type}`);
      console.log(`Key: ${node.key ? node.key.substring(0, 5) + '...' : 'NONE'}`);
      console.log(`Backup URL: ${node.backup_url}`);
    }
  } catch (err) {
    console.error('Execution failed:', err.message);
  }
}

checkNodes();
