# Deploying to Vercel

## How API routing works

All `/api/*` requests are rewritten to **`/api/index`**, which runs your hardened Express app from `server/index.js`.

Local dev still uses `npm run dev` (Vite + Express on port 3001). Production on Vercel uses the same server code via `api/index.js`.

> **Do not** rely on `api/handler.ts` for production unless you port routes back into it. It is legacy and missing `/api/auth/mfa/complete`.

---

## 1. Vercel environment variables

In **Project → Settings → Environment Variables**, set for **Production** (and Preview if you test previews):

| Variable | Required | Notes |
|----------|----------|--------|
| `VITE_SUPABASE_URL` | Yes | Exposed to browser build |
| `VITE_SUPABASE_ANON_KEY` | Yes | Exposed to browser build |
| `VITE_TURNSTILE_SITE_KEY` | Yes (prod) | Turnstile site key |
| `SUPABASE_URL` | Yes | Same URL as above (server) |
| `SUPABASE_ANON_KEY` | Yes | For server OTP + CAPTCHA |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Server only** — never prefix with `VITE_` |
| `TURNSTILE_SECRET_KEY` | Yes (prod) | Matches Supabase Attack Protection |
| `PII_HASH_KEY` | Yes (prod) | Random 32+ byte secret |
| `ADMIN_API_KEY` | Yes (prod) | Strong random secret |
| `REDIS_URL` | Strongly recommended | [Upstash Redis](https://vercel.com/integrations/upstash) — shared rate limits across instances |
| `ALLOWED_ORIGINS` | Yes (prod) | `https://your-domain.com` (comma-separated) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | If using payments | |
| `SMTP_USER` / `SMTP_PASS` | Optional | SMTP fallback |
| Google / Drive vars | If using ID proof sync | |

After adding vars, **redeploy** so the build picks up `VITE_*` values.

---

## 2. Supabase (before go-live)

1. Run migration: `supabase/migrations/20260518120000_auth_security_hardening.sql`
2. **Authentication → Attack Protection** → Enable CAPTCHA → Cloudflare Turnstile → paste `TURNSTILE_SECRET_KEY`
3. **Email OTP expiration**: 300 seconds (5 minutes)
4. **URL configuration → Site URL**: your production URL (e.g. `https://cyberchitragupta.in`)
5. **Redirect URLs**: add `https://your-domain.com/**` and preview URLs if needed

---

## 3. Cloudflare (optional but recommended)

Point your domain through Cloudflare in front of Vercel for WAF/DDoS. Express uses `trust proxy` and `cf-connecting-ip` for real client IPs in rate limiting.

---

## 4. Deploy

```bash
git push   # or vercel --prod
```

### Smoke tests after deploy

```text
GET  https://your-domain.com/api/health
     → version 6.0.0-security, captcha: true if TURNSTILE_SECRET_KEY set

POST https://your-domain.com/api/auth/otp/send
     → 400 without captcha in production (expected)
```

Login flow: password → OTP → should call `/api/auth/mfa/complete` (200). If you get **404**, API rewrite is wrong.

---

## 5. Redis on Vercel

Without `REDIS_URL`, rate limits are **per serverless instance** (weaker under load).

1. Vercel Dashboard → Integrations → **Upstash Redis**
2. Link project → copy `REDIS_URL` into env vars
3. Redeploy

---

## 6. Function timeout

`api/index.js` is configured for **30s** `maxDuration` (Pro plan may be required above 10s). Intelligence `/api/execute` may need a higher limit on Pro.

---

## 7. Build command

Default is fine for Vite:

- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Install Command**: `npm install`

Ensure `VITE_*` vars exist **before** build so Turnstile and Supabase are baked into the client.
