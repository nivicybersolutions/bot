/**
 * OTP / MFA server controls.
 *
 * - Supabase Auth sends and verifies OTP (signInWithOtp / verifyOtp).
 * - CAPTCHA: pass captchaToken to Supabase; Supabase verifies with Turnstile server-side.
 *   Frontend-only CAPTCHA checks are bypassable (Burp can skip the widget); never trust them alone.
 * - pending_mfa is cleared only via complete_mfa_verification RPC or service role after JWT proof.
 */

import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { ApiError, AUTH_GENERIC_FAILURE } from './errors.js';
import { emailSchema } from './validate.js';

const OTP_RESEND_COOLDOWN_SEC = 60;
const OTP_MAX_VERIFY_FAILURES = 5;
const OTP_LOCKOUT_SEC = 300;

export function hashEmail(email, piiKey) {
  if (!piiKey) return null;
  return crypto.createHmac('sha256', piiKey).update(email.toLowerCase()).digest('hex');
}

/**
 * @param {object} deps
 * @param {import('@supabase/supabase-js').SupabaseClient} deps.supabaseAdmin
 * @param {string} deps.supabaseUrl
 * @param {string} deps.supabaseAnonKey
 * @param {ReturnType<import('./rateLimit.js').createRateLimiter>} deps.rateLimiter
 * @param {ReturnType<import('./abuse.js').createAbuseTracker>} deps.abuse
 * @param {string} deps.piiHashKey
 */
export function createOtpService(deps) {
  const { supabaseAdmin, supabaseUrl, supabaseAnonKey, rateLimiter, abuse, piiHashKey } = deps;

  function anonClient() {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  async function sendOtp({ email, captchaToken, ip }) {
    const normalized = emailSchema.parse(email);
    const emailHash = hashEmail(normalized, piiHashKey);

    const abuseKey = `email:${emailHash || normalized}`;
    const abuseScore = await abuse.getScore(abuseKey);
    const ipLimit = abuseScore >= 25 ? 2 : 3;
    const emailLimit = abuseScore >= 25 ? 3 : 5;

    if (await rateLimiter.isLimited(`otp:ip:${ip}`, ipLimit, 60)) {
      await abuse.recordSecurityEvent({ eventType: 'otp_rate_ip', ip, emailHash });
      throw new ApiError(429, 'Too many requests. Try again later.', 'RATE_LIMIT_IP');
    }
    if (await rateLimiter.isLimited(`otp:email:${emailHash || normalized}`, emailLimit, 3600)) {
      await abuse.recordSecurityEvent({ eventType: 'otp_rate_email', ip, emailHash });
      throw new ApiError(429, 'Too many OTP requests for this account.', 'RATE_LIMIT_EMAIL');
    }
    if (await rateLimiter.isLimited(`otp:resend:${emailHash || normalized}`, 1, OTP_RESEND_COOLDOWN_SEC)) {
      throw new ApiError(429, `Wait ${OTP_RESEND_COOLDOWN_SEC}s before resending.`, 'RESEND_COOLDOWN');
    }

    if (process.env.NODE_ENV === 'production' && process.env.TURNSTILE_SECRET_KEY && !captchaToken) {
      throw new ApiError(400, 'Security verification required.', 'CAPTCHA_REQUIRED');
    }

    const client = anonClient();
    const options = { shouldCreateUser: false };
    if (captchaToken) options.captchaToken = captchaToken;

    const { error } = await client.auth.signInWithOtp({ email: normalized, options });
    if (error) {
      await abuse.incrementScore(abuseKey, 2);
      await abuse.recordSecurityEvent({
        eventType: 'otp_send_failed',
        ip,
        emailHash,
        metadata: { code: error.code },
      });
      throw new ApiError(400, AUTH_GENERIC_FAILURE, 'OTP_SEND_FAILED', error.message);
    }

    await abuse.recordSecurityEvent({ eventType: 'otp_sent', ip, emailHash });
    return { success: true };
  }

  async function recordVerifyFailure({ userId, ip }) {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('failed_otp_attempts')
      .eq('id', userId)
      .maybeSingle();

    const attempts = (profile?.failed_otp_attempts || 0) + 1;
    const updates = { failed_otp_attempts: attempts };
    if (attempts >= OTP_MAX_VERIFY_FAILURES) {
      updates.status = 'blocked';
    }

    await supabaseAdmin.from('profiles').update(updates).eq('id', userId);
    await abuse.incrementScore(`user:${userId}`, 5);
    await abuse.recordSecurityEvent({
      eventType: 'otp_verify_failed',
      ip,
      userId,
      metadata: { attempts },
    });

    if (attempts >= OTP_MAX_VERIFY_FAILURES) {
      await rateLimiter.isLimited(`otp:lock:${userId}`, 1, OTP_LOCKOUT_SEC);
      throw new ApiError(403, 'Account locked due to failed verification attempts.', 'OTP_LOCKED');
    }
  }

  async function completeMfa({ userId, ip }) {
    if (await rateLimiter.isLimited(`otp:lock:${userId}`, 1, OTP_LOCKOUT_SEC)) {
      throw new ApiError(403, 'Account temporarily locked.', 'OTP_LOCKED');
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('pending_mfa, status, failed_otp_attempts')
      .eq('id', userId)
      .maybeSingle();

    if (!profile || profile.pending_mfa !== true) {
      throw new ApiError(403, 'Verification state invalid.', 'MFA_STATE_INVALID');
    }
    if (profile.status === 'blocked') {
      throw new ApiError(403, 'Account is blocked.', 'ACCOUNT_BLOCKED');
    }

    const { error } = await supabaseAdmin.rpc('complete_mfa_verification_svc', {
      p_user_id: userId,
    });
    if (error) {
      throw new ApiError(500, 'Could not finalize verification.', 'MFA_COMPLETE_FAILED', error.message);
    }

    await supabaseAdmin
      .from('profiles')
      .update({ failed_otp_attempts: 0 })
      .eq('id', userId);

    await abuse.recordSecurityEvent({ eventType: 'mfa_completed', ip, userId });
    return { success: true };
  }

  return { sendOtp, recordVerifyFailure, completeMfa, OTP_MAX_VERIFY_FAILURES };
}
