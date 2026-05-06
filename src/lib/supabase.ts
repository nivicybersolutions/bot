import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// V3 SECURITY: CREDENTIAL HANDSHAKE CHECK
if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('CRITICAL: Supabase credentials are missing on this node.');
}

// Ensure createClient is called with valid strings or dummy to prevent a blank crash
if (typeof window !== 'undefined') {
  console.log('[SUPABASE_DEBUG] Node connecting to:', supabaseUrl ? `${supabaseUrl.substring(0, 12)}...` : 'MISSING');
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co', 
  supabaseAnonKey || 'placeholder_key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: typeof window !== 'undefined' ? window.localStorage : undefined
    },
    global: {
      fetch: (url, options) => {
        return Promise.race([
          fetch(url, options),
          new Promise<Response>((_, reject) => 
            setTimeout(() => reject(new Error("MAINFRAME_TIMEOUT: The connection took too long to respond.")), 60000)
          )
        ]);
      }
    }
  }
);



// High-clearance check for environment integrity
export const isSupabaseConnected = !!supabaseUrl && !!supabaseAnonKey;
