import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function testAll() {
  console.log('--- TESTING ALL UPSTREAM NODES ---');
  try {
    const { data: nodes, error } = await supabase
      .from('api_nodes')
      .select('*');

    if (error) {
      console.error('Error fetching api_nodes:', error);
      return;
    }

    for (const node of nodes) {
      console.log('---------------------------------------------');
      console.log(`Node: ${node.name} | Module: ${node.module} | Action: ${node.action}`);
      
      const term = '919848394603'; // mock phone/aadhar/gst number
      const testUrl = (node.url || '')
        .replace('{term}', term)
        .replace('{input}', term)
        .replace('{mobile}', term)
        .replace('{query}', term)
        .replace('{phone}', term);

      console.log(`Probing: ${testUrl}`);
      try {
        const start = Date.now();
        const res = await fetch(testUrl, {
          method: node.method || 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
            ...(node.auth_type === 'bearer' && node.key ? { 'Authorization': `Bearer ${node.key}` } : {})
          },
          signal: AbortSignal.timeout(5000)
        });

        const latency = Date.now() - start;
        console.log(`Result: HTTP ${res.status} ${res.statusText} in ${latency}ms`);
        const text = await res.text();
        console.log(`Raw snippet: ${text.substring(0, 150)}`);
      } catch (fetchErr) {
        console.log(`Fetch Error: ${fetchErr.message}`);
      }
    }
  } catch (err) {
    console.error('Execution failed:', err.message);
  }
}

testAll();
