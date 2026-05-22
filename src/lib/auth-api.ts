/**
 * Server-mediated auth actions (rate limits, CAPTCHA, MFA completion).
 * Identity for protected calls comes from the Supabase session Bearer token only.
 */

import { getValidSession } from '@/lib/supabase';

async function authFetch(path: string, options: RequestInit = {}) {
  const session = await getValidSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || body.message || `Request failed (${res.status})`);
    (err as Error & { code?: string; status?: number }).code = body.code;
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return body;
}

/** Dispatch OTP via API (Turnstile + rate limits enforced server-side). */
export async function sendOtpChallenge(email: string, captchaToken?: string | null) {
  return authFetch('/api/auth/otp/send', {
    method: 'POST',
    body: JSON.stringify({ email, captchaToken: captchaToken || undefined }),
  });
}

/** After client verifyOtp succeeds, clear pending_mfa on the server (not client UPDATE). */
export async function completeMfaVerification() {
  return authFetch('/api/auth/mfa/complete', { method: 'POST', body: '{}' });
}

/** Report failed OTP attempt for server-side lockout counters. */
export async function recordOtpFailure(reason?: 'invalid' | 'expired' | 'rate_limited') {
  return authFetch('/api/auth/otp/failure', {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

/** Initiate MFA setup with the server to retrieve QR secret. */
export async function initiateMfaSetupApi() {
  return authFetch('/api/auth/mfa/setup', { method: 'POST' });
}

/** Verify a TOTP code or recovery code. */
export async function verifyMfaCodeApi(code: string, mode: 'setup' | 'login') {
  return authFetch('/api/auth/mfa/verify', {
    method: 'POST',
    body: JSON.stringify({ code, mode }),
  });
}

/** Generate a secure pairing token for Telegram pairing. */
export async function generateTelegramTokenApi() {
  return authFetch('/api/auth/telegram/generate-token', { method: 'POST' });
}
