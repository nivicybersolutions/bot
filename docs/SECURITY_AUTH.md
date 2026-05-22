# Authentication & API Security Architecture

## Threat model

Attackers may use Burp Suite, replay tokens, brute-force OTP, credential stuffing, and scrape APIs. **Never trust the browser** for auth state, user identity, roles, or CAPTCHA success.

## Identity flow

1. **Password** — `signInWithPassword` (Supabase Auth).
2. **MFA lock** — `set_pending_mfa(true)` RPC (clients may only set `true`, never `false`).
3. **OTP** — `POST /api/auth/otp/send` with optional `captchaToken`; Supabase sends email OTP (5 min expiry configured in dashboard).
4. **Verify** — `verifyOtp` on client (Supabase validates code, one-time use).
5. **Complete** — `POST /api/auth/mfa/complete` with `Authorization: Bearer <JWT>`; server clears `pending_mfa` via `complete_mfa_verification_svc` (service role only).

Protected APIs use `supabaseAdmin.auth.getUser(token)` — validates JWT signature, expiry, and issuer. **User id is taken only from the token**, never from `req.body.userId`.

## CAPTCHA (Turnstile + Supabase)

- Frontend widget obtains a short-lived `captchaToken`.
- Token is passed to Supabase Auth (`signInWithOtp`, `signUp`, `resetPasswordForEmail`) or to `/api/auth/otp/send`.
- **Supabase verifies the token with Cloudflare server-side** when Attack Protection is enabled.
- A custom “captcha passed” flag in localStorage or request body is **useless** — forge it in Burp and the request still fails without a valid token.

## Rate limiting & lockouts

| Control | Implementation |
|--------|----------------|
| OTP resend | 60s cooldown per email |
| OTP per IP | 3/min (stricter under abuse score) |
| OTP per email | 5/hour |
| Verify failures | `failed_otp_attempts` on profile; block at 5 |
| Abuse score | Redis/memory + `auth_security_events` table |

## Database

Apply migration: `supabase/migrations/20260518120000_auth_security_hardening.sql`

- `auth_security_events` — audit stream for Grafana/Sentry
- `complete_mfa_verification_svc` — service-role MFA clear
- Restrictive RLS on `profiles` — blocks `pending_mfa` tampering via PostgREST
- Revokes anon on sensitive tables

## Environment

See `.env.example`. Production requires `PII_HASH_KEY`, `ADMIN_API_KEY`, and Turnstile keys when CAPTCHA is enabled.

## Supabase dashboard checklist

1. Authentication → Attack Protection → Enable CAPTCHA (Turnstile secret).
2. Email OTP expiration: **300 seconds**.
3. Site URL = production domain.
4. Review Storage buckets: **not public**.
5. Run security advisors after migrations.

## Folder layout

```
server/security/     — middleware, rate limits, OTP service, validation
src/components/security/TurnstileCaptcha.tsx
src/lib/auth-api.ts    — server-mediated auth calls
supabase/migrations/   — RLS + RPC hardening
```
