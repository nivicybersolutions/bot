import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const sql = process.argv[2];
  if (!sql) {
    console.error("No SQL provided");
    process.exit(1);
  }

  console.log(`Executing SQL: ${sql}`);
  
  // Since Supabase JS client doesn't have a direct 'sql' method, 
  // we use RPC if available, or just use the data APIs.
  // BUT, usually we have an 'exec_sql' function for these tasks in these environments.
  
  const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql });
  
  if (error) {
    console.error("Error executing SQL via RPC:", error.message);
    
    // Fallback: try querying specific tables if it was a SELECT
    if (sql.toLowerCase().startsWith('select')) {
        console.log("Attempting direct select fallback...");
        // This is very limited, just for basic checks
        const tableName = sql.match(/from\s+(\w+)/i)?.[1];
        if (tableName) {
            const { data: fallbackData, error: fallbackError } = await supabase.from(tableName).select('*').limit(5);
            if (fallbackError) console.error("Fallback failed:", fallbackError.message);
            else console.log("Fallback Data:", JSON.stringify(fallbackData, null, 2));
        }
    }
  } else {
    console.log("SQL Result:", JSON.stringify(data, null, 2));
  }
}

run();
