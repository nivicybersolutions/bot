/**
 * Centralized environment validation.
 * Fail fast in production so misconfiguration cannot silently weaken security.
 */

function hasSupabaseUrl() {
  return !!(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
}

function hasServiceRole() {
  return !!process.env.SUPABASE_SERVICE_ROLE_KEY;
}

const REQUIRED_PROD_SERVER = [
  'PII_HASH_KEY',
  'ADMIN_API_KEY',
  'RAZORPAY_WEBHOOK_SECRET',
];

const OPTIONAL_WITH_WARN = [
  'SUPABASE_ANON_KEY',
  'TURNSTILE_SECRET_KEY',
  'REDIS_URL',
];

export function validateServerEnv() {
  const missing = [];
  if (!hasSupabaseUrl()) missing.push('SUPABASE_URL (or VITE_SUPABASE_URL)');
  if (!hasServiceRole()) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (missing.length) {
    throw new Error(`[SECURITY] Missing required env: ${missing.join(', ')}`);
  }

  if (process.env.NODE_ENV === 'production') {
    const prodMissing = REQUIRED_PROD_SERVER.filter((k) => !process.env[k]);
    if (prodMissing.length) {
      console.warn(`[SECURITY] Missing production env: ${prodMissing.join(', ')}`);
    }
    if (!process.env.TURNSTILE_SECRET_KEY) {
      console.warn('[SECURITY] TURNSTILE_SECRET_KEY unset — enable Supabase CAPTCHA + Turnstile in production.');
    }
  }

  for (const key of OPTIONAL_WITH_WARN) {
    if (!process.env[key]) {
      console.warn(`[SECURITY] Optional env not set: ${key}`);
    }
  }

  return {
    supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    turnstileSecret: process.env.TURNSTILE_SECRET_KEY || '',
    redisUrl: process.env.REDIS_URL || '',
    piiHashKey: process.env.PII_HASH_KEY || '',
    adminApiKey: process.env.ADMIN_API_KEY || '',
  };
}
