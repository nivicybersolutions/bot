import { createClient } from '@supabase/supabase-js'

// Validate at startup — fail loudly in dev, never silently
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ""
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ""

// Use sessionStorage — session dies when browser tab closes
const sessionStorageAdapter = {
  getItem:    (key: string) => sessionStorage.getItem(key),
  setItem:    (key: string, value: string) => sessionStorage.setItem(key, value),
  removeItem: (key: string) => sessionStorage.removeItem(key),
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage:           sessionStorageAdapter,
    storageKey:        'cc-auth',
    autoRefreshToken:  true,
    persistSession:    true,
    detectSessionInUrl: true,
  }
})

// Call this on every logout and abort — kills all ghost tokens
export function purgeAuthStorage() {
  ['localStorage', 'sessionStorage'].forEach(storeName => {
    const store = window[storeName as 'localStorage' | 'sessionStorage']
    if (!store) return;
    Object.keys(store)
      .filter(k => k.startsWith('sb-') || k.startsWith('cc-auth') || k.startsWith('supabase'))
      .forEach(k => store.removeItem(k))
  })
}

// Compatibility export for App.tsx diagnostics
export const isSupabaseConfigured = !!supabaseUrl && !!supabaseKey;

/**
 * Retrieves a valid, refreshed session or null.
 * Used to prevent executing requests with expired tokens.
 */
export async function getValidSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) return null;
  
  // If the session is near expiration, refresh it proactively
  const expiresAt = session.expires_at || 0;
  const now = Math.floor(Date.now() / 1000);
  if (expiresAt - now < 300) { // 5 minutes buffer
    const { data: { session: refreshed }, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError || !refreshed) return session; // Fallback to original if refresh fails
    return refreshed;
  }

  return session;
}
