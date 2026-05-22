/**
 * Client-side env validation (public keys only — never service role here).
 */

const requiredPublic = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] as const;

export function validateClientEnv(): { ok: boolean; missing: string[] } {
  const missing = requiredPublic.filter((k) => !import.meta.env[k]);
  return { ok: missing.length === 0, missing: [...missing] };
}

export function getTurnstileSiteKey(): string | undefined {
  return import.meta.env.VITE_TURNSTILE_SITE_KEY || import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
}
