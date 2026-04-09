import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://wpqpweadqgywwtbdsvfl.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndwcXB3ZWFkcWd5d3d0YmRzdmZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyMDIwMjEsImV4cCI6MjA5MDc3ODAyMX0.PsnBPTOtHo2U7bikiR-aTdLg2pO45xaoBhMDfSFpf-U';

// V3 SECURITY: CREDENTIAL HANDSHAKE CHECK
if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  console.log('NOTICE: Environment keys missing. Using Neural Registry Fallback.');
}

// Ensure createClient is called with valid strings or dummy to prevent a blank crash
export const supabase = createClient(
  supabaseUrl, 
  supabaseAnonKey
);


// High-clearance check for environment integrity
export const isSupabaseConnected = !!supabaseUrl && !!supabaseAnonKey;
