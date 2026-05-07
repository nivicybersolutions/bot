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
      storageKey: 'cc-auth', // Single known key to prevent session ghosting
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

/** Call this on logout to nuke all Supabase remnants from localStorage */
export function purgeAuthStorage() {
  if (typeof window === 'undefined') return;
  const keys = Object.keys(localStorage).filter(
    k => k.startsWith('sb-') || k.startsWith('cc-auth') || k.startsWith('supabase')
  );
  keys.forEach(k => localStorage.removeItem(k));
}

/** 
 * Ensures a fresh session before every critical fetch.
 * Prevents 401/403 loops on window focus refetch.
 */
export async function ensureFreshSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  // If token expires in < 120s, force refresh now
  const expiresAt = session.expires_at ?? 0;
  const nowSecs   = Math.floor(Date.now() / 1000);
  if (expiresAt - nowSecs < 120) {
    const { data: refreshData, error } = await supabase.auth.refreshSession();
    if (error) return null;
    return refreshData.session;
  }

  return session;
}

// High-clearance check for environment integrity
export const isSupabaseConnected = !!supabaseUrl && !!supabaseAnonKey;

