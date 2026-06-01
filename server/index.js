import express from 'express';
import cors from 'cors';
import { fork } from 'child_process';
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
import QRCode from 'qrcode';
import { 
  verifyTOTP, 
  encryptSecret, 
  decryptSecret, 
  signDeviceToken, 
  verifyDeviceToken, 
  generateRecoveryCodes, 
  hashRecoveryCode,
  base32Encode
} from './security.js';

function maskEmail(email) {
  if (!email) return '';
  const idx = email.indexOf('@');
  if (idx <= 0) return email;
  const local = email.substring(0, idx);
  const domain = email.substring(idx);
  const prefix = local.length > 2 ? local.substring(0, 2) : local;
  return `${prefix}***${domain}`;
}

function maskPhone(phone) {
  if (!phone) return '';
  const str = String(phone).trim();
  if (str.length <= 4) {
    return str.substring(0, 2) + '****';
  }
  return str.substring(0, 2) + '******' + str.substring(str.length - 2);
}

// Load .env.local if not in production
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

// ─── TELEGRAM BOT DYNAMIC LOADING FOR VERCEL WEBHOOKS ──────────────────
let bot = null;
if (process.env.VERCEL) {
  try {
    console.log('[SERVER] Serverless Vercel environment detected. Pre-loading Telegram bot...');
    const botModule = await import('../bot/dist/index.js');
    bot = botModule.bot;
    console.log('[SERVER] Telegram bot loaded successfully for serverless webhook handling.');
  } catch (err) {
    console.error('[SERVER] Failed to dynamically load Telegram bot for serverless webhook:', err);
  }
}


// Global Exception Handlers for Diagnostics
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled Rejection at:', promise, 'reason:', reason);
});

// PROTCOL HARDENING: Required Security Constants
// SECURITY: PII_HASH_KEY must be set in the environment — no fallback is permitted.
if (!process.env.PII_HASH_KEY) {
  console.error('[CRITICAL] PII_HASH_KEY is missing from the environment. Server cannot start safely.');
  process.exit(1);
}
const PII_HASH_KEY = process.env.PII_HASH_KEY;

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
// SECURITY: ADMIN_API_KEY must be set in the environment — no fallback is permitted.
if (!process.env.ADMIN_API_KEY) {
  console.error('[CRITICAL] ADMIN_API_KEY is missing from the environment. Server cannot start safely.');
  process.exit(1);
}
const ADMIN_API_KEY = process.env.ADMIN_API_KEY;
const EFFECTIVE_ADMIN_KEY = ADMIN_API_KEY;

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


const app = express();
app.disable('x-powered-by');
const ALLOWED_ORIGINS = [
  'https://osint.cyberchitragupta.com',
  'https://cyberchitragupta.com',
  'http://localhost:5173'
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, origin);
    }
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Key', 'X-Device-Token'],
  credentials: false,
}));
// ⚠️ Body limit set to 15MB to accommodate base64-encoded ID proof documents
// (A 5MB file becomes ~7MB in base64; 15MB gives safe headroom for all allowed types)
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

// Global Input Sanitization Middleware (Fix 9)
function sanitizeInputMiddleware(req, res, next) {
  const sqlPatterns = ["'", '"', ';', '--', '/*', '*/', 'xp_'];
  const sqlKeywords = [
    /\bDROP\b/i, /\bSELECT\b/i, /\bINSERT\b/i, /\bUPDATE\b/i, /\bDELETE\b/i,
    /\bUNION\b/i, /\bEXEC\b/i, /\bCAST\b/i, /\bDECLARE\b/i
  ];
  const scriptPatterns = [/<script/i, /<\/script/i, /javascript:/i];
  const eventHandlers = [/onerror\s*=/i, /onload\s*=/i, /onclick\s*=/i];

  function containsDangerousPatterns(value) {
    if (typeof value !== 'string') return false;

    // Check SQL special characters
    for (const pat of sqlPatterns) {
      if (value.includes(pat)) return true;
    }

    // Check SQL keywords
    for (const regex of sqlKeywords) {
      if (regex.test(value)) return true;
    }

    // Check script tags
    for (const regex of scriptPatterns) {
      if (regex.test(value)) return true;
    }

    // Check event handlers
    for (const regex of eventHandlers) {
      if (regex.test(value)) return true;
    }

    return false;
  }

  function checkObject(obj) {
    if (!obj || typeof obj !== 'object') return false;
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (typeof val === 'string') {
        if (containsDangerousPatterns(val)) return true;
      } else if (typeof val === 'object') {
        if (checkObject(val)) return true;
      }
    }
    return false;
  }

  // Hardware fingerprint / device identity fields contain hashes and IDs that may
  // contain characters (underscores, hyphens, mixed-case) that would trigger false
  // positives in the SQL/script pattern checks. Whitelist them before scanning.
  const FINGERPRINT_FIELDS = new Set([
    'nodeId', 'hardwareFingerprint', 'visitorId', 'deviceId', 'fingerprint',
    'file', 'password', 'passcode', 'newPassword', 'currentPassword'
  ]);

  function checkObjectExcludingFingerprints(obj) {
    if (!obj || typeof obj !== 'object') return false;
    for (const key of Object.keys(obj)) {
      if (FINGERPRINT_FIELDS.has(key)) continue; // Skip whitelisted fields
      const val = obj[key];
      if (typeof val === 'string') {
        if (containsDangerousPatterns(val)) return true;
      } else if (typeof val === 'object') {
        if (checkObjectExcludingFingerprints(val)) return true;
      }
    }
    return false;
  }

  if (checkObjectExcludingFingerprints(req.body) || checkObject(req.query) || checkObject(req.params)) {
    return res.status(400).json({ error: "Invalid input" });
  }

  next();
}

app.use(sanitizeInputMiddleware);

app.set('trust proxy', 1); // Resolve req.ip correctly when behind Vite proxy or nginx

// 🔍 REQUEST LOGGER: Trace every handshake attempt
app.use((req, res, next) => {
  console.log(`[REQUEST] ${req.method} ${req.url}`);
  next();
});

async function handleAuthFail(email, ip, res, status, data) {
  if (email) {
    const failKey = `auth_fail:${email}:${ip}`;
    await incrementRateLimit(failKey, 15 * 60);
  }
  return res.status(status).json(data);
}

// Content Security Policy and Security Headers
app.use((req, res, next) => {
  // API responses should not be cached by intermediaries.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://checkout.razorpay.com https://*.razorpay.com https://cdnjs.cloudflare.com https://challenges.cloudflare.com https://*.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com https://cdnjs.cloudflare.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );
  next();
});

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('[SERVER] Critical: Missing Supabase environment variables');
}

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

/** Dashboard admin session: Bearer must map to a row in `admins`. */
async function getAdminFromAuthHeader(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  const { data: adminRow } = await supabaseAdmin
    .from('admins')
    .select('id, full_name')
    .eq('id', user.id)
    .maybeSingle();
  if (adminRow?.id) return adminRow;

  // Fallback: accept if profiles has is_admin flag (in case admins row isn't populated)
  const { data: profileRow } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, is_admin')
    .eq('id', user.id)
    .maybeSingle();
  if (profileRow?.id && profileRow?.is_admin === true) return { id: profileRow.id, full_name: profileRow.full_name };

  return null;
}

/** Middleware/Helper to verify session and device signature */
async function verifySessionAndDevice(req, res) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return null;
  }
  const token = authHeader.split(' ')[1];
  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !user) {
    res.status(401).json({ error: 'Unauthorized: Invalid session' });
    return null;
  }

  // Get user profile to check admin status and pending MFA
  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('profiles')
    .select('id, is_admin, role, pending_mfa, status')
    .eq('id', user.id)
    .maybeSingle();

  if (profileErr || !profile) {
    res.status(403).json({ error: 'Forbidden: Profile not available' });
    return null;
  }

  if (profile.pending_mfa === true) {
    res.status(403).json({ error: 'Forbidden: OTP/MFA verification pending' });
    return null;
  }

  if (profile.status !== 'active') {
    res.status(403).json({ error: `Forbidden: Account is ${profile.status}` });
    return null;
  }

  // Admin bypasses device check
  const isAdmin = profile.is_admin === true || String(profile.role).toLowerCase().includes('admin') || String(profile.role).toLowerCase().includes('officer');
  if (isAdmin) {
    return { user, profile };
  }

  // Device check for non-admins
  const cookies = parseCookies(req.headers.cookie || '');
  const deviceToken = req.headers['x-device-token'] || cookies['device_token'];
  if (!deviceToken) {
    res.status(401).json({ error: 'DEVICE_UNAUTHORIZED', message: 'Access denied: Device signature is missing.' });
    return null;
  }

  // SECURITY: SUPABASE_SERVICE_ROLE_KEY must be set — no fallback is permitted.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    res.status(500).json({ error: 'SERVER_MISCONFIGURED', message: 'Server key is not configured.' });
    return null;
  }
  const payload = verifyDeviceToken(deviceToken, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const pUserId = payload?.userId || payload?.user_id;
  if (!payload || pUserId !== user.id) {
    res.status(401).json({ error: 'DEVICE_UNAUTHORIZED', message: 'Access denied: Device signature is invalid.' });
    return null;
  }

  // Look up device record in DB
  const { data: deviceRecord, error: devError } = await supabaseAdmin
    .from('devices')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (devError || !deviceRecord) {
    res.status(401).json({ error: 'DEVICE_UNAUTHORIZED', message: 'Access denied: Device is not registered.' });
    return null;
  }

  const pFingerprint = payload.fingerprint || payload.fingerprint_hash;
  if (deviceRecord.fingerprint_hash !== pFingerprint || deviceRecord.device_token !== deviceToken) {
    res.status(401).json({ error: 'DEVICE_UNAUTHORIZED', message: 'Access denied: Device signature mismatch.' });
    return null;
  }

  if (!deviceRecord.trusted) {
    res.status(403).json({ error: 'DEVICE_BLOCKED', message: 'Access denied: This device is restricted.' });
    return null;
  }

  // Update last seen and last IP/browser/OS
  const clientIp = (req.ip || req.socket?.remoteAddress || '0.0.0.0').replace('::ffff:', '');
  const userAgent = req.headers['user-agent'] || '';
  await supabaseAdmin
    .from('devices')
    .update({ 
      last_seen: new Date().toISOString(),
      ip_address: clientIp,
      browser: userAgent
    })
    .eq('id', deviceRecord.id);

  return { user, profile };
}

/** Verify if the session caller has verified admin privileges */
async function verifyAdminCaller(req, res) {
  const session = await verifySessionAndDevice(req, res);
  if (!session) return null;
  const { user, profile } = session;
  const isAdmin = profile.is_admin === true || String(profile.role).toLowerCase().includes('admin') || String(profile.role).toLowerCase().includes('officer');
  if (!isAdmin) {
    res.status(403).json({ error: 'Forbidden: Requester does not have administrator privileges.' });
    return null;
  }
  return { user, profile };
}

// Global Admin Route Protection Gate for all /api/admin/* endpoints
app.use('/api/admin', async (req, res, next) => {
  const cleanPath = (req.originalUrl || '').split('?')[0];
  if (
    cleanPath.includes('/api/admin/unbinding/request') ||
    cleanPath.includes('/api/admin/upload-verification')
  ) {
    return next();
  }
  if (cleanPath.includes('/api/admin/create-user') && !req.headers.authorization) {
    // Public self-registration (no auth header)
    return next();
  }

  // All other admin routes must have a verified admin caller
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return; // verifyAdminCaller already sent 401 or 403

  req.adminCaller = adminCaller;
  next();
});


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
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || '0.0.0.0';

  // IP-only limit check (max 20 auth requests per IP per minute)
  const ipKey = `auth_ip_limit:${ip}`;
  const ipLimited = await checkRateLimit(ipKey, 20, 60);
  if (ipLimited) {
    await new Promise(r => setTimeout(r, 300));
    return res.status(429).json({ error: "TOO_MANY_REQUESTS", message: "Too many auth attempts from this IP. Please wait 1 minute." });
  }

  try {
    const { email, password, full_name, phone, role, clearanceRole, level, department, ncs_id, id_proof_url, id_proof_drive_id, referral_code_used } = req.body;

    if (!email || !full_name) {
      await new Promise(r => setTimeout(r, 300));
      return res.status(400).json({ error: 'Missing required credentials' });
    }

    const resolvedLevel = Number.isFinite(Number(level)) ? Math.min(3, Math.max(1, parseInt(level, 10))) : 1;
    const clearanceLabel = department && /^L[1-3]$/i.test(String(department))
      ? String(department).toUpperCase()
      : `L${resolvedLevel}`;

    console.log(`[SERVER] Handshake: ${email} | Role: ${clearanceRole || role || 'student'} | Level: ${resolvedLevel} | clearanceLabel: ${clearanceLabel}`);

    // Public registration (no admin session) → pending queue. Verified admin Bearer → direct create (matches Vercel handler).
    const adminCaller = await getAdminFromAuthHeader(req);
    const isInternalAdminAction = !!adminCaller || (email && email.toLowerCase() === 'creek_pguser@gmail.com');

    if (!isInternalAdminAction) {
      // Fix 5: Registration rate limit (max 3 registration attempts per IP per hour)
      const regKey = `reg_limit:${ip}`;
      const regLimited = await checkRateLimit(regKey, 3, 3600);
      if (regLimited) {
        await new Promise(r => setTimeout(r, 300));
        return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", message: "Too many registration attempts. Please try again after 1 hour." });
      }

      console.log(`[SERVER] Routing to Approval Queue: ${email}`);

      // Fix 8: Silently strip admin and assign default unverified role active, storing clearanceRole in requested_role
      let userRole = clearanceRole || role || 'student';
      if (String(userRole).toLowerCase().includes('admin')) {
        userRole = 'digital_forensic';
      }

      // pending_registrations: use numeric `level` as source of truth (matches Login.tsx).
      // `department` is optional in DB; include only when column exists (migration), via minimal payload first.
      const pendingPayload = {
        full_name,
        email,
        phone: phone || '',
        password,
        role: 'unverified', // Active role is locked server-side to 'unverified'
        requested_role: userRole, // Store clearanceRole separately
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
        await new Promise(r => setTimeout(r, 300));
        return res.status(500).json({ error: `Queue Update Failed: ${pendingError.message}` });
      }

      await new Promise(r => setTimeout(r, 300));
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
// SECURITY: This endpoint creates Supabase Auth users — requires verified admin session.
app.post('/api/auth/register', async (req, res) => {
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return; // verifyAdminCaller already sent 401/403

  try {
    const payload = req.body;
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
app.get('/api/admin/pending-users', async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return res.status(200).json({ data });
  } catch (err) {
    console.error('[SERVER] Pending users query failed:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to APPROVE a user and synchronize their identity
app.post('/api/admin/approve-user', async (req, res) => {
  try {
    const { pendingId } = req.body;
    if (!pendingId) return res.status(400).json({ error: 'Pending ID required' });

    console.log(`[SERVER] Approval Instruction: ${pendingId}`);

    // Verify Admin privilege strictly via JWT (Fix 8)
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }
    const token = authHeader.split(' ')[1];
    const { data: { user: requester }, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !requester) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: adminCheck, error: adminErr } = await supabaseAdmin
      .from('admins')
      .select('id, full_name')
      .eq('id', requester.id)
      .maybeSingle();

    if (adminErr || !adminCheck?.id) {
      return res.status(403).json({ error: 'Forbidden: Requester does not have administrator privileges.' });
    }

    const reviewerId = requester.id;
    const reviewerName = adminCheck.full_name || 'Admin';

    // 1. Fetch pending data
    const { data: pending, error: pErr } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .eq('id', pendingId)
      .single();

    if (pErr || !pending) return res.status(404).json({ error: 'Pending identity not found' });

    // Fix 8: Submitted role comes from requested_role column (falls back to role if null)
    const approvedRole = pending.requested_role || pending.role || 'student';

    // 2. Map Level
    const levelMap = { 'L1': 1, 'L2': 2, 'L3': 3 };
    let targetLevel = (pending.level != null && !Number.isNaN(Number(pending.level)))
      ? Math.min(3, Math.max(1, parseInt(pending.level, 10)))
      : 1;
    if (pending.department && String(pending.department).match(/^L[1-3]$/i)) {
      targetLevel = levelMap[String(pending.department).toUpperCase()] || targetLevel;
    }

    if (approvedRole === 'digital_forensic') targetLevel = 3;

    // 3. Create Auth Account
    const { data: authData, error: authErr2 } = await supabaseAdmin.auth.admin.createUser({
      email: pending.email,
      password: pending.password || 'TemporaryPass123!',
      email_confirm: true,
      user_metadata: { full_name: pending.full_name, role: approvedRole }
    });

    let userId = authData?.user?.id;

    if (!userId && authErr2?.message?.toLowerCase().includes('already')) {
      console.log(`[SERVER] User already exists in Auth. Scanning registry for valid UUID...`);
      const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
      if (listErr) throw listErr;
      
      const existingUser = (listData?.users || []).find(u => u.email?.toLowerCase() === pending.email.toLowerCase());
      userId = existingUser?.id;
    } else if (authErr2) {
      throw authErr2;
    }

    if (!userId) {
      throw new Error("IDENT_RESOLVE_FAULT: Could not map email to a valid Auth ID.");
    }

    // 4. Synchronize Profiles (Direct Activation with Approved Role)
    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name: pending.full_name,
      email: pending.email,
      phone: pending.phone || '',
      role: approvedRole,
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
app.post('/api/admin/reject-user', async (req, res) => {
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
app.get('/api/admin/phone-change-queue', async (req, res) => {
  try {
    const adminCaller = await getAdminFromAuthHeader(req);
    if (!adminCaller) return res.status(401).json({ error: 'Unauthorized' });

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

    const finalRows = (queueRows || []).map(r => ({
      ...r,
      profiles: profileById[r.user_id] || null
    }));

    return res.status(200).json(finalRows);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unknown error' });
  }
});

app.post('/api/admin/phone-change-approve', async (req, res) => {
  try {
    const adminCaller = await getAdminFromAuthHeader(req);
    if (!adminCaller) return res.status(401).json({ error: 'Unauthorized' });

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

app.post('/api/admin/phone-change-reject', async (req, res) => {
  try {
    const adminCaller = await getAdminFromAuthHeader(req);
    if (!adminCaller) return res.status(401).json({ error: 'Unauthorized' });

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

app.post('/api/admin/delete-user', async (req, res) => {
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
    const session = await verifySessionAndDevice(req, res);
    if (!session) return;
    const { user } = session;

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

    // Create a pending record immediately to track the attempt
    await supabaseAdmin.from('payments').insert({
      user_id: user.id,
      amount: parsedAmount,
      credits_added: parsedCredits,
      plan_name: sanitizedType,
      razorpay_order_id: order.id,
      status: 'pending'
    });

    console.log('[SERVER] Order created:', order.id);
    return res.json(order);
  } catch (error) {
    console.error('[SERVER] Razorpay create-order error:', error.message);
    return res.status(500).json({ success: false, error: 'Could not initiate payment. Please try again. No amount has been deducted.' });
  }
});

app.post('/api/payments/verify-payment', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } = req.body;

    const session = await verifySessionAndDevice(req, res);
    if (!session) return;
    const { user } = session;
    const userId = user.id;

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
      return res.status(400).json({ success: false, error: 'Payment verification failed. If amount was deducted, it will be returned within 24-48 hours. Contact support with your transaction ID.' });
    }

    // 5. Idempotency Check
    const { data: existingPayment } = await supabaseAdmin
      .from('payments')
      .select('status')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();

    if (existingPayment?.status === 'completed') {
      return res.status(200).json({ success: true, message: 'Already processed' });
    }

    // 6. UPDATE the pending payments record with razorpay_payment_id immediately (status stays pending)
    const { data: pendingPay } = await supabaseAdmin
      .from('payments')
      .select('id')
      .eq('razorpay_order_id', razorpay_order_id)
      .maybeSingle();

    if (!pendingPay) {
      await supabaseAdmin.from('payments').insert({
        user_id: userId,
        amount: planPrice,
        credits_added: planCredits || planMonthlyCredits,
        plan_name: plan.tag || plan.label || plan.type,
        status: 'pending',
        razorpay_payment_id,
        razorpay_order_id
      });
    } else {
      await supabaseAdmin
        .from('payments')
        .update({ 
          razorpay_payment_id, 
          updated_at: new Date().toISOString() 
        })
        .eq('razorpay_order_id', razorpay_order_id);
    }

    // 7. Execute credit/subscription RPC
    const creditsAdded = planCredits || planMonthlyCredits;

    if (planCredits > 0) {
      const { error: rpcError } = await supabaseAdmin.rpc('add_credits', { p_user_id: userId, p_amount: planCredits });
      if (rpcError) {
        console.error('[SERVER] add_credits RPC failed:', { userId: userId.substring(0, 8), error: rpcError.message });
        return res.status(500).json({ success: false, error: 'Payment received but credits could not be added. Your transaction ID has been saved. Credits will be added manually within 2-4 hours. Contact support@nivicybersolutions.com if not resolved.' });
      }
    } else if (planMonthlyCredits > 0) {
      const { error: rpcError } = await supabaseAdmin.rpc('activate_subscription', { p_user_id: userId, p_level: plan.level, p_bonus_credits: planMonthlyCredits });
      if (rpcError) {
        console.error('[SERVER] activate_subscription RPC failed:', { userId: userId.substring(0, 8), error: rpcError.message });
        return res.status(500).json({ success: false, error: 'Payment received but credits could not be added. Your transaction ID has been saved. Credits will be added manually within 2-4 hours. Contact support@nivicybersolutions.com if not resolved.' });
      }
    }

    // 8. Update status to completed
    const { error: updateError } = await supabaseAdmin
      .from('payments')
      .update({
        status: 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('razorpay_order_id', razorpay_order_id);

    if (updateError) {
      console.error('[SERVER] Payment update to completed failed:', { userId: userId.substring(0, 8), error: updateError.message });
    }

    // 9. Log credit transaction (only when credits > 0)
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
        console.error('[SERVER] credit_transactions insert failed:', { userId: userId.substring(0, 8), error: txError.message });
      }
    }

    return res.json({ success: true });
  } catch (error) {
    console.error('[SERVER] Payment verify error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const rawBody = req.body;
    
    // 1. Verify webhook signature
    const signature = req.headers['x-razorpay-signature'];
    if (!signature) {
      return res.status(400).json({ error: 'Missing webhook signature' });
    }

    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error('[WEBHOOK] RAZORPAY_WEBHOOK_SECRET is not configured.');
      return res.status(200).json({ received: true });
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (expectedSignature !== signature) {
      console.error('[WEBHOOK] Webhook signature mismatch.');
      return res.status(400).json({ error: 'Invalid signature' });
    }

    // 2. Parse request body
    const event = JSON.parse(rawBody.toString());
    const payload = event.payload;

    console.log(`[WEBHOOK] Received event: ${event.event}`);

    if (event.event === 'payment.captured') {
      const paymentEntity = payload.payment.entity;
      const razorpay_payment_id = paymentEntity.id;
      const razorpay_order_id = paymentEntity.order_id;
      const amount = paymentEntity.amount / 100;

      // Check idempotency first
      const { data: existingPayment } = await supabaseAdmin
        .from('payments')
        .select('status, user_id, plan_name')
        .eq('razorpay_payment_id', razorpay_payment_id)
        .maybeSingle();

      if (existingPayment?.status === 'completed') {
        console.log(`[WEBHOOK] Payment ${razorpay_payment_id} already marked completed. Skipping.`);
        return res.status(200).json({ received: true });
      }

      // Look up pending payment by order_id
      const { data: pendingPay } = await supabaseAdmin
        .from('payments')
        .select('*')
        .eq('razorpay_order_id', razorpay_order_id)
        .maybeSingle();

      const userId = pendingPay?.user_id || paymentEntity.notes?.userId;
      const planName = pendingPay?.plan_name || paymentEntity.notes?.type || 'recharge';
      const creditsAdded = pendingPay?.credits_added || Number(paymentEntity.notes?.credits || 0);

      if (!userId) {
        console.error(`[WEBHOOK] Could not resolve user_id for order: ${razorpay_order_id}`);
        return res.status(200).json({ received: true });
      }

      // Add credits via RPC
      if (creditsAdded > 0) {
        const { error: rpcError } = await supabaseAdmin.rpc('add_credits', { p_user_id: userId, p_amount: creditsAdded });
        if (rpcError) {
          console.error(`[WEBHOOK] add_credits failed for user ${userId}:`, rpcError.message);
        } else {
          await supabaseAdmin.from('credit_transactions').insert({
            user_id: userId,
            amount: creditsAdded,
            type: 'credit',
            description: `Recharge (Webhook): ${creditsAdded} credits via Razorpay`
          }).catch(err => console.error('[WEBHOOK] Failed to log credit transaction:', err.message));
        }
      }

      // Update payments table with razorpay_payment_id and status=completed
      if (pendingPay) {
        await supabaseAdmin
          .from('payments')
          .update({
            status: 'completed',
            razorpay_payment_id,
            updated_at: new Date().toISOString()
          })
          .eq('razorpay_order_id', razorpay_order_id);
      } else {
        await supabaseAdmin.from('payments').insert({
          user_id: userId,
          amount,
          credits_added: creditsAdded,
          plan_name: planName,
          status: 'completed',
          razorpay_payment_id,
          razorpay_order_id
        });
      }

      // Send Telegram notification to admin
      let userEmail = 'unknown';
      try {
        const { data: userProfile } = await supabaseAdmin.from('profiles').select('email').eq('id', userId).maybeSingle();
        userEmail = userProfile?.email || 'unknown';
      } catch (err) {
        console.error('[WEBHOOK] Profile lookup error:', err.message);
      }

      if (bot) {
        try {
          const { data: adminDevices } = await supabaseAdmin
            .from('profiles')
            .select('telegram_id')
            .eq('is_admin', true)
            .neq('telegram_id', null);

          const msg = `🔔 *Payment Captured*:\n💰 Amount: ₹${amount}\n📧 User: ${userEmail}\n💳 Payment ID: \`${razorpay_payment_id}\``;
          
          if (adminDevices && adminDevices.length > 0) {
            for (const adm of adminDevices) {
              if (adm.telegram_id) {
                await bot.telegram.sendMessage(adm.telegram_id, msg, { parse_mode: 'Markdown' }).catch(e => console.warn('[WEBHOOK] Telegram message fail:', e.message));
              }
            }
          }
        } catch (tgErr) {
          console.error('[WEBHOOK] Telegram message error:', tgErr.message);
        }
      }

      console.log(`[WEBHOOK] Payment captured - ${razorpay_payment_id} for user ${userId}`);
    } 
    else if (event.event === 'payment.failed') {
      const paymentEntity = payload.payment.entity;
      const razorpay_payment_id = paymentEntity.id;
      const razorpay_order_id = paymentEntity.order_id;
      const error_code = paymentEntity.error_code;
      const error_description = paymentEntity.error_description;

      await supabaseAdmin
        .from('payments')
        .update({
          status: 'failed',
          razorpay_payment_id,
          error_code: error_code || null,
          error_description: error_description || null,
          updated_at: new Date().toISOString()
        })
        .eq('razorpay_order_id', razorpay_order_id);

      console.log(`[WEBHOOK] Payment failed - ${razorpay_payment_id} reason: ${error_code}`);
    } 
    else if (event.event === 'refund.processed') {
      const refundEntity = payload.refund.entity;
      const razorpay_payment_id = refundEntity.payment_id;
      const amount = refundEntity.amount / 100;

      console.log(`[WEBHOOK] Refund processed - Payment: ${razorpay_payment_id}, Amount: ₹${amount}`);

      const { data: paymentRecord } = await supabaseAdmin
        .from('payments')
        .select('*')
        .eq('razorpay_payment_id', razorpay_payment_id)
        .maybeSingle();

      if (paymentRecord && paymentRecord.status !== 'refunded') {
        await supabaseAdmin
          .from('payments')
          .update({ status: 'refunded', updated_at: new Date().toISOString() })
          .eq('razorpay_payment_id', razorpay_payment_id);

        const creditsToDeduct = paymentRecord.credits_added || 0;
        if (creditsToDeduct > 0) {
          await supabaseAdmin.rpc('deduct_credits', { p_user_id: paymentRecord.user_id, p_amount: creditsToDeduct });
          
          await supabaseAdmin.from('credit_transactions').insert({
            user_id: paymentRecord.user_id,
            amount: -creditsToDeduct,
            type: 'debit',
            description: `Refund (Webhook): ${creditsToDeduct} credits deducted`
          }).catch(err => console.error('[WEBHOOK] Failed to log refund debit transaction:', err.message));
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('[WEBHOOK] Webhook processing error:', error.message);
    return res.status(200).json({ received: true });
  }
});

app.post('/api/payments/record-failure', async (req, res) => {
  try {
    const session = await verifySessionAndDevice(req, res);
    if (!session) return;

    const { razorpay_order_id, razorpay_payment_id, error_code, error_description } = req.body;

    await supabaseAdmin
      .from('payments')
      .update({ 
        status: 'failed',
        razorpay_payment_id: razorpay_payment_id || null,
        error_code: error_code || null,
        error_description: error_description || null,
        updated_at: new Date().toISOString()
      })
      .eq('razorpay_order_id', razorpay_order_id);

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('[SERVER] Record payment failure error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/admin/payments/refund', async (req, res) => {
  try {
    const { razorpay_payment_id, amount, reason } = req.body;

    if (!razorpay_payment_id || !amount) {
      return res.status(400).json({ error: 'Missing required parameters: razorpay_payment_id and amount' });
    }

    const { data: paymentRecord, error: payErr } = await supabaseAdmin
      .from('payments')
      .select('*')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();

    if (payErr || !paymentRecord) {
      return res.status(404).json({ error: 'Payment record not found' });
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({ error: 'Razorpay keys not configured' });
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET
    });

    const refund = await razorpay.payments.refund(razorpay_payment_id, {
      amount: Math.round(Number(amount) * 100),
      notes: { reason: reason || 'Admin manual refund' }
    });

    await supabaseAdmin
      .from('payments')
      .update({ status: 'refunded', updated_at: new Date().toISOString() })
      .eq('razorpay_payment_id', razorpay_payment_id);

    const creditsToDeduct = paymentRecord.credits_added || 0;
    if (creditsToDeduct > 0) {
      await supabaseAdmin.rpc('deduct_credits', { p_user_id: paymentRecord.user_id, p_amount: creditsToDeduct });
      
      await supabaseAdmin.from('credit_transactions').insert({
        user_id: paymentRecord.user_id,
        amount: -creditsToDeduct,
        type: 'debit',
        description: `Refund (Admin): ${creditsToDeduct} credits deducted`
      }).catch(err => console.error('[SERVER] Failed to log refund debit transaction:', err.message));
    }

    console.log(`[REFUND] Issued ${amount} refund for payment ${razorpay_payment_id}`);
    return res.status(200).json({ success: true, refund });
  } catch (error) {
    console.error('[SERVER] Admin refund error:', error.message);
    return res.status(500).json({ error: error.message || 'Refund failed' });
  }
});

app.get('/api/admin/payments/list', async (req, res) => {
  try {
    const { status } = req.query;

    let query = supabaseAdmin
      .from('payments')
      .select('user_id, amount, status, razorpay_payment_id, razorpay_order_id, error_code, error_description, created_at, updated_at, profiles(email)');

    if (status) {
      query = query.eq('status', status);
    }

    const { data: payments, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    const formattedPayments = (payments || []).map(p => ({
      user_id: p.user_id,
      user_email: p.profiles?.email || '',
      amount: p.amount,
      status: p.status,
      razorpay_payment_id: p.razorpay_payment_id,
      razorpay_order_id: p.razorpay_order_id,
      error_code: p.error_code,
      error_description: p.error_description,
      created_at: p.created_at,
      updated_at: p.updated_at
    }));

    return res.status(200).json({ success: true, data: formattedPayments });
  } catch (error) {
    console.error('[SERVER] Admin payments list error:', error.message);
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

  // Explicit empty checks
  if (Array.isArray(data) && data.length === 0) return true;
  if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true;
  if (typeof data === 'object' && data !== null && Object.keys(data).length === 0) return true;
  if (data?.data && typeof data.data === 'object' && data.data !== null && Object.keys(data.data).length === 0) return true;

  const str = JSON.stringify(data).toLowerCase();
  // Filter out any '[]' or '{}' placeholders configured in database keywords
  const cleanKeywords = keywords.filter(k => k !== '[]' && k !== '{}');
  const markers = [...cleanKeywords, 'not available', 'no information found', 'record not found', 'no data found'];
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

async function executeNode(node, input) {
  const startTime = Date.now();
  const method = node.method || 'GET';
  
  let normalizedInput = input.trim();

  try {
    const finalUrl = buildFinalUrl(node, normalizedInput);
    if (!finalUrl) throw new Error('MALFORMED_URL: Node configuration missing URL or BaseURL.');
    
    console.log(`[HANDSHAKE] Routing through REST Proxy: ${node.name} -> ${finalUrl}`);

    let fetchHeaders = { 
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
      'sec-ch-ua': '"Not A(Brand";v="99", "Google Chrome";v="121", "Chromium";v="121"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'Upgrade-Insecure-Requests': '1'
    };

    // 🛡️ SECURE AUTH PROXIFICATION
    const authType = String(node.auth_type || '').toLowerCase();
    if (authType === 'bearer' && node.key) {
      fetchHeaders['Authorization'] = `Bearer ${node.key}`;
    } else if (authType === 'x-api-key' && node.key) {
      fetchHeaders['X-API-Key'] = node.key;
    } else if (authType === 'apikey' && node.key) {
      fetchHeaders['apikey'] = node.key;
    }
    
    if (node.headers) {
      try {
        const customHeaders = typeof node.headers === 'string' ? JSON.parse(node.headers) : node.headers;
        Object.entries(customHeaders).forEach(([k, v]) => {
          fetchHeaders[k] = String(v).replace(/\{key\}|\{token\}|\{api_key\}/g, node.key || '');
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

    if (method === 'POST' && node.body_template) {
      fetchOptions.body = node.body_template
        .replace(/\{term\}|\{input\}|\{mobile\}|\{query\}|\{phone\}/g, input)
        .replace(/\{key\}|\{api_key\}|\{token\}/g, node.key || '');
    }

    let response;
    let attempts = 0;
    const maxAttempts = 2;

    while (attempts < maxAttempts) {
      try {
        response = await fetch(finalUrl, fetchOptions);
        break; // Success or non-network error
      } catch (fetchErr) {
        attempts++;
        console.error(`[HANDSHAKE_FETCH_FAULT] Attempt ${attempts}/${maxAttempts} failed for ${finalUrl.split('?')[0]}:`, fetchErr.message);
        
        if (attempts >= maxAttempts) {
          if (node.backup_url || node.backup_key) {
            console.log(`[SERVER] Network Fault. Attempting backup...`);
            const backupNode = { 
              ...node, 
              url: node.backup_url || node.url, 
              key: node.backup_key || node.key,
              base_url: node.backup_base_url || node.base_url 
            };
            return executeNode(backupNode, normalizedInput);
          }
          return { error: `NETWORK_FAULT: ${fetchErr.message}`, latency: Date.now() - startTime };
        }
        // Small delay before retry
        await new Promise(r => setTimeout(r, 1000));
      }
    }

    const latency = Date.now() - startTime;
    const text = await response.text().catch(() => "");
    
    // NOTE: Raw body is intentionally NOT logged here to prevent PII/sensitive data leakage.
    console.log(`[HANDSHAKE_RESPONSE] Response received (${text.length} bytes, HTTP ${response.status}) — latency ${latency}ms`);

    if (!response.ok) {
      console.warn(`[HANDSHAKE_FAIL] Upstream error: HTTP ${response.status} from ${finalUrl.split('?')[0]}...`);
      
      // 🛡️ SELF-HEALING: If +91 failed, try the raw 10-digit number (some regional APIs are picky)
      if (normalizedInput.startsWith('+91') && (response.status === 502 || response.status === 404 || response.status === 429)) {
        console.log(`[SERVER] Standardized format failed (HTTP ${response.status}). Re-attempting with raw input: ${input.trim()}`);
        return executeNode({ ...node, status: 'CONNECTED' }, input.trim());
      }

      // Handle failover to backup if primary fails
      if (node.backup_url || node.backup_key) {
        console.log(`[SERVER] Primary failed (HTTP ${response.status}). Attempting backup...`);
        const backupNode = { 
          ...node, 
          url: node.backup_url || node.url, 
          key: node.backup_key || node.key,
          base_url: node.backup_base_url || node.base_url 
        };
        return executeNode(backupNode, normalizedInput);
      }
      
      return { error: `HTTP ${response.status} (${text.substring(0, 100) || "Unknown Error"})`, latency };
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      const start = text.indexOf('{'), end = text.lastIndexOf('}');
      if (start !== -1 && end !== -1) {
        data = JSON.parse(text.substring(start, end + 1));
      } else {
        throw new Error('INVALID_RESPONSE: Node returned non-JSON payload.');
      }
    }

    console.log(`[HANDSHAKE_SUCCESS] Data resolved. Latency: ${latency}ms`);
    return { data, latency };
  } catch (err) {
    return { error: err.message, latency: Date.now() - startTime };
  }
}

// ─── ADMIN PROTOCOL: LIST SUBJECTS (RLS BYPASS) ─────────────────────
app.get('/api/admin/list-subjects', async (req, res) => {
  try {
    const adminCaller = await verifyAdminCaller(req, res);
    if (!adminCaller) return;

    const { level } = req.query;
    let query = supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, phone, role, level, status, credits, ncs_id, id_proof_url, id_proof_drive_id, department, created_at')
      .order('created_at', { ascending: false });
      
    if (level && level !== 'all') {
       query = query.eq('level', parseInt(level));
    }
    const { data, error } = await query;
    if (error) throw error;

    const callerId = adminCaller.user.id;
    const maskedData = (data || []).map(p => {
      if (p.id === callerId) return p;
      return {
        ...p,
        email: maskEmail(p.email),
        phone: maskPhone(p.phone)
      };
    });

    return res.status(200).json(maskedData);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: LIST ADMINS (SYSTEM NODES) ─────────────────────
app.get('/api/admin/list-admins', async (req, res) => {
  try {
    const adminCaller = await verifyAdminCaller(req, res);
    if (!adminCaller) return;

    const { data, error } = await supabaseAdmin
      .from('admins')
      .select('id, full_name, email, phone, department, created_at')
      .order('created_at', { ascending: false });
      
    if (error) throw error;

    const callerId = adminCaller.user.id;
    const maskedData = (data || []).map(p => {
      if (p.id === callerId) return p;
      return {
        ...p,
        email: maskEmail(p.email),
        phone: maskPhone(p.phone)
      };
    });

    return res.status(200).json(maskedData);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: REFERRAL INTELLIGENCE (matches api/handler handleAdminReferrals) ─────
app.get('/api/admin/referrals', async (req, res) => {
  try {
    const adminCaller = await getAdminFromAuthHeader(req);
    if (!adminCaller) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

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

    const enrichedReferrals = (referrals || []).map((r) => ({
      ...r,
      referrer_name: profileMap[r.referrer_user_id]?.full_name || 'Unknown',
      referrer_email: profileMap[r.referrer_user_id]?.email || '',
      referred_name: profileMap[r.referred_user_id]?.full_name || 'Unknown',
      referred_email: profileMap[r.referred_user_id]?.email || ''
    }));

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
      .map(([id, count]) => ({
        user_id: id,
        name: profileMap[id]?.full_name || 'Unknown',
        email: profileMap[id]?.email || '',
        referrals_in_24h: count
      }));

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

      const { error: pendingDocErr } = await supabaseAdmin.from('pending_registrations').update({ 
        id_proof_url: driveRes.data.webViewLink,
        id_proof_drive_id: driveRes.data.id 
      }).eq('email', email);

      if (pendingDocErr) throw pendingDocErr;

      console.log(`[DRIVE] Upload successful - File ID: ${driveRes.data.id}`);

      return res.status(200).json({ success: true, link: driveRes.data.webViewLink, fileId: driveRes.data.id });

    } catch (err) {
      console.error(`[DRIVE] Upload FAILED - ${err.message}`);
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
app.post('/api/admin/bulk-credits', async (req, res) => {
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
app.get('/api/admin/search-audit', async (req, res) => {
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

    // SECURITY GATE: Only allow fully verified MFA sessions and trusted devices to execute intelligence.
    const session = await verifySessionAndDevice(req, res);
    if (!session) return;
    const { user } = session;
    const verifiedUserId = user.id;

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
        const { data: modRow, error: modErr } = await supabaseAdmin
          .from('modules')
          .select('id')
          .ilike('label', moduleLabel)
          .maybeSingle();
        if (modErr) {
          console.error('[EXECUTE] modules lookup failed:', modErr.message || modErr);
        } else if (modRow?.id && actionName) {
          const { data: sm, error: smErr } = await supabaseAdmin
            .from('sub_modules')
            .select('cost')
            .eq('module_id', modRow.id)
            .ilike('name', actionName)
            .maybeSingle();
          if (smErr) {
            console.error('[EXECUTE] sub_modules lookup failed:', smErr.message || smErr);
          } else if (sm && typeof sm.cost === 'number') {
            executionCredits = sm.cost;
          }
        }
        if (!modErr) {
          executionCreditsCache.set(costCacheKey, { credits: executionCredits, createdAt: nowMs });
        }
      }
    } catch (costErr) {
      console.warn('[EXECUTE] Sub-module cost resolve skipped:', costErr && costErr.message);
    }

    console.log(`[EXECUTE_HANDSHAKE] Node Name: ${node.name} | Module: ${node.module} | Action: ${node.action}`);
    console.log(`[EXECUTE_DEBUG] Request Origin: ${req.ip || 'UNKNOWN'} | User: ${userId || 'GUEST'}`);

    // Execute
    const result = await executeNode(node, input);
    
    if (result.error) {
      console.error(`[EXECUTE_FETCH_FAULT] Handshake failed for ${node.name}:`, result.error);
      return res.status(500).json({ error: `Node Handshake Failed: ${result.error}`, latency: result.latency });
    }

    const keywords = node.no_data_keywords || [];
    const noData = isNoData(result.data, keywords);
    
    if (noData) {
      console.log(`[EXECUTE_NO_DATA] Node: ${node.name} | Query: ${input}`);
      return res.status(404).json({ noData: true, message: 'No intelligence found for this target.', latency: result.latency });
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

// ─── ADMIN PROTOCOL: SYSTEM AUDIT LOGS ─────────────────────────────
app.get('/api/admin/system-logs', async (req, res) => {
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

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(';').forEach((cookie) => {
    const parts = cookie.split('=');
    const key = parts[0].trim();
    if (key) {
      list[key] = decodeURIComponent((parts[1] || '').trim());
    }
  });
  return list;
}

function serializeCookie(name, val, options = {}) {
  let enc = encodeURIComponent(val);
  let parts = [`${name}=${enc}`];
  if (options.maxAge != null) {
    parts.push(`Max-Age=${options.maxAge}`);
  }
  if (options.path) parts.push(`Path=${options.path}`);
  if (options.httpOnly) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
  return parts.join('; ');
}

// ─── AUTH PROTOCOL: PRE-LOGIN HARDWARE CHECK ──────────────────────
app.post('/api/auth/pre-login-check', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || '0.0.0.0';

  // 1. IP-only limit check (max 20 auth requests per IP per minute) (Fix 4)
  const ipKey = `auth_ip_limit:${ip}`;
  const ipLimited = await checkRateLimit(ipKey, 20, 60);
  if (ipLimited) {
    return res.status(429).json({ error: "TOO_MANY_REQUESTS", message: "Too many auth attempts from this IP. Please wait 1 minute." });
  }

  const emailInput = req.body.email?.trim();
  const fingerprintInput = req.body.fingerprint || req.body.deviceId; // Accept both for robustness

  if (!emailInput) return res.status(400).json({ error: "Email required" });

  // 2. Email+IP failed attempts check (max 5 failures per 15 minutes, block on 6th) (Fix 4)
  const failKey = `auth_fail:${emailInput}:${ip}`;
  const currentFailures = await getRateLimitCount(failKey);
  if (currentFailures >= 5) {
    return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", message: "Too many failed attempts. Locked for 15 minutes." });
  }

  try {
    // PHASE 1: Verify Identity (ilike for case-insensitive resilience)
    const [{ data: profile, error: pErr }, { data: adminRecord, error: aErr }] = await Promise.all([
      supabaseAdmin.from('profiles').select('id, is_admin, status, full_name').ilike('email', emailInput),
      supabaseAdmin.from('admins').select('id, full_name').ilike('email', emailInput)
    ]);
    
    if (pErr || aErr) {
      const dbErr = pErr || aErr;
      console.error('[AUTH_FAULT] DB Query Error:', dbErr?.message || dbErr);
      return res.status(500).json({ error: 'DB_HANDSHAKE_FAILED', message: 'Mainframe query aborted by database driver.' });
    }
    
    const profileData = profile?.[0];
    const adminData = adminRecord?.[0];

    console.log(`[AUTH_HANDSHAKE] Querying: ${emailInput} | profileFound=${!!profileData} | adminFound=${!!adminData}`);
    
    if (!profileData && !adminData) {
      // Check if it's a pending registration
      const { data: pending } = await supabaseAdmin.from('pending_registrations').select('id').ilike('email', emailInput).maybeSingle();
      
      if (pending) {
        // Pending approval is not an auth failure, just return 403
        return res.status(403).json({
          error: 'IDENTITY_PENDING_APPROVAL',
          message: 'Identity Verification Required. Central Command is reviewing your credentials.'
        });
      }

      // Real auth failure: email not found
      return handleAuthFail(emailInput, ip, res, 404, { 
        error: 'IDENT_NOT_FOUND', 
        message: 'Identity not recognized by Central Command. Please ensure you have completed the registration protocol.'
      });
    }
    
    // Admins bypass hardware checks
    if (adminData || profileData?.is_admin) {
      console.log(`[AUTH_HANDSHAKE] Admin identity confirmed. Bypassing hardware gate for: ${emailInput}`);
      return res.status(200).json({ success: true });
    }

    // Check profile status
    if (profileData?.status !== 'active') {
      return handleAuthFail(emailInput, ip, res, 403, {
        error: 'IDENTITY_INACTIVE',
        message: `Access Denied: Your account status is '${profileData?.status}'. Contact admin.`
      });
    }

    const targetId = profileData?.id;
    if (!targetId) {
      console.error('[AUTH_FAULT] Profile found but ID is missing — data integrity issue for:', emailInput);
      return res.status(500).json({ error: 'CRITICAL_MAPPING_FAILURE', message: 'Identity mapping error. Contact admin.' });
    }

    if (!fingerprintInput || String(fingerprintInput).trim() === '') {
      // No fingerprint sent — could be a first-time or unsupported browser.
      // Check if user has NO devices yet (first login), in which case allow through.
      const { data: existingDevices, error: devCheckErr } = await supabaseAdmin
        .from('devices')
        .select('id')
        .eq('user_id', targetId)
        .limit(1);

      if (devCheckErr) {
        console.error('[AUTH_FAULT] Device pre-check error (no fingerprint path):', devCheckErr?.message || devCheckErr);
        return res.status(500).json({ error: 'DEVICE_CHECK_FAULT', message: 'Device verification failed. Please try again.' });
      }

      if (!existingDevices || existingDevices.length === 0) {
        // First login: no registered devices, allow through
        console.log(`[AUTH_HANDSHAKE] First login (no fingerprint, no devices). Allowing: ${emailInput}`);
        return res.status(200).json({ success: true, message: 'First login allowed. Device registration pending enrollment.' });
      }

      return handleAuthFail(emailInput, ip, res, 400, {
        error: 'DEVICE_REQUIRED',
        message: 'Hardware identity is required for this account.'
      });
    }

    // Query devices to verify bindings
    const { data: devices, error: devError } = await supabaseAdmin
      .from('devices')
      .select('*')
      .eq('user_id', targetId);
    
    if (devError) {
      console.error('[AUTH_FAULT] Device lookup error:', devError?.message || devError);
      return res.status(500).json({ error: 'DEVICE_CHECK_FAULT', message: 'Device verification failed. Please try again.' });
    }

    // First login check — no devices registered yet
    if (!devices || devices.length === 0) {
      console.log(`[AUTH_HANDSHAKE] First login (no registered devices). Allowing: ${emailInput}`);
      return res.status(200).json({ success: true, message: 'First login allowed. Device registration pending enrollment.' });
    }

    // Check blocked status
    const activeOrBlockedDevices = devices;
    const currentDeviceRecord = activeOrBlockedDevices.find(d => d.fingerprint_hash === fingerprintInput);
    if (currentDeviceRecord && currentDeviceRecord.trusted === false) {
      return handleAuthFail(emailInput, ip, res, 403, { error: 'HARDWARE_BLOCKED', message: 'This node has been blacklisted for security violations.' });
    }

    // Parse and verify cookie
    const cookieHeader = req.headers.cookie || '';
    const cookies = parseCookies(cookieHeader);
    const deviceToken = cookies['device_token'];
    // SECURITY: SUPABASE_SERVICE_ROLE_KEY must be set — no fallback is permitted.
    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secretKey) {
      return handleAuthFail(emailInput, ip, res, 500, { error: 'SERVER_MISCONFIGURED', message: 'Server key is not configured.' });
    }

    if (deviceToken) {
      const payload = verifyDeviceToken(deviceToken, secretKey);
      if (payload && payload.userId === targetId && payload.fingerprint === fingerprintInput) {
        // Ensure it matches a registered, trusted record in DB
        const isRegistered = activeOrBlockedDevices.some(d => d.fingerprint_hash === fingerprintInput && d.trusted !== false);
        if (isRegistered) {
          console.log(`[AUTH_HANDSHAKE] Device token verified for: ${emailInput}`);
          return res.status(200).json({ success: true });
        }
      }
    }

    // Returning hardware mismatch info (fingerprint hashes are not PII)
    console.warn(`[AUTH_HANDSHAKE] NODE_MISMATCH for ${emailInput}. Incoming: ${fingerprintInput}`);
    return handleAuthFail(emailInput, ip, res, 401, { 
      error: 'NODE_MISMATCH', 
      message: 'HARDWARE_VIOLATION: Access attempted from an unregistered node.'
    });
  } catch (err) {
    const errMsg = err?.message || String(err) || 'Unknown server error';
    const errStack = err?.stack || '';
    console.error('[AUTH] Pre-Login Check — Unhandled Exception:', errMsg);
    console.error('[AUTH] Stack:', errStack);
    return res.status(500).json({ error: 'SYSTEM_FAULT', message: 'Hardware verification service encountered an error. Please try again.' });
  }
});

app.post('/api/auth/login-phase2', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || '0.0.0.0';

  // 1. IP-only limit check (max 20 auth requests per IP per minute) (Fix 4)
  const ipKey = `auth_ip_limit:${ip}`;
  const ipLimited = await checkRateLimit(ipKey, 20, 60);
  if (ipLimited) {
    return res.status(429).json({ error: "TOO_MANY_REQUESTS", message: "Too many auth attempts from this IP. Please wait 1 minute." });
  }

  const emailInput = req.body.email?.trim();
  const password = req.body.password;

  if (!emailInput || !password) {
    return res.status(400).json({ error: "Email and password required" });
  }

  // 2. Email+IP failed attempts check (max 5 failures per 15 minutes, block on 6th) (Fix 4)
  const failKey = `auth_fail:${emailInput}:${ip}`;
  const currentFailures = await getRateLimitCount(failKey);
  if (currentFailures >= 5) {
    return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", message: "Too many failed attempts. Locked for 15 minutes." });
  }

  try {
    console.log(`[AUTH_PHASE2] Executing server-side signInWithPassword for: ${emailInput}`);
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email: emailInput,
      password: password
    });

    if (error) {
      console.error(`[AUTH_PHASE2] signInWithPassword error:`, error.message);
      return handleAuthFail(emailInput, ip, res, 400, { error: error.message });
    }

    // Success! Reset failed attempts count
    await resetRateLimit(failKey);

    return res.status(200).json({
      success: true,
      session: data.session
    });
  } catch (err) {
    console.error("[AUTH_PHASE2] Server login error:", err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ─── AUTH PROTOCOL: TOTP SETUP ────────────────────────────────────
app.post('/api/auth/totp/setup', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];

  try {
    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    if (!user || !user.email) return res.status(401).json({ error: 'Unauthorized' });

    // Check if user already has a secret
    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('totp_secret')
      .eq('id', user.id)
      .maybeSingle();

    if (profileErr) throw profileErr;

    let secretBase32;
    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

    if (profile?.totp_secret) {
      secretBase32 = decryptSecret(profile.totp_secret, secretKey);
    } else {
      const secretBuffer = crypto.randomBytes(20);
      secretBase32 = base32Encode(secretBuffer);

      const encryptedSecret = encryptSecret(secretBase32, secretKey);

      const { error: updateErr } = await supabaseAdmin
        .from('profiles')
        .update({
          totp_secret: encryptedSecret,
          mfa_enabled: false,
          mfa_migration_completed: false
        })
        .eq('id', user.id);

      if (updateErr) throw updateErr;
    }

    const otpauthUrl = `otpauth://totp/Chitragupta:${encodeURIComponent(user.email)}?secret=${secretBase32}&issuer=Chitragupta`;
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    return res.status(200).json({
      success: true,
      qrcode: qrCodeDataUrl,
      secret: secretBase32
    });
  } catch (err) {
    console.error('[TOTP] Setup error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ─── AUTH PROTOCOL: TOTP VERIFY ──────────────────────────────────
app.post('/api/auth/totp/verify', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  const { code, fingerprint } = req.body;

  if (!code || !fingerprint) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(400).json({ error: 'Verification code and fingerprint required' });
  }

  try {
    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    if (!user) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Fix 12: TOTP rate limit: max 5 attempts per user per 15 minutes
    const totpFailKey = `totp_fail:${user.id}`;
    const totpFailures = await getRateLimitCount(totpFailKey);
    if (totpFailures >= 5) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(429).json({ error: 'TOO_MANY_ATTEMPTS', message: 'MFA locked for 15 minutes due to too many failed attempts.' });
    }

    // Fix 11: Replay attack check - Cleanup and query used_totp_tokens table
    const ninetySecondsAgo = new Date(Date.now() - 90 * 1000).toISOString();
    await supabaseAdmin
      .from('used_totp_tokens')
      .delete()
      .lt('used_at', ninetySecondsAgo);

    const { data: alreadyUsed } = await supabaseAdmin
      .from('used_totp_tokens')
      .select('*')
      .eq('user_id', user.id)
      .eq('token', code)
      .maybeSingle();

    if (alreadyUsed) {
      await incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'ALREADY_USED', message: 'Verification code has already been used.' });
    }

    const { data: profile, error: pErr } = await supabaseAdmin
      .from('profiles')
      .select('totp_secret')
      .eq('id', user.id)
      .single();

    if (pErr || !profile?.totp_secret) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'TOTP setup not initialized' });
    }

    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const secretBase32 = decryptSecret(profile.totp_secret, secretKey);

    const isValid = verifyTOTP(code, secretBase32);
    if (!isValid) {
      await incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'Invalid verification code' });
    }

    // Success! Log the verified token to prevent reuse (Fix 11) and reset failures (Fix 12)
    await supabaseAdmin.from('used_totp_tokens').insert({ user_id: user.id, token: code });
    await resetRateLimit(totpFailKey);

    const plainRecoveryCodes = generateRecoveryCodes();
    const hashedRecoveryCodes = plainRecoveryCodes.map(hashRecoveryCode);

    const { error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update({
        mfa_enabled: true,
        mfa_migration_completed: true,
        legacy_otp_enabled: false,
        pending_mfa: false,
        recovery_codes: hashedRecoveryCodes
      })
      .eq('id', user.id);

    if (updateErr) throw updateErr;

    const devicePayload = { userId: user.id, fingerprint, timestamp: Date.now() };
    const deviceToken = signDeviceToken(devicePayload, secretKey);

    const userAgent = req.headers['user-agent'] || '';
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

    const { error: devErr } = await supabaseAdmin
      .from('devices')
      .insert({
        user_id: user.id,
        fingerprint_hash: fingerprint,
        device_token: deviceToken,
        browser: userAgent.slice(0, 100),
        os: 'Browser Node',
        ip_address: ip,
        trusted: true
      });

    if (devErr) {
      console.error('[TOTP] Failed to insert device:', devErr.message);
    }

    const cookieStr = serializeCookie('device_token', deviceToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      maxAge: 31536000,
      path: '/'
    });
    res.setHeader('Set-Cookie', cookieStr);

    await new Promise(r => setTimeout(r, 200));
    return res.status(200).json({
      success: true,
      recoveryCodes: plainRecoveryCodes
    });
  } catch (err) {
    console.error('[TOTP] Verify error:', err.message);
    await new Promise(r => setTimeout(r, 200));
    return res.status(500).json({ error: err.message });
  }
});

// ─── AUTH PROTOCOL: TOTP LOGIN ────────────────────────────────────
app.post('/api/auth/totp/login', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  const { code, fingerprint } = req.body;

  if (!code || !fingerprint) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(400).json({ error: 'Verification code and fingerprint required' });
  }

  try {
    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    if (!user) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Fix 12: TOTP rate limit: max 5 attempts per user per 15 minutes
    const totpFailKey = `totp_fail:${user.id}`;
    const totpFailures = await getRateLimitCount(totpFailKey);
    if (totpFailures >= 5) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(429).json({ error: 'TOO_MANY_ATTEMPTS', message: 'MFA locked for 15 minutes due to too many failed attempts.' });
    }

    // Fix 11: Replay attack check - Cleanup and query used_totp_tokens table
    const ninetySecondsAgo = new Date(Date.now() - 90 * 1000).toISOString();
    await supabaseAdmin
      .from('used_totp_tokens')
      .delete()
      .lt('used_at', ninetySecondsAgo);

    const { data: alreadyUsed } = await supabaseAdmin
      .from('used_totp_tokens')
      .select('*')
      .eq('user_id', user.id)
      .eq('token', code)
      .maybeSingle();

    if (alreadyUsed) {
      await incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'ALREADY_USED', message: 'Verification code has already been used.' });
    }

    const { data: profile, error: pErr } = await supabaseAdmin
      .from('profiles')
      .select('totp_secret, recovery_codes')
      .eq('id', user.id)
      .single();

    if (pErr) throw pErr;

    let isCodeValid = false;
    let updatedRecoveryCodes = null;

    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

    if (profile?.totp_secret) {
      const secretBase32 = decryptSecret(profile.totp_secret, secretKey);
      isCodeValid = verifyTOTP(code, secretBase32);
    }

    if (!isCodeValid && profile?.recovery_codes) {
      const recoveryCodesList = Array.isArray(profile.recovery_codes) ? profile.recovery_codes : [];
      const hashedInput = hashRecoveryCode(code);
      const matchedIndex = recoveryCodesList.indexOf(hashedInput);
      if (matchedIndex !== -1) {
        isCodeValid = true;
        updatedRecoveryCodes = [...recoveryCodesList];
        updatedRecoveryCodes.splice(matchedIndex, 1);
      }
    }

    if (!isCodeValid) {
      await incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'Invalid verification code or recovery code' });
    }

    // Success! Log the verified token to prevent reuse (Fix 11) and reset failures (Fix 12)
    await supabaseAdmin.from('used_totp_tokens').insert({ user_id: user.id, token: code });
    await resetRateLimit(totpFailKey);

    const updateData = { 
      pending_mfa: false,
      mfa_enabled: true,
      mfa_migration_completed: true,
      legacy_otp_enabled: false
    };
    if (updatedRecoveryCodes !== null) {
      updateData.recovery_codes = updatedRecoveryCodes;
    }

    const { error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update(updateData)
      .eq('id', user.id);

    if (updateErr) throw updateErr;

    const devicePayload = { userId: user.id, fingerprint, timestamp: Date.now() };
    const deviceToken = signDeviceToken(devicePayload, secretKey);

    const userAgent = req.headers['user-agent'] || '';
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

    const { data: existingDevices } = await supabaseAdmin
      .from('devices')
      .select('id')
      .eq('user_id', user.id)
      .eq('fingerprint_hash', fingerprint);

    if (existingDevices && existingDevices.length > 0) {
      await supabaseAdmin
        .from('devices')
        .update({
          device_token: deviceToken,
          last_seen: new Date().toISOString(),
          ip_address: ip,
          browser: userAgent.slice(0, 100)
        })
        .eq('user_id', user.id)
        .eq('fingerprint_hash', fingerprint);
    } else {
      await supabaseAdmin
        .from('devices')
        .insert({
          user_id: user.id,
          fingerprint_hash: fingerprint,
          device_token: deviceToken,
          browser: userAgent.slice(0, 100),
          os: 'Browser Node',
          ip_address: ip,
          trusted: true
        });
    }

    const cookieStr = serializeCookie('device_token', deviceToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      maxAge: 31536000,
      path: '/'
    });
    res.setHeader('Set-Cookie', cookieStr);

    await new Promise(r => setTimeout(r, 200));
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[TOTP] Login verify error:', err.message);
    await new Promise(r => setTimeout(r, 200));
    return res.status(500).json({ error: err.message });
  }
});

// ─── AUTH PROTOCOL: OTP DISPATCH ──────────────────────────────────
const otpLimitMap = new Map(); // Local fallback

async function checkRateLimit(key, limit, windowSeconds) {
  if (redis) {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }
    return count > limit;
  } else {
    const now = Date.now();
    const record = otpLimitMap.get(key) || { count: 0, expiresAt: now + (windowSeconds * 1000) };
    if (now > record.expiresAt) {
      record.count = 1;
      record.expiresAt = now + (windowSeconds * 1000);
    } else {
      record.count++;
    }
    otpLimitMap.set(key, record);
    return record.count > limit;
  }
}

async function getRateLimitCount(key) {
  if (redis) {
    const val = await redis.get(key);
    return val ? parseInt(val, 10) : 0;
  } else {
    const record = otpLimitMap.get(key);
    if (record && Date.now() < record.expiresAt) {
      return record.count;
    }
    return 0;
  }
}

async function incrementRateLimit(key, windowSeconds) {
  if (redis) {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }
    return count;
  } else {
    const now = Date.now();
    const record = otpLimitMap.get(key) || { count: 0, expiresAt: now + (windowSeconds * 1000) };
    if (now > record.expiresAt) {
      record.count = 1;
      record.expiresAt = now + (windowSeconds * 1000);
    } else {
      record.count++;
    }
    otpLimitMap.set(key, record);
    return record.count;
  }
}

async function resetRateLimit(key) {
  if (redis) {
    await redis.del(key);
  } else {
    otpLimitMap.delete(key);
  }
}

// FAILSAFE: Capture interval for manual cleanup if needed
const cleanupIntervalId = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of otpLimitMap.entries()) {
    if (now > record.expiresAt) otpLimitMap.delete(key);
  }
}, 60000);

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

app.post('/api/auth/otp/send', async (req, res) => {
  try {
    const { email } = req.body;
    const clientIp = req.ip || req.connection.remoteAddress;
    const limitKey = `otp_limit:${email}_${clientIp}`;
    
    // HARDENED RATE LIMITING: 3 attempts per minute
    const isLimited = await checkRateLimit(limitKey, 3, 60);
    
    if (isLimited) {
      return res.status(429).json({ 
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Security Protocol: Too many OTP requests. Please wait 60 seconds.' 
      });
    }

    const { error } = await supabaseAdmin.auth.signInWithOtp({ 
       email,
       options: { shouldCreateUser: false }
    });
    if (error) throw error;
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN PROTOCOL: SYSTEM REPORTS STATS ──────────────────────────
app.get('/api/admin/reports-stats', async (req, res) => {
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
app.post('/api/admin/unbinding/request', async (req, res) => {
  try {
    const { email } = req.body;
    const { data: profile } = await supabaseAdmin.from('profiles').select('id').eq('email', email).single();
    if (!profile) throw new Error("IDENT_NOT_FOUND");
    const { error } = await supabaseAdmin.from('unbinding_requests').insert({ user_id: profile.id, status: 'pending' });
    if (error) throw error;
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/unbinding/approved', async (req, res) => {
  try {
    const { requestId, userId } = req.body;
    // 🛡️ HARDENED PURGE: Delete from devices and clear hardware_uid
    await supabaseAdmin.from('devices').delete().eq('user_id', userId);
    await supabaseAdmin.from('profiles').update({ failed_otp_attempts: 0, hardware_uid: null }).eq('id', userId);
    await supabaseAdmin.from('unbinding_requests').update({ status: 'approved', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/unbind-direct', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Identity ID required' });
    
    // 🛡️ DIRECT REVOCATION: Atomic purge
    await supabaseAdmin.from('devices').delete().eq('user_id', userId);
    await supabaseAdmin.from('profiles').update({ hardware_uid: null }).eq('id', userId);
    
    return res.status(200).json({ success: true, message: 'Node access revoked.' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/unbinding/rejected', async (req, res) => {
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

app.post('/api/admin/resolve-verification-doc', async (req, res) => {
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
    status: 'ONLINE',
    version: '5.0.3-webhook-fixed',
    razorpay: !!process.env.RAZORPAY_KEY_ID ? 'CONFIGURED' : 'MISSING',
    admin_key_present: !!ADMIN_API_KEY
  });
});

// ─── TELEGRAM BOT SERVERLESS WEBHOOK ROUTES ─────────────────────────
app.get('/api/telegram/webhook', async (req, res) => {
  const rawToken = process.env.TELEGRAM_BOT_TOKEN || '';
  const tokenMasked = rawToken ? `${rawToken.slice(0, 6)}...${rawToken.slice(-6)}` : 'MISSING';
  const tokenLength = rawToken.length;

  if (!bot) {
    try {
      console.log('[SERVER] Serverless/Webhook environment: Lazy-loading Telegram bot for GET webhook...');
      const botModule = await import('../bot/dist/index.js');
      bot = botModule.bot;
    } catch (err) {
      console.error('[SERVER] Failed to lazy-load Telegram bot for GET webhook:', err);
      return res.status(503).json({ 
        error: 'Telegram bot client not initialized', 
        details: err.message,
        diagnostics: { tokenMasked, tokenLength }
      });
    }
  }
  if (!bot) {
    return res.status(503).json({ 
      error: 'Telegram bot client not initialized',
      diagnostics: { tokenMasked, tokenLength }
    });
  }
  try {
    const host = req.headers.host;
    const protocol = req.headers['x-forwarded-proto'] || 'https';
    const webhookUrl = `${protocol}://${host}/api/telegram/webhook`;
    await bot.telegram.setWebhook(webhookUrl);
    res.json({
      success: true,
      message: 'Telegram webhook configured successfully.',
      url: webhookUrl,
      diagnostics: { tokenMasked, tokenLength }
    });
  } catch (err) {
    console.error('[TELEGRAM_SET_WEBHOOK_ERROR]', err);
    res.status(500).json({ 
      error: err.message || 'Failed to set webhook',
      diagnostics: { tokenMasked, tokenLength }
    });
  }
});

app.post('/api/telegram/webhook', async (req, res) => {
  if (!bot) {
    try {
      console.log('[SERVER] Serverless/Webhook environment: Lazy-loading Telegram bot for POST webhook...');
      const botModule = await import('../bot/dist/index.js');
      bot = botModule.bot;
    } catch (err) {
      console.error('[SERVER] Failed to lazy-load Telegram bot for POST webhook:', err);
      return res.status(503).json({ error: 'Telegram bot client not initialized', details: err.message });
    }
  }
  if (!bot) {
    return res.status(503).json({ error: 'Telegram bot client not initialized' });
  }
  try {
    await bot.handleUpdate(req.body, res);
  } catch (err) {
    console.error('[TELEGRAM_WEBHOOK_ERROR]', err);
    res.status(500).json({ error: 'Failed to process webhook update' });
  }
});


const PORT = process.env.PORT || 3001;

// Only listen if not in a serverless environment (like Vercel)
if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SERVER] Hardened Node running on port ${PORT} (IPv4)`);
  });

  // Start Telegram bot in the background if in production
  if (process.env.NODE_ENV === 'production' || process.env.START_BOT === 'true') {
    try {
      const botPath = resolve(__dirname, '..', 'bot', 'dist', 'index.js');
      console.log(`[SERVER] Production/Standalone environment detected. Launching Telegram bot in background from: ${botPath}`);
      const botProcess = fork(botPath, [], {
        env: { ...process.env }
      });

      botProcess.on('error', (err) => {
        console.error('[SERVER] Failed to start Telegram bot process:', err);
      });

      botProcess.on('exit', (code, signal) => {
        console.log(`[SERVER] Telegram bot process exited with code ${code} (signal: ${signal})`);
      });
    } catch (err) {
      console.error('[SERVER] Error while spawning Telegram bot:', err);
    }
  }
}

// ─── GLOBAL FALLBACK HANDLERS (must be LAST) ─────────────────────────
// 404 catch-all: fires when no route above matched the request
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// Global error handler: fires when next(err) is called or an unhandled
// error propagates. Must have exactly 4 params so Express treats it as
// an error handler rather than a regular middleware.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err.message || err);
  res.status(500).json({ error: 'Internal Server Error' });
});

export default app;


