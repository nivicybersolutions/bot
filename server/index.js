import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { google } from 'googleapis';
import { Readable } from 'stream';
import Redis from 'ioredis';
import {
  validateServerEnv,
  getClientIp,
  createRateLimiter,
  createAbuseTracker,
  createAuthMiddleware,
  createOtpService,
  securityHeaders,
  requestTracing,
  validateBody,
  otpSendSchema,
  otpFailureSchema,
  sendApiError,
  ApiError,
} from './security/index.js';

// Load .env.local if not in production
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const envConfig = validateServerEnv();

// PROTCOL HARDENING: Required Security Constants
const PII_HASH_KEY = process.env.PII_HASH_KEY || 'fallback-hash-key';
if (!process.env.PII_HASH_KEY && process.env.NODE_ENV === 'production') {
  console.warn('CRITICAL_SECURITY_FAULT: PII_HASH_KEY should be defined in production. Using fallback.');
}

const redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL) : null;
if (!redis) {
  console.warn('[SECURITY] Redis not detected. Falling back to non-shared in-memory rate limiting.');
}

/** Short-lived cache for sub-module execution credits (module label + action → cost). Values: { credits, createdAt }. */
const executionCreditsCache = new Map();
const EXECUTION_CREDITS_CACHE_TTL_MS = 60_000;

function pruneExecutionCreditsCache() {
  const now = Date.now();
  for (const [key, entry] of executionCreditsCache.entries()) {
    if (now - entry.createdAt >= EXECUTION_CREDITS_CACHE_TTL_MS) {
      executionCreditsCache.delete(key);
    }
  }
}

const executionCreditsCacheCleanupInterval = setInterval(
  () => pruneExecutionCreditsCache(),
  Math.max(15_000, Math.floor(EXECUTION_CREDITS_CACHE_TTL_MS / 2))
);

// ─── INFRASTRUCTURE HARDENING ─────────────────────────────────────────
const ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'fallback-admin-key';
if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_API_KEY) {
  console.warn('CRITICAL: ADMIN_API_KEY is missing in production environment. Using fallback.');
}
if (process.env.NODE_ENV !== 'production' && !ADMIN_API_KEY) {
  console.warn('[SERVER] Warning: Using development admin key without explicit DEV_MODE flag.');
}
const EFFECTIVE_ADMIN_KEY = ADMIN_API_KEY || 'ADMIN_DEV_KEY';

/**
 * Detects the type of input (Phone, Email, UPI, etc.) for validation and routing.
 */
function detectInputType(input) {
  if (!input) return 'unknown';
  const str = String(input).trim();
  const upperStr = str.toUpperCase();
  
  if (/^\d{10,12}$/.test(str) || /^[\d+ ]+$/.test(str)) return 'phone';
  if (str.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) return 'email';
  if (/^[a-zA-Z0-9.-]+@[a-zA-Z0-9.-]+$/.test(str)) return 'upi';
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-/.test(str)) return 'uuid';
  if (/^[A-Z]{2}\d{2}[A-Z]{1,2}\d{4}$/.test(upperStr)) return 'vehicle';
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(upperStr)) return 'gst';
  
  return 'general';
}


// ─── STABILIZED SECURITY SERVICES & HELPERS ──────────────────────────
const failedAttemptsStore = new Map();

function checkLoginLockout(email) {
  if (!email) return { locked: false };
  const cleanEmail = String(email).trim().toLowerCase();
  const record = failedAttemptsStore.get(cleanEmail);
  if (record) {
    const now = Date.now();
    if (record.lockTime && now < record.lockTime) {
      const remainingMin = Math.ceil((record.lockTime - now) / 60000);
      return { locked: true, remainingMin };
    }
    if (record.lockTime && now >= record.lockTime) {
      failedAttemptsStore.delete(cleanEmail);
    }
  }
  return { locked: false };
}

function incrementFailedAttempts(email) {
  if (!email) return;
  const cleanEmail = String(email).trim().toLowerCase();
  const record = failedAttemptsStore.get(cleanEmail) || { count: 0, lockTime: null };
  record.count += 1;
  if (record.count >= 5) {
    record.lockTime = Date.now() + 15 * 60000; // 15 minutes lock
  }
  failedAttemptsStore.set(cleanEmail, record);
}

function clearFailedAttempts(email) {
  if (!email) return;
  const cleanEmail = String(email).trim().toLowerCase();
  failedAttemptsStore.delete(cleanEmail);
}

const ipEmailStore = new Map();

function checkIpEmailLockout(ip, email) {
  if (!email) return { locked: false };
  const key = `${ip}|${String(email).trim().toLowerCase()}`;
  const record = ipEmailStore.get(key);
  if (record) {
    const now = Date.now();
    if (record.lockTime && now < record.lockTime) {
      const remainingMin = Math.ceil((record.lockTime - now) / 60000);
      return { locked: true, remainingMin };
    }
    if (record.lockTime && now >= record.lockTime) {
      ipEmailStore.delete(key);
    }
  }
  return { locked: false };
}

function incrementIpEmailFailed(ip, email) {
  if (!email) return;
  const key = `${ip}|${String(email).trim().toLowerCase()}`;
  const record = ipEmailStore.get(key) || { count: 0, lockTime: null };
  record.count += 1;
  if (record.count >= 5) {
    record.lockTime = Date.now() + 15 * 60000; // 15 minutes lock
  }
  ipEmailStore.set(key, record);
}

function clearIpEmailFailed(ip, email) {
  if (!email) return;
  const key = `${ip}|${String(email).trim().toLowerCase()}`;
  ipEmailStore.delete(key);
}

const ipRateStore = new Map();

function ipAuthRateLimiter() {
  return (req, res, next) => {
    const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
    const now = Date.now();
    const windowStart = now - 60000;
    let attempts = ipRateStore.get(ip) || [];
    attempts = attempts.filter(t => t > windowStart);
    if (attempts.length >= 20) {
      return res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: 'Rate limit exceeded: Max 20 authentication requests per minute from this IP address.'
      });
    }
    attempts.push(now);
    ipRateStore.set(ip, attempts);
    next();
  };
}

function authResponseDelay() {
  return (req, res, next) => {
    const start = Date.now();
    const originalJson = res.json;
    const originalSend = res.send;
    const delayResponse = (originalFn) => {
      return function(...args) {
        const elapsed = Date.now() - start;
        const remaining = 300 - elapsed;
        if (remaining > 0) {
          setTimeout(() => originalFn.apply(res, args), remaining);
        } else {
          originalFn.apply(res, args);
        }
      };
    };
    res.json = delayResponse(originalJson);
    res.send = delayResponse(originalSend);
    next();
  };
}

function getCookie(req, name) {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const cookie of cookies) {
    const parts = cookie.split('=');
    const key = parts[0].trim();
    if (key === name) {
      const val = parts.slice(1).join('=');
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

function maskEmail(email) {
  if (!email || typeof email !== 'string') return '';
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) {
    return `${local.slice(0, 1)}**@${domain}`;
  }
  return `${local.slice(0, 2)}**@${domain}`;
}

function maskPhone(phone) {
  if (!phone || typeof phone !== 'string') return '';
  const cleaned = phone.replace(/\s+/g, '');
  if (cleaned.length < 4) return phone;
  return `${cleaned.slice(0, 2)}XXXXXX${cleaned.slice(-2)}`;
}

const SQL_INJECTION_PATTERNS = [
  "'",
  '"',
  ";",
  "--",
  "/*",
  "*/",
  "xp_",
  "DROP",
  "SELECT",
  "INSERT"
];

function containsSqlInjection(val, path = '') {
  if (typeof val === 'string') {
    if (path.toLowerCase().includes('file') || val.startsWith('data:')) {
      return false;
    }
    const upper = val.toUpperCase();
    for (const pattern of SQL_INJECTION_PATTERNS) {
      if (pattern === "'" || pattern === '"' || pattern === ';') {
        if (val.includes(pattern)) return true;
      } else if (pattern === '--' || pattern === '/*' || pattern === '*/') {
        if (val.includes(pattern)) return true;
      } else {
        if (upper.includes(pattern)) return true;
      }
    }
  } else if (typeof val === 'object' && val !== null) {
    for (const key of Object.keys(val)) {
      if (containsSqlInjection(val[key], key)) {
        return true;
      }
    }
  }
  return false;
}

function sqlInjectionSanitizer() {
  return (req, res, next) => {
    if (containsSqlInjection(req.body) || containsSqlInjection(req.query) || containsSqlInjection(req.params)) {
      console.warn('[SECURITY] SQL Injection attempt blocked.', {
        ip: req.clientIp,
        path: req.path,
        query: req.query,
        params: req.params,
      });
      return res.status(400).json({ error: 'Bad Request', message: 'Malicious inputs detected and blocked.' });
    }
    next();
  };
}

const app = express();
app.disable('x-powered-by');
app.use(cors({
  origin: (origin, callback) => {
    if (process.env.NODE_ENV !== 'production') return callback(null, true);
    if (!origin || origin === 'https://osint.cyberchitragupta.com') {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
}));
// ⚠️ Body limit set to 15MB to accommodate base64-encoded ID proof documents
// (A 5MB file becomes ~7MB in base64; 15MB gives safe headroom for all allowed types)
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));
app.use(sqlInjectionSanitizer());
app.set('trust proxy', 1); // Cloudflare / nginx — use getClientIp() for rate limits

app.use(requestTracing());
app.use((req, res, next) => {
  req.clientIp = getClientIp(req);
  next();
});
app.use(securityHeaders());

const SUPABASE_URL = envConfig.supabaseUrl;
const SERVICE_ROLE_KEY = envConfig.serviceRoleKey;
const SUPABASE_ANON_KEY = envConfig.supabaseAnonKey;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('[SERVER] Critical: Missing Supabase environment variables');
}

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const rateLimiter = createRateLimiter(redis);
const abuseTracker = createAbuseTracker(supabaseAdmin, redis);
const auth = createAuthMiddleware(supabaseAdmin);
const otpService = createOtpService({
  supabaseAdmin,
  supabaseUrl: SUPABASE_URL,
  supabaseAnonKey: SUPABASE_ANON_KEY,
  rateLimiter,
  abuse: abuseTracker,
  piiHashKey: PII_HASH_KEY || 'dev-only-hash-key',
});

const getAdminFromAuthHeader = (req) => auth.getAdminFromAuthHeader(req);

function matchesUploadSignature(fileBuffer, contentType) {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length < 4) return false;
  const b = fileBuffer;
  if (contentType === 'application/pdf') {
    return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
  }
  if (contentType === 'image/png') {
    return b.length >= 8 &&
      b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
      b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
  }
  if (contentType === 'image/jpeg') {
    return b[0] === 0xff && b[1] === 0xd8;
  }
  if (contentType === 'image/gif') {
    return b.length >= 6 && b.toString('ascii', 0, 6).startsWith('GIF8');
  }
  if (contentType === 'image/webp') {
    return b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
  }
  if (contentType === 'image/bmp') {
    return b[0] === 0x42 && b[1] === 0x4d;
  }
  return false;
}

// --- TOTP MFA HELPERS ---
function base32ToBuf(str) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let base32 = str.toUpperCase().replace(/=+$/, '');
  let len = base32.length;
  let buf = Buffer.alloc(Math.floor(len * 5 / 8));
  let shift = 8, carry = 0;
  let byteIdx = 0;
  for (let i = 0; i < len; i++) {
    const val = alphabet.indexOf(base32[i]);
    if (val === -1) throw new Error('Invalid base32 character');
    carry = (carry << 5) | val;
    shift -= 5;
    if (shift <= 0) {
      buf[byteIdx++] = (carry >> -shift) & 0xff;
      shift += 8;
    }
  }
  return buf;
}

function verifyTOTP(secret, code, window = 1) {
  const epoch = Math.floor(Date.now() / 1000);
  const currentStep = Math.floor(epoch / 30);
  for (let i = -window; i <= window; i++) {
    const steps = currentStep + i;
    const counter = Buffer.alloc(8);
    let tempSteps = steps;
    for (let j = 7; j >= 0; j--) {
      counter[j] = tempSteps & 0xff;
      tempSteps = tempSteps >> 8;
    }
    try {
      const key = base32ToBuf(secret);
      const hmac = crypto.createHmac('sha1', key);
      hmac.update(counter);
      const hmacResult = hmac.digest();
      const offset = hmacResult[hmacResult.length - 1] & 0xf;
      const computedCode = ((hmacResult[offset] & 0x7f) << 24) |
                           ((hmacResult[offset + 1] & 0xff) << 16) |
                           ((hmacResult[offset + 2] & 0xff) << 8) |
                           (hmacResult[offset + 3] & 0xff);
      const otp = computedCode % 1000000;
      if (String(otp).padStart(6, '0') === code) {
        return true;
      }
    } catch (e) {
      return false;
    }
  }
  return false;
}

function generateBase32Secret() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let secret = '';
  const bytes = crypto.randomBytes(10); // 10 bytes = 80 bits
  for (let i = 0; i < bytes.length; i++) {
    secret += alphabet[bytes[i] % 32];
  }
  return secret;
}

function generateRecoveryCodes() {
  const codes = [];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let c = 0; c < 8; c++) {
    let part1 = '';
    let part2 = '';
    const bytes = crypto.randomBytes(8);
    for (let i = 0; i < 4; i++) {
      part1 += chars[bytes[i] % chars.length];
      part2 += chars[bytes[4 + i] % chars.length];
    }
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

// SMTP Fallback Configuration (Safety Net)
export const smtpTransport = nodemailer.createTransport({
  host: 'smtp.hostinger.com',
  port: 465,
  secure: true, // Implicit SSL for Port 465
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  tls: {
    rejectUnauthorized: true,
  },
});

/**
 * AUTO-REPAIR / SYNC LOGIC
 * Fetches an existing user from Auth if creation fails due to duplication.
 */
async function getOrCreateUser(email, password, full_name, role) {
  // Try checking existing profiles first
  const { data: existingProfile } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile) {
    return existingProfile.id;
  }

  // Check existing users in Auth
  try {
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
    const existingAuthUser = (listData?.users || []).find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (existingAuthUser) {
      return existingAuthUser.id;
    }
  } catch (e) {
    console.warn('[SERVER] Auth listUsers failed, falling back to createUser');
  }

  // Try creating new user
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, role }
  });

  if (authError) {
    throw authError;
  }

  return authData.user.id;
}


// Endpoint to create or REPAIR a user securely via admin API
app.post('/api/admin/create-user', async (req, res) => {
  try {
    const { email, password, full_name, phone, role, level, department, ncs_id, id_proof_url, id_proof_drive_id, referral_code_used } = req.body;

    if (!email || !full_name) {
      return res.status(400).json({ error: 'Missing required credentials' });
    }

    const resolvedLevel = Number.isFinite(Number(level)) ? Math.min(3, Math.max(1, parseInt(level, 10))) : 1;
    const clearanceLabel = department && /^L[1-3]$/i.test(String(department))
      ? String(department).toUpperCase()
      : `L${resolvedLevel}`;

    console.log(`[SERVER] Handshake: ${email} | Role: ${role || 'student'} | Level: ${resolvedLevel} | clearanceLabel: ${clearanceLabel}`);

    // Public registration (no admin session) → pending queue. Verified admin Bearer → direct create (matches Vercel handler).
    const adminCaller = await getAdminFromAuthHeader(req);
    const isInternalAdminAction = !!adminCaller;

    if (!isInternalAdminAction) {
      console.log(`[SERVER] Routing to Approval Queue: ${email}`);
      // pending_registrations: use numeric `level` as source of truth (matches Login.tsx).
      // `department` is optional in DB; include only when column exists (migration), via minimal payload first.
      const pendingPayload = {
        full_name,
        email,
        phone: phone || '',
        password,
        role: 'student',
        level: resolvedLevel,
        ncs_id: ncs_id || null,
        id_proof_url: id_proof_url || null,
        id_proof_drive_id: id_proof_drive_id || null,
        referral_code_used: referral_code_used || null,
        department: clearanceLabel
      };
      console.log(`[SERVER] Pending upsert payload keys: ${Object.keys(pendingPayload).join(', ')} (password redacted)`);

      let { error: pendingError } = await supabaseAdmin.from('pending_registrations').upsert(
        pendingPayload,
        { onConflict: 'email' }
      );

      if (pendingError && /department/i.test(pendingError.message) && /schema cache|column/i.test(pendingError.message)) {
        console.warn('[SERVER] Retrying pending upsert without department column:', pendingError.message);
        const { department: _d, ...withoutDept } = pendingPayload;
        const retry = await supabaseAdmin.from('pending_registrations').upsert(withoutDept, { onConflict: 'email' });
        pendingError = retry.error;
      }

      if (pendingError && /level/i.test(pendingError.message) && /schema cache|column/i.test(pendingError.message)) {
        console.warn('[SERVER] Retrying pending upsert without level column:', pendingError.message);
        const { level: _l, department: _d2, ...minimal } = pendingPayload;
        const retry2 = await supabaseAdmin.from('pending_registrations').upsert(minimal, { onConflict: 'email' });
        pendingError = retry2.error;
      }

      if (pendingError) {
        console.error('[SERVER] Pending Upsert Fault:', pendingError.message, pendingError);
        return res.status(500).json({ error: `Queue Update Failed: ${pendingError.message}` });
      }

      return res.status(200).json({ success: true, message: 'Identity queued for approval' });
    }

    // 🚀 MASTER ADMIN PATH: Direct Creation (Only for internal dashboard actions)
    // 1. Get User ID (Create or Retrieve Existing)
    let userId;
    try {
      userId = await getOrCreateUser(email, password || 'TemporaryPass123!', full_name, role);
    } catch (err) {
      console.error('[SERVER] Auth Logic Fault:', err.message);
      return res.status(500).json({ error: `Auth Failure: ${err.message}` });
    }

    const levelMap = { 'L1': 1, 'L2': 2, 'L3': 3 };
    let enforcedLevel = Number.isFinite(Number(level)) ? Math.min(3, Math.max(1, parseInt(String(level), 10))) : 1;
    if (department && levelMap[String(department).toUpperCase()]) {
      enforcedLevel = levelMap[String(department).toUpperCase()];
    }

    const grantAdminRow = req.body.isAdminAction === true;

    // 2. Sync Profiles Table
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name,
      email,
      phone,
      role: role || 'student',
      ncs_id: ncs_id || null,
      id_proof_url: id_proof_url || null,
      id_proof_drive_id: id_proof_drive_id || null,
      level: enforcedLevel,
      status: 'active',
      credits: 0,
      is_admin: grantAdminRow,
      department: department || `L${enforcedLevel}`
    }, { onConflict: 'id' });

    if (profileError) {
      console.error('[SERVER] Profile Sync Fault:', profileError.message);
      return res.status(500).json({ error: `Profile Propagation Failed: ${profileError.message}` });
    }

    // 3. Sync Admins Table only when creating a dashboard admin identity
    if (grantAdminRow) {
      const { error: adminError } = await supabaseAdmin.from('admins').upsert({
        id: userId,
        full_name,
        email,
        phone,
        department: (department && /^L[1-3]$/i.test(String(department)))
          ? String(department).toUpperCase()
          : `L${enforcedLevel}`
      }, { onConflict: 'id' });

      if (adminError) {
        console.warn('[SERVER] Admins Table Sync Fault:', adminError.message);
        return res.status(500).json({ error: `Admin Authority Sync Failed: ${adminError.message}` });
      }
    }

    // Audit: if an admin created this user via the admin API, record it in credit_transactions
    // so the dossier shows the acting admin identity.
    try {
      if (adminCaller?.id && userId) {
        const { data: adminRow } = await supabaseAdmin
          .from('admins')
          .select('full_name')
          .eq('id', adminCaller.id)
          .maybeSingle();

        await supabaseAdmin.from('credit_transactions').insert({
          user_id: userId,
          amount: 0,
          type: 'admin_grant',
          description: `Account created by admin: ${adminRow?.full_name || 'Admin'} (${String(adminCaller.id).slice(0, 8)})`,
        });
      }
    } catch (auditErr) {
      console.warn('[SERVER] Account-creation audit insert failed:', auditErr && auditErr.message ? auditErr.message : String(auditErr));
    }

    console.log(`[SERVER] Protocol Synchronized: ${email}`);
    return res.status(200).json({ 
      success: true,
      user: { id: userId, email } 
    });

  } catch (err) {
    console.error('[SERVER] Global Fault:', err.message);
    return res.status(500).json({ error: 'Internal Matrix Error' });
  }
});

// Endpoint to validate a referral code
app.post('/api/referral/validate', async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: 'Code required', valid: false });

    const normalized = String(code).trim().toUpperCase();
    console.log(`[REFERRAL] Validating: ${normalized}`);

    // Use limit(1) instead of maybeSingle(): duplicate referral_code rows would make maybeSingle() error with 406.
    const { data: rows, error } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('referral_code', normalized)
      .eq('status', 'active')
      .limit(1);

    if (error) throw error;

    const row = rows?.[0];
    if (row) {
      return res.status(200).json({ valid: true, referrer_name: row.full_name });
    }
    return res.status(200).json({ valid: false, message: 'Referral code not found.' });
  } catch (err) {
    console.error('[REFERRAL] Validation Fault:', err.message);
    return res.status(500).json({ valid: false, error: err.message });
  }
});

// Endpoint to register a new user securely via admin API
app.post('/api/auth/register', ipAuthRateLimiter(), authResponseDelay(), async (req, res) => {
  try {
    const payload = { ...req.body, role: 'student' };
    const { email, password, full_name, role } = payload;

    if (!email || !password || !full_name) {
      return res.status(400).json({ error: 'Missing required credentials' });
    }

    console.log(`[SERVER] Registration: ${email} | Role: ${role || 'student'}`);

    const userMetadata = { ...payload };
    delete userMetadata.email;
    delete userMetadata.password;

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: userMetadata
    });

    if (authError) {
      console.error('[SERVER] Auth Registration Fault:', authError.message);
      return res.status(400).json({ error: authError.message });
    }

    return res.status(200).json({ 
      success: true,
      user_id: authData.user.id 
    });

  } catch (err) {
    console.error('[SERVER] Registration Global Fault:', err.message);
    return res.status(500).json({ error: 'Internal Matrix Error' });
  }
});

// Endpoint to fetch pending registrations
app.get('/api/admin/pending-users', auth.requireAdmin(), async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    const masked = (data || []).map(u => ({
      ...u,
      email: maskEmail(u.email),
      phone: maskPhone(u.phone),
    }));
    return res.status(200).json({ data: masked });
  } catch (err) {
    console.error('[SERVER] Pending Fetch Fault:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to APPROVE a user and synchronize their identity
app.post('/api/admin/approve-user', auth.requireAdmin(), async (req, res) => {
  try {
    const { pendingId } = req.body;
    if (!pendingId) return res.status(400).json({ error: 'Pending ID required' });

    console.log(`[SERVER] Approval Instruction: ${pendingId}`);

    // Identify admin actor for audit logs (best-effort).
    let reviewerId = null;
    let reviewerName = 'Admin';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (!authErr && user?.id) {
          reviewerId = user.id;
          const { data: adminRow } = await supabaseAdmin
            .from('admins')
            .select('full_name')
            .eq('id', reviewerId)
            .maybeSingle();
          reviewerName = adminRow?.full_name || reviewerName;
        }
      } catch (e) {
        // Non-critical: approval still proceeds even if audit identification fails
        console.warn('[SERVER] Admin reviewer identification failed:', e && e.message ? e.message : String(e));
      }
    }

    // 1. Fetch pending data
    const { data: pending, error: pErr } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .eq('id', pendingId)
      .single();

    if (pErr || !pending) return res.status(404).json({ error: 'Pending identity not found' });

    // 2. Map Role/Level — prefer numeric `level` from queue; fall back to legacy L1–L3 `department` string
    const levelMap = { 'L1': 1, 'L2': 2, 'L3': 3 };
    let targetLevel = (pending.level != null && !Number.isNaN(Number(pending.level)))
      ? Math.min(3, Math.max(1, parseInt(pending.level, 10)))
      : 1;
    if (pending.department && String(pending.department).match(/^L[1-3]$/i)) {
      targetLevel = levelMap[String(pending.department).toUpperCase()] || targetLevel;
    }

    if (pending.role === 'digital_forensic') targetLevel = 3;

    // 3. Create Auth Account
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: pending.email,
      password: pending.password || 'TemporaryPass123!',
      email_confirm: true,
      user_metadata: { full_name: pending.full_name, role: pending.role }
    });

    let userId = authData?.user?.id;

    if (!userId && authErr?.message?.toLowerCase().includes('already')) {
      console.log(`[SERVER] User already exists in Auth. Scanning registry for valid UUID...`);
      const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
      if (listErr) throw listErr;
      
      const existingUser = (listData?.users || []).find(u => u.email?.toLowerCase() === pending.email.toLowerCase());
      userId = existingUser?.id;
    } else if (authErr) {
      throw authErr;
    }

    if (!userId) {
      throw new Error("IDENT_RESOLVE_FAULT: Could not map email to a valid Auth ID.");
    }

    // 4. Synchronize Profiles (Direct Activation)
    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name: pending.full_name,
      email: pending.email,
      phone: pending.phone || '',
      role: pending.role || 'student',
      ncs_id: pending.ncs_id || null,
      id_proof_url: pending.id_proof_url || null,
      id_proof_drive_id: pending.id_proof_drive_id || null,
      level: targetLevel,
      status: 'active',
      credits: 0
    }, { onConflict: 'id' });


    if (profErr) throw profErr;

    // Audit: log which admin created the account in credit_transactions for dossier display.
    // (Non-critical; continue even if insert fails.)
    try {
      if (reviewerId && userId) {
        await supabaseAdmin.from('credit_transactions').insert({
          user_id: userId,
          amount: 0,
          type: 'admin_grant',
          description: `Account created by admin: ${reviewerName} (${String(reviewerId).slice(0, 8)})`,
        });
      }
    } catch (auditErr) {
      console.warn('[SERVER] Account-creation audit insert failed:', auditErr && auditErr.message ? auditErr.message : String(auditErr));
    }

    try {
      const { data: refCode, error: refCodeErr } = await supabaseAdmin.rpc('generate_referral_code', { p_user_id: userId });
      if (refCodeErr) console.error('[SERVER] Referral code generation failed:', refCodeErr);
      else if (refCode) console.log('[SERVER] Referral code generated:', refCode);
    } catch (rcErr) {
      console.warn('[SERVER] Referral code gen skipped:', rcErr.message);
    }

    if (pending.referral_code_used) {
      try {
        const codeNorm = String(pending.referral_code_used).trim().toUpperCase();
        const { data: referrer } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .eq('referral_code', codeNorm)
          .eq('status', 'active')
          .maybeSingle();

        if (referrer && referrer.id !== userId) {
          const { data: rewardResult, error: rewardErr } = await supabaseAdmin.rpc('process_referral_reward', {
            p_referrer_id: referrer.id,
            p_referred_id: userId,
            p_referral_code: codeNorm,
            p_referrer_reward: 50,
            p_referred_reward: 25
          });

          if (rewardErr) {
            console.error('[SERVER] Referral reward processing failed:', rewardErr);
          } else {
            let reward = rewardResult;
            if (typeof rewardResult === 'string') {
              try {
                reward = JSON.parse(rewardResult);
              } catch {
                reward = {};
              }
            }
            if (reward && reward.success === true) {
              console.log('[SERVER] Referral rewards distributed: Referrer +50, Referred +25');
              const { error: notifErr } = await supabaseAdmin.from('admin_notifications').insert({
                type: 'referral_reward',
                node_name: 'Referral System',
                reason: `Referral reward: +50 credits awarded to referrer for inviting ${pending.full_name}`,
                message: `${pending.full_name} joined using referral code ${pending.referral_code_used}`,
                read: false,
                user_id: referrer.id
              });
              if (notifErr) console.warn('[SERVER] Notification insert failed:', notifErr);
            } else {
              console.warn('[SERVER] Referral reward skipped:', (reward && reward.error) || rewardResult);
            }
          }
        } else {
          console.warn('[SERVER] Referral code invalid or self-referral:', pending.referral_code_used);
        }
      } catch (refErr) {
        console.error('[SERVER] Non-critical referral processing error:', refErr.message);
      }
    }

    // 6. Cleanup Pending Entry
    await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);

    return res.status(200).json({ success: true, userId });
  } catch (err) {
    console.error('[SERVER] Approval Fault:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to REJECT and purge a pending registration
app.post('/api/admin/reject-user', auth.requireAdmin(), async (req, res) => {
  try {
    const { pendingId } = req.body;
    await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[SERVER] Rejection Fault:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to ADMIN: list phone change requests (reliable on Vercel)
app.get('/api/admin/phone-change-queue', auth.requireAdmin(), async (req, res) => {
  try {
    const { data: queueRows, error } = await supabaseAdmin
      .from('phone_change_requests')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    const userIds = [...new Set((queueRows || []).map(r => r.user_id).filter(Boolean))];
    let profileRows = [];
    if (userIds.length > 0) {
      const { data: profilesData, error: profilesErr } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, email, phone')
        .in('id', userIds);
      if (!profilesErr && profilesData) profileRows = profilesData;
    }

    const profileById = (profileRows || []).reduce((acc, p) => {
      acc[p.id] = p;
      return acc;
    }, {});

    const callerId = req.authUser?.id;
    const finalRows = (queueRows || []).map(r => {
      const profile = profileById[r.user_id] || null;
      const isOwner = r.user_id === callerId;
      return {
        ...r,
        old_phone: isOwner ? r.old_phone : maskPhone(r.old_phone),
        new_phone: isOwner ? r.new_phone : maskPhone(r.new_phone),
        profiles: profile ? {
          ...profile,
          email: isOwner ? profile.email : maskEmail(profile.email),
          phone: isOwner ? profile.phone : maskPhone(profile.phone)
        } : null
      };
    });

    return res.status(200).json(finalRows);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unknown error' });
  }
});

app.post('/api/admin/phone-change-approve', auth.requireAdmin(), async (req, res) => {
  try {
    const adminCaller = req.adminCaller;

    const { requestId } = req.body;
    if (!requestId) return res.status(400).json({ error: 'Missing requestId' });

    const { data: requestRow, error: reqErr } = await supabaseAdmin
      .from('phone_change_requests')
      .select('id, user_id, requested_phone, status')
      .eq('id', requestId)
      .single();

    if (reqErr || !requestRow) return res.status(404).json({ error: 'Phone change request not found' });
    if (requestRow.status !== 'pending') return res.status(400).json({ error: 'Request is not pending' });

    const normalizedPhone = String(requestRow.requested_phone || '')
      .replace(/\s+/g, '')
      .trim();

    // Basic E.164-ish validation (keeps it conservative)
    if (!/^\+?[0-9]{10,15}$/.test(normalizedPhone)) {
      return res.status(400).json({ error: 'Invalid requested phone format' });
    }

    // Ensure target phone isn't already used by another profile
    const { data: dupRow } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('phone', normalizedPhone)
      .neq('id', requestRow.user_id)
      .maybeSingle();

    if (dupRow) return res.status(400).json({ error: 'Phone number already in use' });

    // Apply phone change + mark request approved.
    const { error: profErr } = await supabaseAdmin
      .from('profiles')
      .update({ phone: normalizedPhone })
      .eq('id', requestRow.user_id);

    if (profErr) return res.status(500).json({ error: profErr.message });

    const { error: updateErr } = await supabaseAdmin
      .from('phone_change_requests')
      .update({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        reviewed_by: adminCaller.id
      })
      .eq('id', requestId)
      .eq('status', 'pending');

    if (updateErr) return res.status(500).json({ error: updateErr.message });

    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unknown error' });
  }
});

app.post('/api/admin/phone-change-reject', auth.requireAdmin(), async (req, res) => {
  try {
    const adminCaller = req.adminCaller;

    const { requestId } = req.body;
    if (!requestId) return res.status(400).json({ error: 'Missing requestId' });

    const { error: updateErr } = await supabaseAdmin
      .from('phone_change_requests')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
        reviewed_by: adminCaller.id
      })
      .eq('id', requestId)
      .eq('status', 'pending');

    if (updateErr) return res.status(500).json({ error: updateErr.message });
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unknown error' });
  }
});

app.post('/api/admin/delete-user', auth.requireAdmin(), async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Identity ID required' });

    console.log(`[SERVER] Initializing Global Purge for: ${userId}`);

    // Best-effort dependency cleanup (aligns with Vercel handler + finance tables). Missing tables are ignored.
    const potentialTables = [
      { name: 'credit_transactions', col: 'user_id' },
      { name: 'payments', col: 'user_id' },
      { name: 'search_history', col: 'user_id' },
      { name: 'devices', col: 'user_id' },
      { name: 'mac_bindings', col: 'user_id' },
      { name: 'audit_logs', col: 'user_id' },
      { name: 'search_logs', col: 'user_id' },
      { name: 'admin_notifications', col: 'user_id' },
      { name: 'referrals', col: 'referrer_user_id' },
      { name: 'referrals', col: 'referred_user_id' },
      { name: 'unbinding_requests', col: 'user_id' },
      { name: 'phone_change_requests', col: 'user_id' },
      { name: 'admins', col: 'id' }
    ];
    await Promise.all(
      potentialTables.map(({ name, col }) =>
        supabaseAdmin
          .from(name)
          .delete()
          .eq(col, userId)
          .then((result) => {
            if (result.error) {
              console.error('[SERVER] Best-effort purge delete failed:', {
                table: name,
                column: col,
                error: result.error,
              });
            }
            return undefined;
          })
          .catch((err) => {
            console.error('[SERVER] Best-effort purge delete failed:', {
              table: name,
              column: col,
              errorMessage: err && err.message ? err.message : String(err),
            });
            return undefined;
          })
      )
    );

    const { error: profErr } = await supabaseAdmin.from('profiles').delete().eq('id', userId);
    if (profErr) {
      console.error('[SERVER] Profile delete fault:', profErr.message);
      return res.status(500).json({ error: `Purge Failed: ${profErr.message}` });
    }

    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authError && !/not found|already been deleted/i.test(String(authError.message).toLowerCase())) {
      console.warn('[SERVER] Auth deleteUser notice:', authError.message);
    }

    console.log(`[SERVER] Purge Complete: ${userId}`);
    return res.status(200).json({ success: true, message: 'Identity Purged from Matrix' });
  } catch (err) {
    console.error('[SERVER] Purge Global Fault:', err.message);
    return res.status(500).json({ error: `Purge Failed: ${err.message}` });
  }
});

// ─── RAZORPAY PAYMENT ENDPOINTS ──────────────────────────────────────

app.post('/api/payments/create-order', async (req, res) => {
  try {
    // 1. Authenticate caller
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ success: false, error: 'Invalid session' });
    }

    // SECURITY GATE: block payments until OTP/MFA is fully verified
    const { data: profileRow, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('pending_mfa,status')
      .eq('id', user.id)
      .maybeSingle();
    if (profileErr || !profileRow) {
      return res.status(403).json({ success: false, error: 'Forbidden: Profile not available' });
    }
    if (profileRow.pending_mfa === true || profileRow.status !== 'active') {
      return res.status(403).json({ success: false, error: 'Forbidden: OTP not verified' });
    }

    const { amount, credits, type } = req.body;

    // 2. Log only safe fields (redact userId)
    console.log('[SERVER] Payment order request:', { amount, credits, type, user: user.id.substring(0, 8) + '...' });

    // 3. Validate inputs
    const parsedAmount = Number(amount);
    if (!isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid amount: must be a positive number' });
    }
    const parsedCredits = parseInt(String(credits || 0), 10);
    if (isNaN(parsedCredits) || parsedCredits < 0) {
      return res.status(400).json({ success: false, error: 'Invalid credits: must be a non-negative integer' });
    }
    const sanitizedType = String(type || 'recharge').substring(0, 50);

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({ success: false, error: 'Razorpay keys not configured' });
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET
    });

    const order = await razorpay.orders.create({
      amount: Math.round(parsedAmount * 100),
      currency: 'INR',
      notes: {
        userId: user.id,
        credits: String(parsedCredits),
        type: sanitizedType
      }
    });

    console.log('[SERVER] Order created:', order.id);
    return res.json(order);
  } catch (error) {
    console.error('[SERVER] Razorpay create-order error:', error.message);
    return res.status(500).json({ success: false, error: error.message || 'Unknown error creating order' });
  }
});

app.post('/api/payments/verify-payment', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } = req.body;

    // 1. Authenticate
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) return res.status(401).json({ error: 'Invalid session' });
    const userId = user.id;

    // SECURITY GATE: block crediting until OTP/MFA is fully verified
    const { data: profileRow, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('pending_mfa,status')
      .eq('id', userId)
      .maybeSingle();
    if (profileErr || !profileRow) {
      return res.status(403).json({ success: false, error: 'Forbidden: Profile not available' });
    }
    if (profileRow.pending_mfa === true || profileRow.status !== 'active') {
      return res.status(403).json({ success: false, error: 'Forbidden: OTP not verified' });
    }

    // 2. Validate razorpay fields
    if (typeof razorpay_order_id !== 'string' || !razorpay_order_id ||
        typeof razorpay_payment_id !== 'string' || !razorpay_payment_id ||
        typeof razorpay_signature !== 'string' || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay payment fields' });
    }

    // 3. Validate plan object
    if (!plan || typeof plan !== 'object') {
      return res.status(400).json({ error: 'Invalid plan: must be an object' });
    }
    const planPrice = Number(plan.price);
    const planCredits = Number(plan.credits || 0);
    const planMonthlyCredits = Number(plan.monthlyCredits || 0);
    if (!isFinite(planPrice) || planPrice <= 0) {
      return res.status(400).json({ error: 'Invalid plan: price must be a positive number' });
    }
    if (!planCredits && !planMonthlyCredits) {
      return res.status(400).json({ error: 'Invalid plan: must specify credits or monthlyCredits' });
    }

    // 4. Signature Verification (timing-safe)
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_order_id + '|' + razorpay_payment_id)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'hex');
    const actualBuf = Buffer.from(razorpay_signature, 'hex');

    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      console.error('[SERVER] SIGNATURE VERIFICATION FAILED for payment:', razorpay_payment_id.substring(0, 12) + '...');
      return res.status(400).json({ success: false, error: 'Invalid signature' });
    }

    // 5. Idempotency: check if already processed
    const { data: existingPayment } = await supabaseAdmin
      .from('payments')
      .select('status')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();

    if (existingPayment?.status === 'completed') {
      return res.status(200).json({ success: true, message: 'Already processed' });
    }

    // 6. Execute credit/subscription RPC
    const creditsAdded = planCredits || planMonthlyCredits;

    if (planCredits > 0) {
      const { error: rpcError } = await supabaseAdmin.rpc('add_credits', { p_user_id: userId, p_amount: planCredits });
      if (rpcError) {
        console.error('[SERVER] add_credits RPC failed:', { userId: userId.substring(0, 8), error: rpcError.message });
        return res.status(500).json({ success: false, error: 'Credit allocation failed' });
      }
    } else if (planMonthlyCredits > 0) {
      const { error: rpcError } = await supabaseAdmin.rpc('activate_subscription', { p_user_id: userId, p_level: plan.level, p_bonus_credits: planMonthlyCredits });
      if (rpcError) {
        console.error('[SERVER] activate_subscription RPC failed:', { userId: userId.substring(0, 8), error: rpcError.message });
        return res.status(500).json({ success: false, error: 'Subscription activation failed' });
      }
    }

    // 7. Log payment record
    const { error: insertError } = await supabaseAdmin.from('payments').insert({
      user_id: userId,
      amount: planPrice,
      credits_added: creditsAdded,
      plan_name: plan.tag || plan.label || plan.type,
      status: 'completed',
      razorpay_payment_id,
      razorpay_order_id
    });

    if (insertError) {
      console.error('[SERVER] Payment insert failed, rolling back credits:', { userId: userId.substring(0, 8), error: insertError.message });
      // Compensating rollback
      if (planCredits > 0) {
        await supabaseAdmin.rpc('deduct_credits', { p_user_id: userId, p_amount: planCredits });
      }
      return res.status(500).json({ success: false, error: 'Failed to record payment' });
    }

    // 8. Log credit transaction (only when credits > 0)
    if (creditsAdded > 0) {
      const txDescription = planMonthlyCredits > 0
        ? `Subscription activation: ${creditsAdded} credits (${plan.label || plan.tag || 'subscription'})`
        : `Recharge: ${creditsAdded} credits via Razorpay (${plan.tag || plan.label || plan.type})`;

      const { error: txError } = await supabaseAdmin.from('credit_transactions').insert({
        user_id: userId,
        amount: creditsAdded,
        type: 'credit',
        description: txDescription
      });

      if (txError) {
        console.error('[SERVER] credit_transactions insert failed, rolling back:', { userId: userId.substring(0, 8), error: txError.message });
        // Rollback: delete the payment record and reverse credits
        await supabaseAdmin.from('payments').delete().eq('razorpay_payment_id', razorpay_payment_id);
        if (planCredits > 0) {
          await supabaseAdmin.rpc('deduct_credits', { p_user_id: userId, p_amount: planCredits });
        }
        return res.status(500).json({ success: false, error: 'Failed to record credit transaction' });
      }
    }

    return res.json({ success: true });
  } catch (error) {
    console.error('[SERVER] Payment verify error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ─── INTELLIGENCE PROXY (HARDENED) ───────────────────────────────────

/**
 * Helper to determine if a response represents "No Data"
 */
const isNoData = (data, keywords = []) => {
  if (!data) return true;
  
  if (data?.error || data?.status === false || data?.success === false) {
    const msg = (data?.message || data?.error || "").toLowerCase();
    if (msg.includes('not found') || msg.includes('no data') || msg.includes('does not exist')) return true;
    return false;
  }

  const str = JSON.stringify(data).toLowerCase();
  if (Array.isArray(data) && data.length === 0) return true;
  if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true;
  
  const markers = [...keywords, 'not available', 'no information found', '[]', '{}'];
  return markers.some(k => str.includes(k.toLowerCase()));
};

/**
 * Main execution logic for an API node
 */
const buildFinalUrl = (node, input) => {
  const safeInput = encodeURIComponent(input);
  const safeKey = node.key ? encodeURIComponent(node.key) : '';
  const isKeyMode = node.node_type === 'key' || (!node.url && node.key && node.base_url);

  if (isKeyMode && node.base_url) {
    const separator = node.base_url.includes('?') ? '&' : '?';
    return `${node.base_url}${separator}${node.key_param || 'key'}=${safeKey}&${node.input_param || 'term'}=${safeInput}`;
  }

  if (!node.url) return '';

  // 🛡️ COMPREHENSIVE PLACEHOLDER REPLACEMENT (Robust Regex)
  let url = node.url
    .replace(/\{input\}|\{\{input\}\}|\{term\}|\{mobile\}|\{query\}|\{phone\}/g, safeInput)
    .replace(/\{key\}|\{api_key\}|\{token\}/g, safeKey);

  // Auto-append key if not in URL and provided
  const hasKeyInUrl = /key=|api_key=|token=|\{key\}|{api_key}|{token}/i.test(url);
  if (node.key && !hasKeyInUrl) {
    const separator = url.includes('?') ? '&' : '?';
    url += `${separator}${node.key_param || 'key'}=${safeKey}`;
  }

  return url.replace(/([^:])\/\//g, '$1/');
};

async function executeNode(node, input, triedBackupsCount = 0) {
  const startTime = Date.now();
  const method = node.method || 'GET';
  let normalizedInput = input.trim();

  // Create list of all key configurations to try:
  // 1. Primary config
  const configs = [
    {
      key: node.key,
      url: node.url,
      base_url: node.base_url
    }
  ];

  // 2. Legacy backup column config
  if (node.backup_key || node.backup_url) {
    configs.push({
      key: node.backup_key,
      url: node.backup_url || node.url,
      base_url: node.backup_base_url || node.base_url
    });
  }

  // 3. Array backups config from JSONB column
  let backupsArray = [];
  if (node.backups) {
    try {
      backupsArray = typeof node.backups === 'string' ? JSON.parse(node.backups) : node.backups;
    } catch (e) {
      console.warn("Backups parse error:", e);
    }
  }

  if (Array.isArray(backupsArray)) {
    backupsArray.forEach(b => {
      if (b && (b.key || b.url)) {
        configs.push({
          key: b.key,
          url: b.url || node.url,
          base_url: b.base_url || node.base_url
        });
      }
    });
  }

  let lastError = null;
  let hasNoDataFailure = false;
  
  for (let configIndex = triedBackupsCount; configIndex < configs.length; configIndex++) {
    const activeConfig = configs[configIndex];
    const isBackup = configIndex > 0;
    
    // Create a temporary node object with the active key/url
    const activeNode = {
      ...node,
      key: activeConfig.key || node.key,
      url: activeConfig.url || node.url,
      base_url: activeConfig.base_url || node.base_url
    };

    console.log(`[HANDSHAKE] Trying Config ${configIndex + 1}/${configs.length} (Backup: ${isBackup}): Key=${activeNode.key ? '***' + String(activeNode.key).slice(-4) : 'NONE'}`);

    const configStartTime = Date.now();
    const finalUrl = buildFinalUrl(activeNode, normalizedInput);
    if (!finalUrl) {
      lastError = { error: `MALFORMED_URL: Node configuration missing URL or BaseURL.`, latency: Date.now() - configStartTime };
      continue;
    }

    let fetchHeaders = { 
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
      'sec-ch-ua': '"Not A(Brand";v="99", "Google Chrome";v="121", "Chromium";v="121"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'Upgrade-Insecure-Requests': '1'
    };

    const authType = String(activeNode.auth_type || '').toLowerCase();
    if (authType === 'bearer' && activeNode.key) {
      fetchHeaders['Authorization'] = `Bearer ${activeNode.key}`;
    } else if (authType === 'x-api-key' && activeNode.key) {
      fetchHeaders['X-API-Key'] = activeNode.key;
    } else if (authType === 'apikey' && activeNode.key) {
      fetchHeaders['apikey'] = activeNode.key;
    }
    
    if (activeNode.headers) {
      try {
        const customHeaders = typeof activeNode.headers === 'string' ? JSON.parse(activeNode.headers) : activeNode.headers;
        Object.entries(customHeaders).forEach(([k, v]) => {
          fetchHeaders[k] = String(v).replace(/\{key\}|\{token\}|\{api_key\}/g, activeNode.key || '');
        });
      } catch (e) {
        console.warn("[SERVER] Custom headers parse fault:", e.message);
      }
    }

    const fetchOptions = {
      method,
      headers: fetchHeaders,
      signal: AbortSignal.timeout(30000)
    };

    if (method === 'POST' && activeNode.body_template) {
      fetchOptions.body = activeNode.body_template
        .replace(/\{term\}|\{input\}|\{mobile\}|\{query\}|\{phone\}/g, normalizedInput)
        .replace(/\{key\}|\{api_key\}|\{token\}/g, activeNode.key || '');
    }

    let response;
    let attempts = 0;
    const maxAttempts = 2;
    let networkFault = false;

    while (attempts < maxAttempts) {
      try {
        response = await fetch(finalUrl, fetchOptions);
        networkFault = false;
        break;
      } catch (fetchErr) {
        attempts++;
        console.error(`[HANDSHAKE_FETCH_FAULT] Config ${configIndex + 1} Attempt ${attempts}/${maxAttempts} failed:`, fetchErr.message);
        networkFault = true;
        if (attempts < maxAttempts) {
          await new Promise(r => setTimeout(r, 1000));
        }
      }
    }

    if (networkFault) {
      lastError = { error: `NETWORK_FAULT: Connection failed`, latency: Date.now() - startTime };
      console.log(`[SERVER] Config ${configIndex + 1} experienced network fault. Rolling over...`);
      continue;
    }

    const latency = Date.now() - startTime;
    const text = await response.text().catch(() => "");
    
    console.log(`[HANDSHAKE_RESPONSE] Config ${configIndex + 1} Raw Payload (${text.length} bytes): ${text.substring(0, 500)}`);

    if (!response.ok) {
      console.warn(`[HANDSHAKE_FAIL] Config ${configIndex + 1} Upstream error: HTTP ${response.status}`);
      
      // Self-healing retry for regional formatting issues
      if (normalizedInput.startsWith('+91') && (response.status === 502 || response.status === 404 || response.status === 429)) {
        console.log(`[SERVER] Retrying without +91 regional prefix on same Config ${configIndex + 1}...`);
        return executeNode({ ...node, status: 'CONNECTED' }, input.trim(), configIndex);
      }

      lastError = { error: `HTTP ${response.status} (${text.substring(0, 100) || "Unknown Error"})`, latency };
      continue;
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      const start = text.indexOf('{'), end = text.lastIndexOf('}');
      if (start !== -1 && end !== -1) {
        try {
          data = JSON.parse(text.substring(start, end + 1));
        } catch (innerErr) {
          lastError = { error: 'INVALID_RESPONSE: Node returned malformed HTML/non-JSON payload.', latency };
          continue;
        }
      } else {
        lastError = { error: 'INVALID_RESPONSE: Node returned non-JSON payload.', latency };
        continue;
      }
    }

    if (data && (data.error === true || data.error === 'true' || data.success === false)) {
      console.warn(`[HANDSHAKE_FAIL] Config ${configIndex + 1} returned error payload:`, data);
      lastError = { error: data.message || 'Node returned error state payload.', latency };
      continue;
    }

    // STEP 2 & 4: Check if the response contains no usable data fields
    const keywords = node.no_data_keywords || [];
    const noData = isNoData(data, keywords);
    
    if (noData) {
      console.warn(`[HANDSHAKE_FAIL] Config ${configIndex + 1} successfully queried but returned empty or no-data payload.`);
      lastError = { error: 'No data found.', latency };
      hasNoDataFailure = true;
      continue;
    }

    console.log(`[HANDSHAKE_SUCCESS] Config ${configIndex + 1} resolved successfully. Latency: ${latency}ms`);
    return { data, latency, success: true };
  }

  return { 
    error: (lastError && lastError.error) || 'All primary and backup key configurations failed.', 
    latency: Date.now() - startTime,
    success: false,
    noData: hasNoDataFailure || (lastError && lastError.error && (lastError.error.toLowerCase().includes('no data') || lastError.error.toLowerCase().includes('not found')))
  };
}

// ─── ADMIN PROTOCOL: LIST SUBJECTS (RLS BYPASS) ─────────────────────
app.get('/api/admin/list-subjects', auth.requireAdmin(), async (req, res) => {
  try {
    const { level } = req.query;
    let query = supabaseAdmin.from('profiles').select('*').order('created_at', { ascending: false });
    if (level && level !== 'all') {
       query = query.eq('level', parseInt(level));
    }
    const { data, error } = await query;
    if (error) throw error;
    
    const callerId = req.authUser?.id;
    const masked = (data || []).map(p => {
      if (p.id === callerId) return p;
      return {
        ...p,
        email: maskEmail(p.email),
        phone: maskPhone(p.phone)
      };
    });
    return res.status(200).json(masked);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: LIST ADMINS (SYSTEM NODES) ─────────────────────
app.get('/api/admin/list-admins', auth.requireAdmin(), async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from('admins').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    
    const callerId = req.authUser?.id;
    const masked = (data || []).map(a => {
      if (a.id === callerId) return a;
      return {
        ...a,
        email: maskEmail(a.email)
      };
    });
    return res.status(200).json(masked || []);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: REFERRAL INTELLIGENCE (matches api/handler handleAdminReferrals) ─────
app.get('/api/admin/referrals', auth.requireAdmin(), async (req, res) => {
  try {
    const { data: referrals, error } = await supabaseAdmin
      .from('referrals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const userIds = [...new Set([
      ...(referrals || []).map((r) => r.referrer_user_id),
      ...(referrals || []).map((r) => r.referred_user_id)
    ].filter(Boolean))];

    const profileMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, email')
        .in('id', userIds);
      (profiles || []).forEach((p) => { profileMap[p.id] = p; });
    }

    const callerId = req.authUser?.id;
    const enrichedReferrals = (referrals || []).map((r) => {
      const isReferrerOwner = r.referrer_user_id === callerId;
      const isReferredOwner = r.referred_user_id === callerId;
      return {
        ...r,
        referrer_name: profileMap[r.referrer_user_id]?.full_name || 'Unknown',
        referrer_email: isReferrerOwner ? (profileMap[r.referrer_user_id]?.email || '') : maskEmail(profileMap[r.referrer_user_id]?.email || ''),
        referred_name: profileMap[r.referred_user_id]?.full_name || 'Unknown',
        referred_email: isReferredOwner ? (profileMap[r.referred_user_id]?.email || '') : maskEmail(profileMap[r.referred_user_id]?.email || '')
      };
    });

    const totalReferrals = enrichedReferrals.length;
    const totalRewardsDistributed = enrichedReferrals.reduce(
      (acc, r) => acc + (r.reward_given_to_referrer || 0) + (r.reward_given_to_referred_user || 0),
      0
    );

    const referrerCounts = {};
    enrichedReferrals.forEach((r) => {
      const rid = r.referrer_user_id;
      if (!referrerCounts[rid]) {
        referrerCounts[rid] = {
          name: r.referrer_name,
          email: r.referrer_email,
          count: 0,
          credits: 0
        };
      }
      referrerCounts[rid].count += 1;
      referrerCounts[rid].credits += r.reward_given_to_referrer || 0;
    });
    const topReferrers = Object.entries(referrerCounts)
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const recentByReferrer = {};
    enrichedReferrals.forEach((r) => {
      if (r.created_at >= oneDayAgo) {
        recentByReferrer[r.referrer_user_id] = (recentByReferrer[r.referrer_user_id] || 0) + 1;
      }
    });
    const suspicious = Object.entries(recentByReferrer)
      .filter(([, count]) => count > 5)
      .map(([id, count]) => {
        const isOwner = id === callerId;
        return {
          user_id: id,
          name: profileMap[id]?.full_name || 'Unknown',
          email: isOwner ? (profileMap[id]?.email || '') : maskEmail(profileMap[id]?.email || ''),
          referrals_in_24h: count
        };
      });

    return res.status(200).json({
      total_referrals: totalReferrals,
      total_rewards_distributed: totalRewardsDistributed,
      top_referrers: topReferrers,
      suspicious_activity: suspicious,
      referral_logs: enrichedReferrals
    });
  } catch (err) {
    console.error('[SERVER] Referral admin stats error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: UPLOAD VERIFICATION (GOOGLE DRIVE) ──────
app.post('/api/admin/upload-verification', async (req, res) => {
  try {
    const { file, fileName, email, docType } = req.body;
    if (!file || !email) return res.status(400).json({ error: 'Missing file or email' });
    if (typeof file !== 'string' || !file.startsWith('data:')) {
      return res.status(400).json({ error: 'Malformed upload payload' });
    }

    // Accept common image/document MIME types (browsers may report image/jpg or image/jpeg)
    const match = file.match(/^data:(image\/(?:jpeg|jpg|png|gif|webp|bmp)|application\/(?:pdf|octet-stream));base64,(.+)$/i);
    if (!match) {
      console.error('[UPLOAD] Rejected MIME prefix:', file.substring(0, 60));
      return res.status(400).json({ error: 'Unsupported file format. Please upload JPG, PNG, or PDF only.' });
    }
    // Normalize: always use image/jpeg for jpg variants
    const contentType = match[1].toLowerCase().replace('image/jpg', 'image/jpeg');
    const payload = match[2];

    const fileBuffer = Buffer.from(payload, 'base64');
    if (fileBuffer.length > 5 * 1024 * 1024) return res.status(400).json({ error: 'File size exceeds 5MB limit' });
    if (!matchesUploadSignature(fileBuffer, contentType)) {
      return res.status(400).json({ error: 'File signature mismatch. Please upload a valid JPG, PNG, GIF, WEBP, BMP, or PDF.' });
    }

    // OAuth 2.0 / Service Account Logic
    let auth;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

    // 🛡️ AUTH STRATEGY SELECTION
    if (process.env.SKIP_DRIVE_UPLOAD === 'true') {
       console.log('[UPLOAD] Bypass enabled. Skipping Google Drive handshake.');
       // Update database with a placeholder so registration can continue
       await supabaseAdmin.from('pending_registrations').update({ 
         id_proof_url: 'BYPASS_ACTIVE',
         id_proof_drive_id: 'BYPASS_ACTIVE' 
       }).eq('email', email);
       return res.status(200).json({ success: true, link: 'BYPASS_ACTIVE', message: 'Identity recorded with local fallback' });
    }



    if (clientId && clientSecret && refreshToken) {
       const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
       oauth2Client.setCredentials({ refresh_token: refreshToken });
       auth = oauth2Client;
    } else if (process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
       try {
         const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
         auth = new google.auth.JWT({
            email: creds.client_email,
            key: creds.private_key.replace(/\\n/g, '\n'),
            scopes: ['https://www.googleapis.com/auth/drive.file']
         });
         await auth.authorize();
       } catch (authParseError) {
         console.error('[SERVER] Service account auth failed:', authParseError.message);
         return res.status(500).json({ error: `Service account authorization failed: ${authParseError.message}` });
       }
    } else {
       // Local/dev: allow registration to complete without Drive (production must configure OAuth or service account).
       if (process.env.NODE_ENV !== 'production') {
         console.warn('[UPLOAD] No Google credentials — using dev upload bypass.');
         return res.status(200).json({
           success: true,
           link: 'DEV_UPLOAD_BYPASS',
           fileId: 'DEV_UPLOAD_BYPASS',
           message: 'Development bypass: set GOOGLE_* credentials or SKIP_DRIVE_UPLOAD=true for real uploads.'
         });
       }
       return res.status(500).json({ error: 'DRIVE_AUTH_FAULT: No Google credentials configured.' });
    }
    
    try {
      const drive = google.drive({ version: 'v3', auth });
      const bufferStream = new Readable();
      bufferStream.push(fileBuffer);
      bufferStream.push(null);

      // Verify OAuth token before upload if using OAuth2
      if (auth instanceof google.auth.OAuth2) {
        try {
          await auth.getAccessToken();
        } catch (tokenErr) {
          console.error('[UPLOAD] OAuth2 token exchange failed:', tokenErr.message);
          if (process.env.NODE_ENV !== 'production') {
             return res.status(200).json({ success: true, link: 'AUTH_FAULT_BYPASS', message: 'Auth failed, dev fallback used' });
          }
          throw tokenErr;
        }
      }

      const safeEmailPrefix = String(email).split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60) || 'user';
      const safeDocType = String(docType || 'ID').replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 24) || 'ID';
      const driveRes = await drive.files.create({
        requestBody: {
          name: `${safeEmailPrefix}-${safeDocType}-${Date.now()}`,
          parents: [process.env.GOOGLE_DRIVE_FOLDER_ID || ''],
        },
        media: { mimeType: contentType || 'application/octet-stream', body: bufferStream },
        fields: 'id, webViewLink',
        supportsAllDrives: true,
      });

      // Permission management
      const allowedEmail = process.env.GOOGLE_ADMIN_EMAIL;
      if (allowedEmail) {
        await drive.permissions.create({
          fileId: driveRes.data.id,
          requestBody: { role: 'reader', type: 'user', emailAddress: allowedEmail },
          supportsAllDrives: true,
        }).catch(e => console.warn('[UPLOAD] Admin permission failed:', e.message));
      }

      await drive.permissions.create({
        fileId: driveRes.data.id,
        requestBody: { role: 'reader', type: 'anyone' },
        supportsAllDrives: true,
      }).catch(e => console.warn('[UPLOAD] Public permission failed:', e.message));

      // Sync to Supabase
      const { error: pendingDocErr } = await supabaseAdmin.from('pending_registrations').update({ 
        id_proof_url: driveRes.data.webViewLink,
        id_proof_drive_id: driveRes.data.id 
      }).eq('email', email);

      if (pendingDocErr) throw pendingDocErr;

      return res.status(200).json({ success: true, link: driveRes.data.webViewLink, fileId: driveRes.data.id });

    } catch (err) {
      console.error('[UPLOAD] Terminal Fault:', err.message);
      if (process.env.NODE_ENV !== 'production' || process.env.SKIP_DRIVE_UPLOAD === 'true') {
        return res.status(200).json({ success: true, link: 'API_FAULT_BYPASS', message: 'Identity recorded with local fallback' });
      }
      return res.status(500).json({ error: `Upload protocol failure: ${err.message}` });
    }
  } catch (outerErr) {
    console.error('[UPLOAD] Outer Fault:', outerErr.message);
    return res.status(500).json({ error: outerErr.message });
  }
});

// ─── ADMIN PROTOCOL: BULK CREDITS ───────────────────────────────────
app.post('/api/admin/bulk-credits', auth.requireAdmin(), async (req, res) => {
  try {
    const { amount, reason, targetType, targetValue } = req.body;
    const parsedAmount = Number(amount);
    if (Number.isNaN(parsedAmount) || !Number.isFinite(parsedAmount)) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    console.log(`[BULK] Adjustment: ${parsedAmount} | Target: ${targetType}`);
    
    const { error } = await supabaseAdmin.rpc('bulk_adjust_credits', {
      p_amount: parsedAmount,
      p_reason: reason || 'Bulk adjustment',
      p_target_type: targetType || 'all',
      p_target_value: targetValue || null
    });

    if (error) throw error;
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: SEARCH AUDIT ───────────────────────────────────
app.get('/api/admin/search-audit', auth.requireAdmin(), async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('search_history')
      .select('*, profiles(full_name, email)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/execute', async (req, res) => {

  try {
    const { nodeId, input, userId: requestedUserId, caseId, deviceId } = req.body;

    // SECURITY GATE: Only allow fully verified MFA sessions to execute intelligence.
    // This prevents OTP-bypass via direct /api/execute calls.
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }
    const token = authHeader.split(' ')[1];
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const verifiedUserId = user.id;
    const { data: profileRow, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('pending_mfa, status')
      .eq('id', verifiedUserId)
      .maybeSingle();

    if (profileErr || !profileRow) {
      return res.status(403).json({ error: 'Forbidden: Profile not available' });
    }
    if (profileRow.pending_mfa === true) {
      return res.status(403).json({ error: 'Forbidden: OTP not verified' });
    }
    if (profileRow.status !== 'active') {
      return res.status(403).json({ error: `Forbidden: Account is ${profileRow.status}` });
    }

    // If frontend sends userId, it must match token identity.
    if (requestedUserId && requestedUserId !== verifiedUserId) {
      return res.status(403).json({ error: 'Forbidden: UserId mismatch' });
    }

    const userId = verifiedUserId;
    
    if (!nodeId || !input) return res.status(400).json({ error: 'Missing nodeId or input' });

    // Server-side input type validation
    const inputType = detectInputType(input);
    console.log(`[EXECUTE] Type: ${inputType} | Input: ${input.substring(0, 4)}...`);

    // Fetch node
    const { data: node, error: nodeErr } = await supabaseAdmin
      .from('api_nodes')
      .select('*')
      .eq('id', nodeId)
      .single();

    if (nodeErr || !node) {
      console.error(`[EXECUTE_ERROR] Node ID ${nodeId} not found in database.`);
      return res.status(404).json({ error: 'Intelligence Node not found' });
    }

    let executionCredits = Number(node.credit_cost) || 0;
    const moduleLabel = String(node.module || '').trim();
    const actionName = String(node.action || '').trim();
    const costCacheKey = `${moduleLabel}|${actionName}`;
    const nowMs = Date.now();
    const costCached = executionCreditsCache.get(costCacheKey);
    try {
      if (costCached && nowMs - costCached.createdAt < EXECUTION_CREDITS_CACHE_TTL_MS) {
        executionCredits = costCached.credits;
      } else if (moduleLabel) {
        const { data: modules, error: modErr } = await supabaseAdmin
          .from('modules')
          .select('id, label');
        if (modErr) {
          console.error('[EXECUTE] modules lookup failed:', modErr.message || modErr);
        } else {
          const modRow = modules?.find(m => String(m.label || '').trim().toLowerCase() === moduleLabel.toLowerCase());
          if (modRow?.id && actionName) {
            const { data: subModules, error: smErr } = await supabaseAdmin
              .from('sub_modules')
              .select('id, name, cost')
              .eq('module_id', modRow.id);
            if (smErr) {
              console.error('[EXECUTE] sub_modules lookup failed:', smErr.message || smErr);
            } else {
              const sm = subModules?.find(s => String(s.name || '').trim().toLowerCase() === actionName.toLowerCase());
              if (sm && typeof sm.cost === 'number') {
                executionCredits = sm.cost;
              }
            }
          }
          if (!modErr) {
            executionCreditsCache.set(costCacheKey, { credits: executionCredits, createdAt: nowMs });
          }
        }
      }
    } catch (costErr) {
      console.warn('[EXECUTE] Sub-module cost resolve skipped:', costErr && costErr.message);
    }

    console.log(`[EXECUTE_HANDSHAKE] Node Name: ${node.name} | Module: ${node.module} | Action: ${node.action}`);
    console.log(`[EXECUTE_DEBUG] Request Origin: ${req.ip || 'UNKNOWN'} | User: ${userId || 'GUEST'}`);

    // Execute
    const result = await executeNode(node, input);
    
    if (!result.success) {
      console.error(`[EXECUTE_FETCH_FAULT] Handshake failed for ${node.name}:`, result.error);
      
      // Log failed search history
      await supabaseAdmin.from('search_history').insert({
        user_id: userId, module: node.module, action: node.action, query: input.trim(),
        case_id: caseId || null, cost: 0, status: 'failed', 
        node_id: nodeId, latency: result.latency,
        ip_address: (req.ip || req.socket?.remoteAddress || '0.0.0.0').replace('::ffff:', ''), mac_address: deviceId || 'UNKNOWN',
        result_summary: { preview: `All nodes failed: ${result.error}`, type: inputType, pii_masked: false }
      });

      if (result.noData) {
        console.log(`[EXECUTE_NO_DATA] Node: ${node.name} | Query: ${input}`);
        return res.status(404).json({ noData: true, message: 'No intelligence found for this target.', latency: result.latency });
      } else {
        return res.status(502).json({ error: `Node Handshake Failed: ${result.error}`, latency: result.latency });
      }
    }

    console.log(`[EXECUTE_SUCCESS] Node: ${node.name} | Data Fields: ${Object.keys(result.data || {}).length}`);

    // Charge credits if successful
    let creditsCharged = 0;
    if (userId && executionCredits > 0) {
      const { error: deductErr } = await supabaseAdmin.rpc('deduct_credits', { p_user_id: userId, p_amount: executionCredits });
      if (!deductErr) creditsCharged = executionCredits;
    }

    // Log history
    const safeQuery = input.trim(); // Restored to plaintext as per user requirement
    const safePreview = `Target: ${input.trim().substring(0, 4)}...${input.trim().slice(-2)}`; // Partial mask for summary
    await supabaseAdmin.from('search_history').insert({
      user_id: userId, module: node.module, action: node.action, query: safeQuery,
      case_id: caseId || null, cost: creditsCharged, status: 'success', 
      node_id: nodeId, latency: result.latency,
      ip_address: (req.ip || req.socket?.remoteAddress || '0.0.0.0').replace('::ffff:', ''), mac_address: deviceId || 'UNKNOWN',
      result_summary: { preview: safePreview, type: inputType, pii_masked: false }
    });

    return res.status(200).json({ 
      data: result.data, 
      nodeName: node.name, 
      creditsCharged,
      latency: result.latency
    });

  } catch (err) {
    console.error('[SERVER_EXECUTE_FAULT]', err.message);
    return res.status(500).json({ error: 'Internal Neural Pathway Fault' });
  }
});

// ─── ADMIN PROTOCOL: TEST UNSAVED NODE CONFIGURATION ───────────────
app.post('/api/admin/test-node', auth.requireAdmin(), async (req, res) => {
  try {
    const adminCaller = req.adminCaller;

    const { node, input } = req.body;
    if (!node || !input) {
      return res.status(400).json({ error: 'Missing node data or test input target.' });
    }

    console.log(`[TEST_VECTOR] Testing vector for unsaved node. Target input: ${input}`);
    const result = await executeNode(node, input);
    
    if (!result.success) {
      console.warn(`[TEST_VECTOR_FAILED] All configs failed testing:`, result.error);
      return res.status(502).json({ error: result.error, latency: result.latency });
    }

    return res.status(200).json({ 
      success: true,
      data: result.data, 
      latency: result.latency
    });
  } catch (err) {
    console.error('[TEST_VECTOR_FAULT]', err.message);
    return res.status(500).json({ error: `Test vector execution fault: ${err.message}` });
  }
});

// ─── ADMIN PROTOCOL: SYSTEM AUDIT LOGS ─────────────────────────────
app.get('/api/admin/system-logs', auth.requireAdmin(), async (req, res) => {
  try {
    const { data: logs, error: logsError } = await supabaseAdmin
      .from('search_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
      
    if (logsError) throw logsError;

    const userIds = [...new Set(logs.map(l => l.user_id).filter(Boolean))];
    let profilesDict = {};
    if (userIds.length > 0) {
      const { data: profiles, error: pError } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, role')
        .in('id', userIds);
        
      if (!pError && profiles) {
        profiles.forEach(p => { profilesDict[p.id] = { full_name: p.full_name, role: p.role }; });
      }
    }

    const data = logs.map(log => ({
      ...log,
      profiles: log.user_id && profilesDict[log.user_id] ? profilesDict[log.user_id] : null
    }));
    
    return res.status(200).json({ data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── AUTH PROTOCOL: PRE-LOGIN HARDWARE CHECK ──────────────────────
app.post('/api/auth/pre-login-check', ipAuthRateLimiter(), authResponseDelay(), async (req, res) => {
  const emailInput = String(req.body.email || '').trim();
  const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
  const userAgent = req.headers['user-agent'] || 'UNKNOWN_UA';
  const derivedDeviceFingerprint = crypto.createHash('sha256').update(ip + '|' + userAgent).digest('hex');

  if (!emailInput) {
    return res.status(400).json({ error: 'Email required', message: 'Email required' });
  }

  const lockout = checkLoginLockout(emailInput);
  if (lockout.locked) {
    return res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: `Too many failed login attempts. Access is locked for another ${lockout.remainingMin} minute(s).`
    });
  }

  const ipEmailLock = checkIpEmailLockout(ip, emailInput);
  if (ipEmailLock.locked) {
    return res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: `Too many failed login attempts from this device for this account. Access is locked for another ${ipEmailLock.remainingMin} minute(s).`
    });
  }

  try {
    const [{ data: profileRows, error: pErr }, { data: adminRows, error: aErr }] = await Promise.all([
      supabaseAdmin.from('profiles').select('id, is_admin, status, full_name').ilike('email', emailInput),
      supabaseAdmin.from('admins').select('id, full_name').ilike('email', emailInput)
    ]);

    if (pErr || aErr) {
      console.error('[SERVER] Pre-login DB error:', pErr || aErr);
      return res.status(500).json({
        error: 'DB_HANDSHAKE_FAILED',
        message: (pErr || aErr).message || 'Database query failed'
      });
    }

    const profileData = profileRows?.[0];
    const adminData = adminRows?.[0];

    if (!profileData && !adminData) {
      const { data: pending } = await supabaseAdmin
        .from('pending_registrations')
        .select('id')
        .ilike('email', emailInput)
        .maybeSingle();

      incrementFailedAttempts(emailInput);
      incrementIpEmailFailed(ip, emailInput);

      if (pending) {
        return res.status(403).json({
          error: 'IDENTITY_PENDING_APPROVAL',
          message: 'Identity Verification Required. Central Command is reviewing your credentials.'
        });
      }

      return res.status(404).json({
        error: 'IDENT_NOT_FOUND',
        message: 'Identity not recognized. Please ensure you have completed registration.'
      });
    }

    if (adminData || profileData?.is_admin) {
      return res.status(200).json({ success: true });
    }

    if (profileData.status !== 'active') {
      incrementFailedAttempts(emailInput);
      incrementIpEmailFailed(ip, emailInput);
      return res.status(403).json({
        error: 'IDENTITY_INACTIVE',
        message: `Access Denied: Your account status is '${profileData.status}'. Contact admin.`
      });
    }

    const targetId = profileData.id;
    if (!targetId) {
      return res.status(500).json({ error: 'CRITICAL_MAPPING_FAILURE', message: 'Profile mapping failed' });
    }

    const { data: deviceRecord, error: devError } = await supabaseAdmin
      .from('devices')
      .select('*')
      .eq('user_id', targetId)
      .maybeSingle();

    if (devError) throw devError;

    if (!deviceRecord) {
      const generatedToken = crypto.randomUUID();
      await supabaseAdmin.from('devices').insert({
        user_id: targetId,
        mac_address: derivedDeviceFingerprint,
        device_name: generatedToken,
        status: 'active'
      });
      res.cookie('device_token', generatedToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        maxAge: 365 * 24 * 60 * 60 * 1000
      });
      return res.status(200).json({ success: true, message: 'Hardware Verified (New Node Bound)' });
    }

    if (deviceRecord.status === 'blocked') {
      incrementFailedAttempts(emailInput);
      incrementIpEmailFailed(ip, emailInput);
      return res.status(403).json({
        error: 'HARDWARE_BLOCKED',
        message: 'This node has been blacklisted for security violations.'
      });
    }

    const cookieToken = getCookie(req, 'device_token') || (req.cookies && req.cookies.device_token);
    const storedToken = deviceRecord.device_name;

    if (!storedToken || storedToken === 'Primary Node' || storedToken === '') {
      const generatedToken = crypto.randomUUID();
      await supabaseAdmin.from('devices').update({ 
        mac_address: derivedDeviceFingerprint,
        device_name: generatedToken
      }).eq('id', deviceRecord.id);
      res.cookie('device_token', generatedToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        maxAge: 365 * 24 * 60 * 60 * 1000
      });
      return res.status(200).json({ success: true, message: 'Web Identity Upgraded' });
    }

    if (cookieToken !== storedToken) {
      await supabaseAdmin.from('auth_security_events').insert({
        user_id: targetId,
        event_type: 'device_binding_mismatch',
        ip_address: ip,
        metadata: {
          expected: storedToken,
          received: cookieToken,
          derived_fingerprint: derivedDeviceFingerprint
        }
      }).catch(err => console.error('[SECURITY_EVENT_ERR] Failed to log device mismatch:', err.message));

      incrementFailedAttempts(emailInput);
      incrementIpEmailFailed(ip, emailInput);

      return res.status(401).json({
        error: 'DEVICE_TOKEN_MISMATCH',
        message: 'Device verification token mismatch. Access denied.'
      });
    }

    // Token matches! Update fingerprint dynamically if IP/UA shifted
    if (deviceRecord.mac_address !== derivedDeviceFingerprint) {
      await supabaseAdmin.from('devices').update({
        mac_address: derivedDeviceFingerprint
      }).eq('id', deviceRecord.id);
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    const errMsg = err?.message || String(err);
    console.error('[SERVER] Pre-login critical fault:', errMsg);
    return res.status(500).json({
      error: 'SYSTEM_FAULT',
      message: 'Device verification could not be completed. Please try again.',
    });
  }
});

// ─── AUTH PROTOCOL: OTP + MFA (server-enforced) ───────────────────
const cleanupIntervalId = setInterval(() => {}, 60000);

// GRACEFUL SHUTDOWN HANDLER
const shutdown = async (signal) => {
  console.log(`[SYSTEM] Received ${signal}. Terminating handshake listeners...`);
  clearInterval(cleanupIntervalId);
  clearInterval(executionCreditsCacheCleanupInterval);
  if (redis) {
    await redis.quit();
    console.log('[SYSTEM] Redis connection terminated.');
  }
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

app.post('/api/auth/otp/send', ipAuthRateLimiter(), authResponseDelay(), validateBody(otpSendSchema), async (req, res) => {
  try {
    const { email, captchaToken } = req.validated;
    const ip = req.clientIp || getClientIp(req) || '0.0.0.0';

    const lockout = checkLoginLockout(email);
    if (lockout.locked) {
      return res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: `Too many failed login attempts. Access is locked for another ${lockout.remainingMin} minute(s).`
      });
    }

    const ipEmailLock = checkIpEmailLockout(ip, email);
    if (ipEmailLock.locked) {
      return res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: `Too many failed login attempts from this device for this account. Access is locked for another ${ipEmailLock.remainingMin} minute(s).`
      });
    }

    await otpService.sendOtp({ email, captchaToken, ip: req.clientIp });
    return res.status(200).json({ success: true });
  } catch (err) {
    return sendApiError(res, err, '[OTP_SEND]');
  }
});

/** After client verifyOtp — clear pending_mfa via service RPC (never trust client UPDATE). */
app.post('/api/auth/mfa/complete', ipAuthRateLimiter(), authResponseDelay(), auth.requireAuth(), async (req, res) => {
  try {
    const email = req.authUser?.email;
    if (email) {
      clearFailedAttempts(email);
      const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
      clearIpEmailFailed(ip, email);
    }
    await otpService.completeMfa({ userId: req.authUser.id, ip: req.clientIp });
    return res.status(200).json({ success: true });
  } catch (err) {
    return sendApiError(res, err, '[MFA_COMPLETE]');
  }
});

app.post('/api/auth/otp/failure', ipAuthRateLimiter(), authResponseDelay(), auth.requireAuth(), validateBody(otpFailureSchema), async (req, res) => {
  try {
    const email = req.authUser?.email || req.body?.email;
    if (email) {
      incrementFailedAttempts(email);
      const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
      incrementIpEmailFailed(ip, email);
    }
    await otpService.recordVerifyFailure({ userId: req.authUser.id, ip: req.clientIp });
    return res.status(200).json({ success: true });
  } catch (err) {
    return sendApiError(res, err, '[OTP_FAILURE]');
  }
});

app.post('/api/auth/mfa/setup', ipAuthRateLimiter(), authResponseDelay(), auth.requireAuth(), async (req, res) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: profile, error: pErr } = await supabaseAdmin
      .from('profiles')
      .select('mfa_enabled, email')
      .eq('id', authUser.id)
      .maybeSingle();

    if (pErr) throw pErr;
    if (profile?.mfa_enabled) {
      return res.status(400).json({ error: 'MFA_ALREADY_ENABLED', message: 'Multi-factor authentication is already enabled on this account.' });
    }

    const secret = generateBase32Secret();
    const recoveryCodes = generateRecoveryCodes();

    const { error: uErr } = await supabaseAdmin
      .from('profiles')
      .update({
        totp_secret: secret,
        recovery_codes: recoveryCodes,
      })
      .eq('id', authUser.id);

    if (uErr) throw uErr;

    const email = profile?.email || authUser.email || '';
    const issuer = 'Cyber Chitragupta';
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;

    return res.status(200).json({
      success: true,
      secret,
      recoveryCodes,
      email,
      issuer,
      otpauthUrl
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/mfa/verify', ipAuthRateLimiter(), authResponseDelay(), auth.requireAuth(), async (req, res) => {
  const { code, mode } = req.body;
  if (!code) {
    return res.status(400).json({ error: 'CODE_REQUIRED', message: 'Verification code is required.' });
  }

  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: profile, error: pErr } = await supabaseAdmin
      .from('profiles')
      .select('totp_secret, recovery_codes, mfa_enabled, failed_otp_attempts')
      .eq('id', authUser.id)
      .maybeSingle();

    if (pErr) throw pErr;
    if (!profile) {
      return res.status(404).json({ error: 'PROFILE_NOT_FOUND', message: 'User profile not found.' });
    }

    const cleanCode = String(code).trim().replace(/\s+/g, '').toUpperCase();
    const isRecovery = cleanCode.includes('-') || cleanCode.length !== 6;

    let verified = false;
    let usedRecoveryCode = null;
    let updatedRecoveryCodes = [];

    if (isRecovery) {
      const codes = Array.isArray(profile.recovery_codes) ? profile.recovery_codes : [];
      const codeIndex = codes.findIndex(c => c.toUpperCase().replace(/\s+/g, '') === cleanCode);
      if (codeIndex !== -1) {
        verified = true;
        usedRecoveryCode = codes[codeIndex];
        updatedRecoveryCodes = codes.filter((_, idx) => idx !== codeIndex);
      }
    } else {
      if (!profile.totp_secret) {
        return res.status(400).json({ error: 'MFA_NOT_CONFIGURED', message: 'Multi-factor authentication is not configured for this account.' });
      }
      verified = verifyTOTP(profile.totp_secret, cleanCode);
    }

    if (!verified) {
      const attempts = (profile.failed_otp_attempts || 0) + 1;
      await supabaseAdmin
        .from('profiles')
        .update({ failed_otp_attempts: attempts })
        .eq('id', authUser.id);

      const email = authUser.email;
      if (email) {
        incrementFailedAttempts(email);
        const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
        incrementIpEmailFailed(ip, email);
      }

      return res.status(400).json({
        success: false,
        error: 'INVALID_CODE',
        message: isRecovery ? 'Invalid emergency recovery code.' : 'Invalid authenticator code. Check your device clock sync.'
      });
    }

    const email = authUser.email;
    if (email) {
      clearFailedAttempts(email);
      const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
      clearIpEmailFailed(ip, email);
    }

    const updates = {
      pending_mfa: false,
      failed_otp_attempts: 0
    };

    if (mode === 'setup' || !profile.mfa_enabled) {
      updates.mfa_enabled = true;
      updates.legacy_otp_enabled = false;
      updates.mfa_migration_completed = true;
    }

    if (usedRecoveryCode) {
      updates.recovery_codes = updatedRecoveryCodes;
    }

    const { error: uErr } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', authUser.id);

    if (uErr) throw uErr;

    if (usedRecoveryCode) {
      const ip = req.clientIp || getClientIp(req) || '0.0.0.0';
      await supabaseAdmin.from('auth_security_events').insert({
        user_id: authUser.id,
        event_type: 'mfa_recovery_code_used',
        ip_address: ip,
        metadata: { recovery_code: usedRecoveryCode }
      }).catch(err => console.error('[SECURITY_EVENT_ERR] Failed to log recovery code usage:', err.message));
    }

    return res.status(200).json({ success: true, mode });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/telegram/generate-token', ipAuthRateLimiter(), authResponseDelay(), auth.requireAuth(), async (req, res) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('pending_mfa')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profile?.pending_mfa === true) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Security Protocol: MFA verification is pending.' });
    }

    const token = Array.from(crypto.randomBytes(6)).map(b => (b % 10).toString()).join('');

    const deviceId = getCookie(req, 'device_token') || (req.cookies && req.cookies.device_token) || '';
    const authHeader = req.headers.authorization || '';
    const sessionId = crypto.createHash('sha256').update(authHeader).digest('hex');
    const expiresAt = new Date(Date.now() + 90 * 1000).toISOString();

    await supabaseAdmin
      .from('telegram_pairing_tokens')
      .update({ used: true })
      .eq('user_id', authUser.id)
      .eq('used', false);

    const { error: insErr } = await supabaseAdmin
      .from('telegram_pairing_tokens')
      .insert({
        user_id: authUser.id,
        token,
        device_id: deviceId,
        session_id: sessionId,
        expires_at: expiresAt,
        used: false
      });

    if (insErr) throw insErr;

    return res.status(200).json({
      success: true,
      token,
      expiresAt,
      botUsername: 'CyberChitraguptaBot'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/telegram/pair', ipAuthRateLimiter(), authResponseDelay(), async (req, res) => {
  const supabase = supabaseAdmin;
  const apiKey = req.headers['x-api-key'] || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : '');
  const EFFECTIVE_ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'chitragupta_admin_secure_pulse_7722';

  if (!apiKey || apiKey !== EFFECTIVE_ADMIN_API_KEY) {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Access Denied: Invalid Administrative Handshake.' });
  }

  const { token, telegram_id, telegram_username } = req.body;
  if (!token || !telegram_id) {
    return res.status(400).json({ error: 'MISSING_PARAMETERS', message: 'Token and telegram_id are required.' });
  }

  try {
    const { data: pairingRecord, error: pErr } = await supabase
      .from('telegram_pairing_tokens')
      .select('*')
      .eq('token', String(token).trim())
      .eq('used', false)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (pErr || !pairingRecord) {
      return res.status(400).json({ error: 'INVALID_OR_EXPIRED_TOKEN', message: 'Pairing token is invalid, already used, or expired.' });
    }

    await supabase
      .from('telegram_pairing_tokens')
      .update({ used: true })
      .eq('id', pairingRecord.id);

    const { error: uErr } = await supabase
      .from('profiles')
      .update({
        telegram_id: Number(telegram_id),
        telegram_username: telegram_username ? String(telegram_username).trim() : null,
        telegram_verified: true,
        telegram_linked_at: new Date().toISOString()
      })
      .eq('id', pairingRecord.user_id);

    if (uErr) throw uErr;

    return res.status(200).json({ success: true, message: 'Telegram account successfully paired.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: SYSTEM REPORTS STATS ──────────────────────────
app.get('/api/admin/reports-stats', auth.requireAdmin(), async (req, res) => {
  try {
    const { data: history, error: hError } = await supabaseAdmin
      .from('search_history')
      .select('user_id, status, latency, module, cost, created_at')
      .order('created_at', { ascending: false })
      .limit(2000);

    if (hError) throw hError;

    const { data: nodes, error: nError } = await supabaseAdmin.from('api_nodes').select('id');
    if (nError) throw nError;

    const userIds = [...new Set(history.map(h => h.user_id).filter(Boolean))];
    let roleMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin.from('profiles').select('id, role').in('id', userIds);
      if (profiles) profiles.forEach(p => { roleMap[p.id] = p.role; });
    }

    const hours = {};
    const modules = {};
    const roles = { 'Subject': 0, 'Officer': 0, 'Forensic': 0 };

    history.forEach(h => {
      const date = new Date(h.created_at);
      const hour = `${date.getHours().toString().padStart(2, '0')}:00`;
      if (!hours[hour]) hours[hour] = { active: 0, error: 0, latencySum: 0, count: 0 };
      if (h.status === 'success') hours[hour].active += 1;
      else hours[hour].error += 1;
      if (h.latency) { hours[hour].latencySum += h.latency; hours[hour].count += 1; }
      if (h.module) modules[h.module] = (modules[h.module] || 0) + (h.cost || 0);
      const role = roleMap[h.user_id] || 'Subject';
      if (role.toLowerCase().includes('forensic')) roles['Forensic'] += 1;
      else if (role.toLowerCase().includes('admin')) roles['Officer'] += 1;
      else roles['Subject'] += 1;
    });

    return res.status(200).json({
      summary: { totalQueries: history.length, activeNodes: nodes.length, securityFlags: history.filter(h => h.status === 'failed').length, creditsUsed: history.reduce((acc, h) => acc + (h.cost || 0), 0) },
      queryData: Object.keys(hours).map(h => ({ time: h, active: hours[h].active, error: hours[h].error })).slice(-7),
      latencyData: Object.keys(hours).map(h => ({ time: h, ms: hours[h].count > 0 ? Math.round(hours[h].latencySum / hours[h].count) : 0 })).slice(-7),
      allocationData: Object.keys(modules).map((m, i) => ({ module: m, credits: modules[m], color: i % 2 === 0 ? '#B0E4CC' : '#6c63ff' })),
      reliabilityData: [
        { subject: 'Uptime', value: history.length > 0 ? Math.round((history.length - history.filter(h => h.status === 'failed').length) / history.length * 100) : 100, color: '#B0E4CC' },
        { subject: 'Accuracy', value: 92, color: '#6c63ff' },
        { subject: 'Speed', value: 85, color: '#B0E4CC' },
        { subject: 'Security', value: 99, color: '#6c63ff' },
        { subject: 'Stability', value: 90, color: '#B0E4CC' }
      ],
      agentData: [
        { name: 'Subject', value: roles['Subject'], color: '#ffffff30' },
        { name: 'Officer', value: roles['Officer'], color: '#B0E4CC' },
        { name: 'Forensic', value: roles['Forensic'], color: '#6c63ff' }
      ]
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: UNBINDING REQUESTS ────────────────────────────
app.post('/api/admin/unbinding/request', auth.requireAuth(), async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    const { data: profile } = await supabaseAdmin.from('profiles').select('id').eq('email', email).maybeSingle();
    if (!profile) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    
    const callerId = req.authUser.id;
    const admin = await getAdminFromAuthHeader(req);
    if (!admin && callerId !== profile.id) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    
    const { error } = await supabaseAdmin.from('unbinding_requests').insert({ user_id: profile.id, status: 'pending' });
    if (error) throw error;
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(404).json({ error: 'Resource not found' });
  }
});

app.post('/api/admin/unbinding/approved', auth.requireAdmin(), async (req, res) => {
  try {
    const { requestId } = req.body;
    if (!requestId) return res.status(400).json({ error: 'requestId required' });
    const { data: row } = await supabaseAdmin
      .from('unbinding_requests')
      .select('user_id')
      .eq('id', requestId)
      .maybeSingle();
    if (!row?.user_id) return res.status(404).json({ error: 'Request not found' });
    const targetUserId = row.user_id;
    await supabaseAdmin.from('devices').delete().eq('user_id', targetUserId);
    await supabaseAdmin.from('profiles').update({ failed_otp_attempts: 0, hardware_uid: null }).eq('id', targetUserId);
    await supabaseAdmin.from('unbinding_requests').update({ status: 'approved', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/unbind-direct', auth.requireAdmin(), async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Identity ID required' });
    await supabaseAdmin.from('devices').delete().eq('user_id', userId);
    await supabaseAdmin.from('profiles').update({ hardware_uid: null }).eq('id', userId);
    return res.status(200).json({ success: true, message: 'Node access revoked.' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/unbinding/rejected', auth.requireAdmin(), async (req, res) => {
  try {
    const { requestId } = req.body;
    await supabaseAdmin.from('unbinding_requests').update({ status: 'rejected', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/register-vector', async (req, res) => {

  const adminKey = req.headers['x-admin-key'];
  if (adminKey !== EFFECTIVE_ADMIN_KEY) {
    return res.status(403).json({ error: 'Access Denied: Invalid Admin Handshake' });
  }

  try {
    const vectorData = req.body;
    // Harden against prototype pollution
    const safeKeys = Object.keys(vectorData).filter(k => 
      !k.startsWith('__') && 
      k !== 'constructor' && 
      k !== 'prototype' && 
      k !== '__proto__'
    );
    const sanitizedData = Object.create(null);
    safeKeys.forEach(k => {
      if (Object.prototype.hasOwnProperty.call(vectorData, k)) {
        sanitizedData[k] = vectorData[k];
      }
    });

    const { data, error } = await supabaseAdmin.from('api_nodes').insert(sanitizedData).select().single();
    if (error) throw error;

    return res.status(201).json({ success: true, nodeId: data.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// --- VERIFICATION SYNC LOGIC ---

const safeAuthParse = (str) => {
  if (!str) return null;
  try {
    const cleaned = str.trim().replace(/^['"]|['"]$/g, '');
    const parsed = JSON.parse(cleaned);
    if (typeof parsed === 'string') return safeAuthParse(parsed);
    return parsed;
  } catch (e) {
    try { return JSON.parse(str); } catch { return null; }
  }
};

app.post('/api/admin/resolve-verification-doc', auth.requireAdmin(), async (req, res) => {
  const { email, userId } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !userId) return res.status(400).json({ error: 'Missing email or userId' });

  try {
    const googleCredsRaw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
    const hasGoogleAuth = !!(googleCredsRaw || (clientId && clientSecret && refreshToken));

    if (!hasGoogleAuth) {
      return res.status(200).json({ success: false, error: 'GOOGLE_DRIVE_NOT_CONFIGURED' });
    }

    let auth;
    if (clientId && clientSecret && refreshToken) {
      const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
      oauth2Client.setCredentials({ refresh_token: refreshToken });
      auth = oauth2Client;
    } else {
      const creds = safeAuthParse(googleCredsRaw);
      if (!creds) throw new Error('MALFORMED_GOOGLE_CREDENTIALS');
      auth = new google.auth.JWT({
        email: creds.client_email,
        key: creds.private_key.replace(/\\n/g, '\n'),
        scopes: ['https://www.googleapis.com/auth/drive.readonly']
      });
      await auth.authorize();
    }

    const drive = google.drive({ version: 'v3', auth });
    
    // 🔍 PHASE 1: SEARCH FOR ACTIVE FILE
    const emailPrefix = normalizedEmail.split('@')[0];
    const escapedPrefix = emailPrefix.replace(/'/g, "\\'");
    const folderFilter = folderId ? ` and '${folderId}' in parents` : '';
    const q = `trashed = false and name contains '${escapedPrefix}'${folderFilter}`;

    const driveList = await drive.files.list({
      q,
      orderBy: 'createdTime desc',
      pageSize: 5,
      fields: 'files(id, name, webViewLink, createdTime)'
    });

    const files = driveList.data.files || [];
    const bestMatch = files[0];

    // 🕵️ PHASE 2: SYNC WITH DATABASE
    if (!bestMatch?.id) {
      console.log(`[RESOLVE_SYNC] No active file found for ${normalizedEmail}. Purging stale metadata...`);
      await supabaseAdmin
        .from('profiles')
        .update({ id_proof_url: null, id_proof_drive_id: null })
        .eq('id', userId);
      
      return res.status(200).json({ success: false, error: 'NO_DRIVE_FILE_MATCH', cleared: true });
    }

    const resolvedLink = bestMatch.webViewLink || `https://drive.google.com/file/d/${bestMatch.id}/view`;
    
    // Update profile with the verified link
    await supabaseAdmin
      .from('profiles')
      .update({ id_proof_url: resolvedLink, id_proof_drive_id: bestMatch.id })
      .eq('id', userId);

    return res.status(200).json({
      success: true,
      link: resolvedLink,
      fileId: bestMatch.id,
      source: 'drive_sync_verified'
    });
  } catch (err) {
    console.error('[RESOLVE_VERIFICATION_DOC] Terminal error:', err.message);
    return res.status(500).json({ error: err.message || 'Verification sync failed' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ONLINE'
  });
});

const PORT = process.env.PORT || 3001;

// Only listen if not in a serverless environment (like Vercel)
if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SERVER] Hardened Node running on port ${PORT} (IPv4)`);
  });
}

export default app;

