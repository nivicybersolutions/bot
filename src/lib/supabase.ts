import { createClient } from '@supabase/supabase-js'

// Validate at startup — fail loudly in dev, never silently
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl) throw new Error('VITE_SUPABASE_URL is not defined. Add it to .env and Vercel Environment Variables.')
if (!supabaseKey) throw new Error('VITE_SUPABASE_ANON_KEY is not defined. Add it to .env and Vercel Environment Variables.')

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

// Compatibility export for App.tsx
export const isSupabaseConnected = !!supabaseUrl && !!supabaseKey;

/**
 * Ensures a valid session exists. Used by queryClient to prevent 
 * executing requests with expired tokens.
 */
export async function ensureFreshSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) return null;
  return session;
}
