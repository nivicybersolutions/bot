import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// V3 SECURITY: CREDENTIAL HANDSHAKE CHECK
if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('CRITICAL: Supabase credentials are missing on this node.');
}

// Ensure createClient is called with valid strings or dummy to prevent a blank crash
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co', 
  supabaseAnonKey || 'placeholder_key'
);



// High-clearance check for environment integrity
export const isSupabaseConnected = !!supabaseUrl && !!supabaseAnonKey;
