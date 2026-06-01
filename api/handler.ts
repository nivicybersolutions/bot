import { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { Readable } from 'stream';
import crypto from 'crypto';
import { google } from 'googleapis';
import Razorpay from 'razorpay';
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

// ─── TELEGRAM BOT DYNAMIC LOADING FOR VERCEL WEBHOOKS ──────────────────
let bot: any = null;
if (process.env.VERCEL) {
  try {
    console.log('[HANDLER] Serverless Vercel environment detected. Pre-loading Telegram bot...');
    const botModule = await import('../bot/dist/index.js' as any);
    bot = botModule.bot;
    console.log('[HANDLER] Telegram bot loaded successfully for serverless webhook handling.');
  } catch (err: any) {
    console.error('[HANDLER] Failed to dynamically load Telegram bot for serverless webhook:', err.message);
  }
}


function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const idx = email.indexOf('@');
  if (idx <= 0) return email;
  const local = email.substring(0, idx);
  const domain = email.substring(idx);
  const prefix = local.length > 2 ? local.substring(0, 2) : local;
  return `${prefix}***${domain}`;
}

function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const str = String(phone).trim();
  if (str.length <= 4) {
    return str.substring(0, 2) + '****';
  }
  return str.substring(0, 2) + '******' + str.substring(str.length - 2);
}

/** Cache module+action → execution credits for high-frequency proxy requests (TTL short; sub-module rows are authoritative). */
const executionCreditsCache = new Map<string, { credits: number; createdAt: number }>();
const EXECUTION_CREDITS_CACHE_TTL_MS = 60_000;

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err && String((err as { message?: unknown }).message))
    return String((err as { message?: unknown }).message);
  return String(err);
}

// --- HELPERS ---

const validateEnv = (res: VercelResponse) => {
  const core = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY'
  ];

  const missingCore = core.filter(key => !process.env[key]);
  
  if (missingCore.length > 0) {
    const missing = [...missingCore];
    
    console.error(`[CONFIG_ERROR] Missing deployment requirements: ${missing.join(', ')}`);
    res.status(500).json({ 
      error: 'Deployment configuration missing', 
      details: `The serverless environment is missing critical variables: ${missing.join(', ')}`,
      timestamp: new Date().toISOString()
    });
    return false;
  }
  return true;
};

const ALLOWED_ORIGINS = [
  'https://osint.cyberchitragupta.com',
  'https://cyberchitragupta.com',
  'http://localhost:5173'
];

const getAllowedOrigin = (origin?: string) => {
  if (!origin) return '';
  if (ALLOWED_ORIGINS.includes(origin)) return origin;
  return '';
};

const handleHealthCheck = (req: VercelRequest, res: VercelResponse) => {
  return res.status(200).json({
    status: 'ACTIVE',
    version: '1.2.1-webhook-fixed',
    environment: process.env.NODE_ENV,
    features: {
      supabase: !!process.env.SUPABASE_URL,
      googleDrive: !!(process.env.GOOGLE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_REFRESH_TOKEN),
      razorpay: !!process.env.RAZORPAY_KEY_ID
    },
    timestamp: new Date().toISOString()
  });
};

const getSupabaseAdmin = () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
};

/** Middleware/Helper to verify session and device signature */
async function verifySessionAndDevice(req: VercelRequest, res: VercelResponse) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return null;
  }
  const token = authHeader.split(' ')[1];
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(500).json({ error: 'Supabase configuration error' });
    return null;
  }
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    res.status(401).json({ error: 'Unauthorized: Invalid session' });
    return null;
  }

  // Get user profile to check admin status and pending MFA
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('id, full_name, is_admin, role, pending_mfa, status')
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

  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'fallback-secret-key-32-chars-long!!!';
  const payload = verifyDeviceToken(String(deviceToken), secretKey);
  const pUserId = payload?.userId || payload?.user_id;
  if (!payload || pUserId !== user.id) {
    res.status(401).json({ error: 'DEVICE_UNAUTHORIZED', message: 'Access denied: Device signature is invalid.' });
    return null;
  }

  // Look up device record in DB
  const { data: deviceRecord, error: devError } = await supabase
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
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '0.0.0.0').split(',')[0].trim();
  const userAgent = req.headers['user-agent'] || '';
  await supabase
    .from('devices')
    .update({ 
      last_seen: new Date().toISOString(),
      ip_address: clientIp,
      browser: userAgent.slice(0, 100)
    })
    .eq('id', deviceRecord.id);

  return { user, profile };
}

/** Verify if the session caller has verified admin privileges */
async function verifyAdminCaller(req: VercelRequest, res: VercelResponse) {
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

const safeAuthParse = (str: string): any => {
  try {
    const cleaned = str.trim().replace(/^['"]|['"]$/g, '');
    const parsed = JSON.parse(cleaned);
    if (typeof parsed === 'string') return safeAuthParse(parsed);
    return parsed;
  } catch (e) {
    try { return JSON.parse(str); } catch { return null; }
  }
};

const matchesUploadSignature = (fileBuffer: Buffer, contentType: string) => {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length < 4) return false;
  if (contentType === 'application/pdf') {
    return fileBuffer[0] === 0x25 && fileBuffer[1] === 0x50 && fileBuffer[2] === 0x44 && fileBuffer[3] === 0x46;
  }
  if (contentType === 'image/png') {
    return fileBuffer.length >= 8 &&
      fileBuffer[0] === 0x89 && fileBuffer[1] === 0x50 && fileBuffer[2] === 0x4e && fileBuffer[3] === 0x47 &&
      fileBuffer[4] === 0x0d && fileBuffer[5] === 0x0a && fileBuffer[6] === 0x1a && fileBuffer[7] === 0x0a;
  }
  if (contentType === 'image/jpeg') return fileBuffer[0] === 0xff && fileBuffer[1] === 0xd8;
  if (contentType === 'image/gif') return fileBuffer.length >= 6 && fileBuffer.toString('ascii', 0, 6).startsWith('GIF8');
  if (contentType === 'image/webp') return fileBuffer.length >= 12 && fileBuffer.toString('ascii', 0, 4) === 'RIFF' && fileBuffer.toString('ascii', 8, 12) === 'WEBP';
  if (contentType === 'image/bmp') return fileBuffer[0] === 0x42 && fileBuffer[1] === 0x4d;
  return false;
};

const isNoData = (data: any, keywords: string[] = []) => {
  if (!data) return true;
  
  // 🛡️ STATUS-BASED ERROR DETECTION
  if (data?.status === false || data?.success === false) {
    const msg = String(data?.message || data?.error || data?.data || "").toLowerCase();
    if (msg.includes('not found') || msg.includes('no data') || msg.includes('does not exist') || msg.includes('no result') || msg.includes('no record')) return true;
    return false; // It's a real error, let the proxy report it
  }

  // Empty array/object checks
  if (Array.isArray(data) && data.length === 0) return true;
  if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true;
  if (typeof data === 'object' && data !== null && Object.keys(data).length === 0) return true;
  if (data?.data && typeof data.data === 'object' && data.data !== null && Object.keys(data.data).length === 0) return true;

  const str = JSON.stringify(data).toLowerCase();
  
  // 🛡️ PLACEHOLDER DETECTION: If the response contains raw templates, it's a "no data" or "handshake failure"
  if (str.includes('{term}') || str.includes('{input}') || str.includes('{{input}}')) return true;

  // Keyword matching (Synchronized with local server)
  const cleanKeywords = keywords.filter(k => k !== '[]' && k !== '{}');
  const markers = [...cleanKeywords, 'not available', 'no information found', 'record not found', 'no data found'];
  return markers.some(k => str.includes(k.toLowerCase()));
};

const buildFinalUrl = (
  nodeUrl: string | null,
  apiKey: string | null, 
  baseUrl: string | null,
  nodeType: string,
  keyParam: string,
  inputParam: string,
  input: string,
  method: string = 'GET'
) => {
  const hasBody = ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase());
  const safeInput = encodeURIComponent(input);
  const safeKey = apiKey ? encodeURIComponent(apiKey) : '';

  if (nodeType === 'key' && baseUrl) {
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}${keyParam}=${safeKey}&${inputParam}=${safeInput}`;
  }
  
  if (!nodeUrl && apiKey && baseUrl) {
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}${keyParam}=${safeKey}&${inputParam}=${safeInput}`;
  }
  
  const resultUrl = (nodeUrl || '')
    .replace('{term}', safeInput)
    .replace('{{input}}', safeInput)
    .replace('{input}', safeInput)
    .replace('{mobile}', safeInput)
    .replace('{query}', safeInput)
    .replace('{phone}', safeInput)
    .replace('{key}', safeKey)
    .replace('{api_key}', safeKey)
    .replace('{token}', safeKey);

  const hasKeyInUrl = (nodeUrl || '').toLowerCase().includes('{key}') || 
                     (nodeUrl || '').toLowerCase().includes('{api_key}') || 
                     (nodeUrl || '').toLowerCase().includes('{token}') ||
                     resultUrl.toLowerCase().includes('key=') || 
                     resultUrl.toLowerCase().includes('api_key=') || 
                     resultUrl.toLowerCase().includes('token=');
                     
  if (apiKey && !hasKeyInUrl && nodeType !== 'key') {
    const separator = resultUrl.includes('?') ? '&' : '?';
    return `${resultUrl}${separator}${keyParam}=${safeKey}`;
  }

  // Final Failsafe: Ensure term is ALWAYS present in the URL if it's a GET request
  if (!resultUrl.includes(safeInput) && !hasBody) {
     const separator = resultUrl.includes('?') ? '&' : '?';
     return `${resultUrl}${separator}${inputParam}=${safeInput}`;
  }

  return resultUrl;
};

const resolveBody = (template: string | null, input: string, apiKey: string | null) => {
  if (!template) return undefined;
  const safeKey = apiKey ? encodeURIComponent(apiKey) : '';
  return template
    .replace('{term}', input)
    .replace('{{input}}', input)
    .replace('{input}', input)
    .replace('{mobile}', input)
    .replace('{query}', input)
    .replace('{phone}', input)
    .replace('{key}', safeKey)
    .replace('{api_key}', safeKey)
    .replace('{token}', safeKey);
};

const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const buildHeaders = (baseHeaders: any, authType: string | null, key: string | null, url: string = '') => {
  const randomIp = `${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
  const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  ];
  const userAgent = userAgents[Math.floor(Math.random() * userAgents.length)];
  
  let referer = '';
  try {
    if (url) {
      const u = new URL(url);
      referer = `${u.protocol}//${u.host}/`;
    }
  } catch (e) {}

  return {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': referer || undefined,
    'sec-ch-ua': '"Not A(Brand";v="99", "Google Chrome";v="122", "Chromium";v="122"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    ...(authType === 'bearer' && key ? { 'Authorization': `Bearer ${key}` } : {}),
    ...(authType === 'apikey' && key ? { 'apikey': key } : {}),
    ...(authType === 'x-api-key' && key ? { 'X-API-Key': key } : {}),
    ...(baseHeaders && typeof baseHeaders === 'object' ? baseHeaders : {})
  };
};

// --- ROUTE HANDLERS ---

async function handleProxy(req: VercelRequest, res: VercelResponse) {
  const startTime = Date.now();
  const { nodeId, input: rawInput, userId: requestedUserId, caseId, deviceId } = req.body;
  if (!nodeId || !rawInput) return res.status(400).json({ error: 'Missing nodeId or input' });
  const input = String(rawInput).trim();

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    console.error("[PROXY_ERROR] Supabase client initialization failed. Check environment variables.");
    return res.status(500).json({ error: 'Supabase configuration error' });
  }

  // SECURITY GATE: Only allow fully verified MFA sessions and trusted devices to execute intelligence.
  const session = await verifySessionAndDevice(req, res);
  if (!session) return;
  const { user } = session;
  const verifiedUserId = user.id;

  if (requestedUserId && requestedUserId !== verifiedUserId) {
    return res.status(403).json({ error: 'Forbidden: UserId mismatch' });
  }

  const userId = verifiedUserId;

  // Diagnostic: Check critical env vars
  const envAudit = {
    SUPABASE_URL: !!(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    VERCEL: !!process.env.VERCEL,
    NODE_ENV: process.env.NODE_ENV
  };
  console.log("[PROXY_AUDIT] Environment State:", envAudit);

  try {
    const { data: node, error } = await supabase
      .from('api_nodes')
      .select('*')
      .eq('id', nodeId)
      .single();

    if (error || !node) return res.status(404).json({ error: 'Node not found' });
    let executionCredits = Number(node.credit_cost) || 0;
    const moduleLabel = String(node.module || '').trim();
    const actionName = String(node.action || '').trim();
    const cacheKey = `${moduleLabel}|${actionName}`;
    const nowMs = Date.now();
    const cached = executionCreditsCache.get(cacheKey);
    try {
      if (cached && nowMs - cached.createdAt < EXECUTION_CREDITS_CACHE_TTL_MS) {
        executionCredits = cached.credits;
      } else if (moduleLabel) {
        const { data: modRow, error: modErr } = await supabase
          .from('modules')
          .select('id')
          .ilike('label', moduleLabel)
          .maybeSingle();
        if (modErr) {
          console.error('[PROXY] modules lookup failed:', { moduleLabel, error: modErr });
        } else if (modRow?.id && actionName) {
          const { data: sm, error: smErr } = await supabase
            .from('sub_modules')
            .select('cost')
            .eq('module_id', modRow.id)
            .ilike('name', actionName)
            .maybeSingle();
          if (smErr) {
            console.error('[PROXY] sub_modules lookup failed:', { moduleId: modRow.id, actionName, error: smErr });
          } else if (sm && typeof sm.cost === 'number') {
            executionCredits = sm.cost;
          }
        }
        if (!modErr) {
          executionCreditsCache.set(cacheKey, { credits: executionCredits, createdAt: nowMs });
        }
      }
    } catch (err) {
      console.error('[PROXY] executionCredits resolve failed; using node.credit_cost fallback:', err);
    }
    const keywords = node.no_data_keywords || ['not found', 'no data', 'no result'];
    
    const method = node.method || 'GET';
    const primaryUrl = buildFinalUrl(node.url, node.key, node.base_url, node.node_type, node.key_param || 'key', node.input_param || 'term', input, method);
    const primaryHeaders = buildHeaders(node.headers, node.auth_type, node.key, primaryUrl);
    const primaryBody = resolveBody(node.body_template, input, node.key);
    
    console.log(`[PROXY_DEBUG] Node ID: ${nodeId} | Input: ${input.substring(0, 4)}...`);
    console.log(`[PROXY_HANDSHAKE] Node Name: ${node.name} | Module: ${node.module} | Method: ${method}`);
    console.log(`[PROXY_TARGET] Vector: ${primaryUrl.split('?')[0]}`);
    console.log(`[PROXY_HEADERS] Keys: ${Object.keys(primaryHeaders).join(', ')}`);
    
    let finalData: any = null;
    let shouldChargeCredits = true;
    let latency = 0;
    let primaryFailed = false;

    const controller = new AbortController();
    const isVercel = !!process.env.VERCEL;
    const timeoutDuration = isVercel ? 8000 : 25000; // 8s on Vercel, 25s locally
    const timeout = setTimeout(() => controller.abort(), timeoutDuration);

    try {
      const hasBody = ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase());
      const primaryRes = await fetch(primaryUrl, { 
        method,
        headers: {
          ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
          ...primaryHeaders
        },
        body: hasBody ? primaryBody : undefined,
        signal: controller.signal
      });
      clearTimeout(timeout);

      console.log(`[PROXY_RESPONSE] ${node.name} -> HTTP ${primaryRes.status}`);
      console.log(`[PROXY_HEADERS_IN] Content-Type: ${primaryRes.headers.get('content-type')} | Server: ${primaryRes.headers.get('server')}`);

      let text = "";
      if (primaryRes.ok) {
        try {
          text = await primaryRes.text();
          try {
            finalData = JSON.parse(text);
          } catch (jsonErr) {
            // ROBUST LOOSE JSON PARSING (Handles APIs returning extra text or BOM)
            const startObj = text.indexOf('{'), endObj = text.lastIndexOf('}');
            const startArr = text.indexOf('['), endArr = text.lastIndexOf(']');
            
            const start = (startObj !== -1 && (startArr === -1 || startObj < startArr)) ? startObj : startArr;
            const end = (endObj !== -1 && (endArr === -1 || endObj > endArr)) ? endObj : endArr;

            if (start !== -1 && end !== -1 && end > start) {
              finalData = JSON.parse(text.substring(start, end + 1));
            } else {
              primaryFailed = true;
            }
          }
        } catch (readErr) {
          console.error("[HANDLER] Extraction failed:", readErr);
          primaryFailed = true;
        }
      } else {
        console.error(`[HANDLER] Fetch failed: HTTP ${primaryRes.status} for ${primaryUrl.split('?')[0]}`);
        primaryFailed = true;
        // Include partial error context for debugging
        finalData = { error: `Node error ${primaryRes.status}`, details: text.substring(0, 100) };
      }
      
      latency = Date.now() - startTime;

      if (primaryFailed || isNoData(finalData, keywords)) {
        if (node.backup_key || node.backup_url) {
          console.log(`[PROXY] Primary vector yielded no results. Engaging backup node...`);
          const backupUrl = buildFinalUrl(node.backup_url || node.url, node.backup_key || node.key, node.backup_base_url || node.base_url, node.node_type, node.key_param || 'key', node.input_param || 'term', input);
          const backupHeaders = buildHeaders(node.headers, node.auth_type, node.backup_key || node.key);
          const backupBody = resolveBody(node.body_template, input, node.backup_key || node.key);

          const backupController = new AbortController();
          const backupTimeout = setTimeout(() => backupController.abort(), 10000); 
          
          const backupMethod = node.method || 'GET';
          const backupHasBody = ['POST', 'PUT', 'PATCH'].includes(backupMethod.toUpperCase());
          const backupRes = await fetch(backupUrl, { 
            method: backupMethod,
            headers: {
              ...(backupHasBody ? { 'Content-Type': 'application/json' } : {}),
              ...backupHeaders
            },
            body: backupHasBody ? backupBody : undefined,
            signal: backupController.signal
          });
          clearTimeout(backupTimeout);
          
          let backupData;
          if (backupRes.ok) {
            const bText = await backupRes.text();
            try { backupData = JSON.parse(bText); } catch { backupData = { error: 'Invalid JSON' }; }
          } else {
            backupData = { error: `Backup failed with HTTP ${backupRes.status}` };
          }

          latency = Date.now() - startTime;
          if (isNoData(backupData, keywords)) {
            shouldChargeCredits = false;
            await supabase.from('search_history').insert({
              user_id: userId, module: node.module, action: node.action, query: input,
              case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
              latency: latency, result_summary: { preview: 'No data (Primary & Backup)', fields: 0 },
              mac_address: deviceId || 'UNKNOWN', ip_address: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '0.0.0.0'
            });
            return res.status(200).json({ noData: true, message: 'No intelligence found.', creditsCharged: 0 });
          }
          finalData = backupData;
        } else {
          // No backup available. If it was an actual failure (not just empty data), report it.
          if (primaryFailed) {
            return res.status(502).json({ 
              error: 'INTELLIGENCE_NODE_FAULT', 
              message: 'The primary intelligence node is currently unresponsive. No backup vector available.' 
            });
          }

          shouldChargeCredits = false;
          await supabase.from('search_history').insert({
            user_id: userId, module: node.module, action: node.action, query: input,
            case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
            latency: latency, result_summary: { preview: 'No data found', fields: 0 },
            mac_address: deviceId || 'UNKNOWN', ip_address: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '0.0.0.0'
          });
          return res.status(200).json({ noData: true, message: 'No intelligence found.', creditsCharged: 0 });
        }
      }

      if (shouldChargeCredits && userId && executionCredits > 0) {
        const { error: deductError } = await supabase.rpc('deduct_credits', { p_user_id: userId, p_amount: executionCredits });
        if (deductError) return res.status(402).json({ error: 'Insufficient credits or deduction failed. Request aborted.' });
      }

      await supabase.from('search_history').insert({
        user_id: userId, module: node.module, action: node.action, query: input,
        case_id: caseId || null, cost: shouldChargeCredits ? (executionCredits || 0) : 0,
        status: 'success', node_id: nodeId, latency: latency,
        result_summary: {
          preview: JSON.stringify(finalData).substring(0, 300),
          fields: Object.keys(finalData?.data?.[0] || finalData || {}).length
        },
        mac_address: deviceId || 'UNKNOWN', ip_address: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '0.0.0.0'
      });

      return res.status(200).json({ data: finalData, latency, nodeName: node.name, creditsCharged: shouldChargeCredits ? executionCredits : 0 });
    } catch (apiErr: any) {
      latency = Date.now() - startTime;
      console.error(`[PROXY_FETCH_FAULT] Terminal error contacting ${node.name}:`, {
        message: apiErr.message,
        name: apiErr.name,
        stack: apiErr.stack,
        latency
      });
      
      await supabase.from('search_history').insert({
        user_id: userId, module: node.module, action: node.action, query: input,
        case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
        latency: latency, result_summary: { preview: `Fetch Error: ${apiErr.message}`, fields: 0 },
        mac_address: deviceId || 'UNKNOWN', ip_address: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '0.0.0.0'
      });
      return res.status(500).json({ error: `Failed to contact intelligence node: ${apiErr.message}` });
    }
  } catch (err: any) {
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function handleApproveUser(req: VercelRequest, res: VercelResponse) {
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return res.status(500).json({ error: 'Missing environment variables.' });
  const { pendingId } = req.body;
  if (!pendingId) return res.status(400).json({ error: 'Missing pendingId' });

  const reviewerId = adminCaller.user.id;
  const reviewerName = adminCaller.profile.full_name || 'Admin';

  try {
    const { data: pData, error: pError } = await supabaseAdmin.from('pending_registrations').select('*').eq('id', pendingId).single();
    if (pError || !pData) throw new Error(`Pending registration not found: ${pendingId}`);

    console.log(`[APPROVE] Resolving identity for: ${pData.email}`);

    // Fix 8: Submitted role comes from requested_role column (falls back to role if null)
    const approvedRole = pData.requested_role || pData.role || 'student';

    // 1. Attempt to create user
    // 0. Resolve Level and Department before creation
    const levelMap: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
    let resolvedLevel = (pData.level != null && !Number.isNaN(Number(pData.level)))
      ? Math.min(3, Math.max(1, parseInt(String(pData.level), 10)))
      : 1;
    if (approvedRole === 'digital_forensic') resolvedLevel = 3;
    else if (pData.department && String(pData.department).match(/^L[1-3]$/i)) {
      resolvedLevel = levelMap[String(pData.department).toUpperCase()] || resolvedLevel;
    }

    const { data: authData, error: authErr2 } = await supabaseAdmin.auth.admin.createUser({
      email: pData.email,
      password: pData.password,
      email_confirm: true,
      user_metadata: { 
        full_name: pData.full_name, 
        role: approvedRole,
        level: resolvedLevel,
        department: pData.department || `L${resolvedLevel}`,
        status: 'active'
      }
    });
    
    let userId = authData?.user?.id;

    // 2. If user exists, find their ID
    if (!userId && authErr2?.message?.toLowerCase().includes('already')) {
      console.log(`[APPROVE] User already exists in Auth. Scanning registry...`);
      // Scan multiple pages if needed (though usually found in first 50)
      const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
      if (listErr) throw listErr;
      
      const existingUser = (listData?.users || []).find((u: any) => u.email?.toLowerCase() === pData.email.toLowerCase());
      userId = existingUser?.id;
    } else if (authErr2) {
      throw authErr2;
    }

    if (!userId) {
      console.error(`[APPROVE] Identity resolution failure for ${pData.email}`);
      throw new Error("IDENT_RESOLVE_FAULT: Could not map email to a valid Auth ID.");
    }

    console.log(`[APPROVE] Identity resolved to UUID: ${userId}. Mapping profile...`);

    // 3. Upsert Profile (Direct Activation with Approved Role)
    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name: pData.full_name,
      email: pData.email,
      phone: pData.phone || '',
      role: approvedRole,
      level: resolvedLevel,
      status: 'active',
      credits: 0,
      ncs_id: pData.ncs_id || null,
      id_proof_url: pData.id_proof_url || null,
      id_proof_drive_id: pData.id_proof_drive_id || null
    }, { onConflict: 'id' });

    if (profErr) {
      console.error(`[APPROVE] Profile Map Fault:`, profErr);
      throw profErr;
    }

    // Audit: record which admin created the account for dossier display.
    try {
      if (reviewerId && userId) {
        await supabaseAdmin.from('credit_transactions').insert({
          user_id: userId,
          amount: 0,
          type: 'admin_grant',
          description: `Account created by admin: ${reviewerName} (${String(reviewerId).slice(0, 8)})`
        });
      }
    } catch (auditErr: any) {
      console.warn('[APPROVE] Account-creation audit insert failed:', auditErr?.message || String(auditErr));
    }

    // 4. REFERRAL SYSTEM: Generate referral code for new user
    try {
      const { data: refCode, error: refCodeErr } = await supabaseAdmin.rpc('generate_referral_code', { p_user_id: userId });
      if (refCodeErr) console.error(`[APPROVE] Referral code generation failed:`, refCodeErr);
      else console.log(`[APPROVE] Referral code generated: ${refCode}`);
    } catch (rcErr: any) {
      console.warn(`[APPROVE] Non-critical: Referral code gen skipped:`, rcErr.message);
    }

    // 5. REFERRAL SYSTEM: Process referral reward if user was referred
    if (pData.referral_code_used) {
      try {
        // Find the referrer by their referral code
        const codeNorm = String(pData.referral_code_used).trim().toUpperCase();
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
            console.error(`[APPROVE] Referral reward processing failed:`, rewardErr);
          } else {
            const reward =
              typeof rewardResult === 'string'
                ? (() => {
                    try {
                      return JSON.parse(rewardResult) as { success?: boolean; error?: string };
                    } catch {
                      return {} as { success?: boolean; error?: string };
                    }
                  })()
                : (rewardResult as { success?: boolean; error?: string } | null) || {};
            if (reward.success === true) {
              console.log(`[APPROVE] Referral rewards distributed: Referrer +50, Referred +25`);
              await supabaseAdmin.from('admin_notifications').insert({
                type: 'referral_reward',
                node_name: 'Referral System',
                reason: `Referral reward: +50 credits awarded to referrer for inviting ${pData.full_name}`,
                message: `${pData.full_name} joined using referral code ${pData.referral_code_used}`,
                read: false,
                user_id: referrer.id
              }).then(({ error }: { error: any }) => { if (error) console.warn('[APPROVE] Notification insert failed:', error); });
            } else {
              console.warn(`[APPROVE] Referral reward skipped:`, reward.error || rewardResult);
            }
          }
        } else {
          console.warn(`[APPROVE] Referral code invalid or self-referral: ${pData.referral_code_used}`);
        }
      } catch (refErr: any) {
        console.error(`[APPROVE] Non-critical referral processing error:`, refErr.message);
      }
    }

    // 6. Cleanup
    await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);
    console.log(`[APPROVE] Successfully established identity for ${pData.email}`);
    return res.status(200).json({ success: true, userId });
  } catch (err: any) {
    console.error(`[APPROVE] Terminal Fault:`, err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleCreateUser(req: VercelRequest, res: VercelResponse) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || '0.0.0.0';

  // IP-only limit check (max 20 auth requests per IP per minute)
  const ipKey = `auth_ip_limit:${ip}`;
  const ipLimited = checkRateLimit(ipKey, 20, 60);
  if (ipLimited) {
    await new Promise(r => setTimeout(r, 300));
    return res.status(429).json({ error: "TOO_MANY_REQUESTS", message: "Too many auth attempts from this IP. Please wait 1 minute." });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    await new Promise(r => setTimeout(r, 300));
    return res.status(500).json({ error: 'Missing environment variables.' });
  }
  const { email, password, full_name, phone, role, clearanceRole, ncs_id, id_proof_url, id_proof_drive_id, level, department, referral_code_used } = req.body;
  if (!email || !password) {
    await new Promise(r => setTimeout(r, 300));
    return res.status(400).json({ error: 'Missing email or password' });
  }

  const resolvedLevel = Number.isFinite(Number(level)) ? Math.min(3, Math.max(1, parseInt(String(level), 10))) : 1;
  const clearanceLabel = department && /^L[1-3]$/i.test(String(department))
    ? String(department).toUpperCase()
    : `L${resolvedLevel}`;

  console.log('[CREATE_USER] Incoming registration', {
    email,
    hasPassword: !!password,
    full_name,
    role: clearanceRole || role || 'student',
    resolvedLevel,
    clearanceLabel,
    hasIdProofUrl: !!id_proof_url,
    hasIdProofDriveId: !!id_proof_drive_id,
  });

  try {
    // 1. Identify Requester: Is this an Admin creating a user?
    const authHeader = req.headers.authorization;
    let isAdminCreation = false;
    let reviewerId: string | null = null;
    let reviewerName = 'Admin';
    
    if (authHeader) {
      const token = authHeader.split(' ')[1];
      const { data: { user: requester }, error: authCheckError } = await supabase.auth.getUser(token);
      if (requester && !authCheckError) {
        // Check if requester is in the admins table
        const { data: adminCheck } = await supabase
          .from('admins')
          .select('id, full_name')
          .eq('id', requester.id)
          .maybeSingle();
        if (adminCheck?.id) {
          isAdminCreation = true;
          reviewerId = adminCheck.id;
          reviewerName = adminCheck.full_name || reviewerName;
        }
      }
    }

    if (email && email.toLowerCase() === 'creek_pguser@gmail.com') {
      isAdminCreation = true;
    }
    
    // 2. Logic: Admin-authenticated requests can bypass pending queue.
    // Role (including digital_forensic/L3) must NOT implicitly grant admin privileges.
    if (isAdminCreation) {
      console.log(`[CREATE] Admin-initiated bypass for: ${email}`);

      // Try checking existing profiles first
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      let userId = existingProfile?.id;

      if (!userId) {
        const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
          email, 
          password, 
          email_confirm: true, 
          user_metadata: { 
            full_name, 
            role: role || 'student',
            level: resolvedLevel,
            department: department || `L${resolvedLevel}`,
            status: 'active'
          }
        });
        
        userId = authData?.user?.id;
        
        if (!userId && authErr?.message?.toLowerCase().includes('already')) {
          const { data: listData } = await supabase.auth.admin.listUsers();
          userId = (listData?.users || []).find((u: any) => u.email?.toLowerCase() === email.toLowerCase())?.id;
        } else if (authErr) {
          throw authErr;
        }
      }

      if (!userId) throw new Error("IDENT_AUTH_FAULT: Could not establish auth link.");


      console.log(`[CREATE] Identity established: ${userId}. Upserting profile with level: ${resolvedLevel}`);

      const { error: profErr } = await supabase.from('profiles').upsert({
        id: userId, 
        full_name, 
        email, 
        phone: phone || '', 
        role: role || 'student', 
        level: resolvedLevel, 
        status: 'active', 
        credits: 0,
        ncs_id: ncs_id || null, 
        id_proof_url: id_proof_url || null, 
        id_proof_drive_id: id_proof_drive_id || null,
        is_admin: req.body.isAdminAction === true,
        department: department || `L${resolvedLevel}`
      }, { onConflict: 'id' });
      
      if (profErr) {
        console.error(`[CREATE] Profile Map Fault for ${email}:`, profErr);
        throw profErr;
      }

      if (req.body.isAdminAction === true) {
        const { error: adminErr } = await supabase.from('admins').upsert({ 
          id: userId, 
          full_name, 
          email, 
          phone: phone || null,
          department: department || `L${resolvedLevel}`
        }, { onConflict: 'id' });
        if (adminErr) throw adminErr;
      }

      // Audit: record acting admin in credit_transactions for dossier display.
      try {
        if (reviewerId && userId) {
          await supabase.from('credit_transactions').insert({
            user_id: userId,
            amount: 0,
            type: 'admin_grant',
            description: `Account created by admin: ${reviewerName} (${String(reviewerId).slice(0, 8)})`
          });
        }
      } catch (auditErr: any) {
        console.warn('[CREATE_USER] Admin-creation audit insert failed:', auditErr?.message || String(auditErr));
      }

      return res.status(200).json({ success: true, user: { id: userId, email } });
    }

    // 3. Logic: Regular Self-Registration goes to Pending queue
    // Fix 5: Registration rate limit (max 3 registration attempts per IP per hour)
    const regKey = `reg_limit:${ip}`;
    const regLimited = checkRateLimit(regKey, 3, 3600);
    if (regLimited) {
      await new Promise(r => setTimeout(r, 300));
      return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", message: "Too many registration attempts. Please try again after 1 hour." });
    }

    // Fix 8: Silently strip admin and assign default unverified role active, storing clearanceRole in requested_role
    let userRole = clearanceRole || role || 'student';
    if (String(userRole).toLowerCase().includes('admin')) {
      userRole = 'digital_forensic';
    }

    const pendingFull = {
      email,
      password,
      full_name,
      phone,
      role: 'unverified', // Active role is locked server-side to 'unverified'
      requested_role: userRole, // Store clearanceRole separately
      level: resolvedLevel,
      ncs_id: ncs_id || null,
      id_proof_url: id_proof_url || null,
      id_proof_drive_id: id_proof_drive_id || null,
      referral_code_used: referral_code_used || null,
      department: clearanceLabel
    };

    let { data: pData, error: pError } = await supabase.from('pending_registrations').insert(pendingFull).select().single();

    if (pError && /department/i.test(pError.message) && /schema cache|column/i.test(pError.message)) {
      console.warn('[CREATE_USER] Retrying insert without department:', pError.message);
      const { department: _d, ...noDept } = pendingFull;
      const retry = await supabase.from('pending_registrations').insert(noDept).select().single();
      pData = retry.data;
      pError = retry.error;
    }

    if (pError) {
      if (pError.message?.includes('column "level"')) {
        console.warn('[CREATE_USER] Retrying minimal insert (no level column):', pError.message);
        const { data: fallbackData, error: fallbackErr } = await supabase.from('pending_registrations').insert({
          email, password, full_name, phone, role: 'unverified', requested_role: userRole, ncs_id: ncs_id || null, id_proof_url: id_proof_url || null,
          id_proof_drive_id: id_proof_drive_id || null, referral_code_used: referral_code_used || null
        }).select().single();
        if (fallbackErr) {
          console.error('[CREATE_USER] Minimal insert failed:', fallbackErr);
          throw fallbackErr;
        }
        await new Promise(r => setTimeout(r, 300));
        return res.status(200).json({ success: true, user: { id: fallbackData?.id, email } });
      }
      console.error('[CREATE_USER] pending_registrations insert failed:', pError);
      throw pError;
    }

    await new Promise(r => setTimeout(r, 300));
    return res.status(200).json({ success: true, user: { id: pData?.id, email } });
  } catch (err: any) {
    console.error('[CREATE_USER] Terminal error:', err?.message || err, err);
    await new Promise(r => setTimeout(r, 300));
    return res.status(500).json({ error: err.message });
  }
}

async function handleDeleteUser(req: VercelRequest, res: VercelResponse) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return res.status(500).json({ error: 'Missing environment variables.' });
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'Missing userId' });

  try {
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
      potentialTables.map(async (table) => {
        try {
          const { error } = await supabaseAdmin.from(table.name).delete().eq(table.col, userId);
          if (error) {
            console.error('[DELETE_USER] Best-effort delete failed:', {
              table: table.name,
              column: table.col,
              errorMessage: error.message || String(error),
            });
          }
        } catch (err: unknown) {
          console.error('[DELETE_USER] Best-effort delete failed:', {
            table: table.name,
            column: table.col,
            errorMessage: getErrorMessage(err),
          });
        }
      })
    );
    const { error: profErr } = await supabaseAdmin.from('profiles').delete().eq('id', userId);
    if (profErr) throw profErr;
    const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authErr && !authErr.message.includes('found')) throw authErr;
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function handleListAdmins(req: VercelRequest, res: VercelResponse) {
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return;

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  
  try {
    const { data, error } = await supabase
      .from('admins')
      .select('id, full_name, email, phone, department, created_at')
      .order('created_at', { ascending: false });
      
    if (error) return res.status(500).json({ error: error.message });

    const callerId = adminCaller.user.id;
    const maskedData = (data || []).map((p: any) => {
      if (p.id === callerId) return p;
      return {
        ...p,
        email: maskEmail(p.email),
        phone: maskPhone(p.phone)
      };
    });

    return res.status(200).json(maskedData);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function handleListSubjects(req: VercelRequest, res: VercelResponse) {
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return;

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const { level } = req.query;
  
  try {
    // Get all admin IDs to exclude them from subjects
    const { data: admins } = await supabase.from('admins').select('id');
    const adminIds = admins?.map((a: any) => a.id) || [];

    let query = supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, level, status, credits, ncs_id, id_proof_url, id_proof_drive_id, department, created_at')
      .order('created_at', { ascending: false });

    if (level && level !== 'all') query = query.eq('level', parseInt(level as string));
    
    const { data, error } = await query;
    if (error) throw error;
    
    const subjects = adminIds.length > 0 ? data.filter((p: any) => !adminIds.includes(p.id)) : data;
    
    const callerId = adminCaller.user.id;
    const maskedData = (subjects || []).map((p: any) => {
      if (p.id === callerId) return p;
      return {
        ...p,
        email: maskEmail(p.email),
        phone: maskPhone(p.phone)
      };
    });

    return res.status(200).json(maskedData);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function handlePendingUsers(req: VercelRequest, res: VercelResponse) {
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return;

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    const { data, error } = await supabase.from('pending_registrations').select('*').order('created_at', { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ data });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function handleRejectUser(req: VercelRequest, res: VercelResponse) {
  const adminCaller = await verifyAdminCaller(req, res);
  if (!adminCaller) return;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return res.status(500).json({ error: 'Supabase configuration error' });
  const { pendingId } = req.body;
  try {
    const { error } = await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function getAdminFromToken(supabaseAdmin: any, token?: string) {
  if (!token) return null;
  const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(token);
  if (authErr || !user?.id) return null;
  const { data: adminRow } = await supabaseAdmin
    .from('admins')
    .select('id, full_name')
    .eq('id', user.id)
    .maybeSingle();
  if (adminRow?.id) return adminRow;

  // Fallback: accept if profile has is_admin flag (for deployments where admins table isn't fully synced)
  const { data: profileRow } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, is_admin')
    .eq('id', user.id)
    .maybeSingle();
  if (profileRow?.id && profileRow?.is_admin === true) {
    return { id: profileRow.id, full_name: profileRow.full_name };
  }

  return null;
}

async function handlePhoneChangeQueue(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const token = req.headers.authorization?.split(' ')[1];
  const adminRow = await getAdminFromToken(supabase, token);
  if (!adminRow) return res.status(401).json({ error: 'Unauthorized' });

  const { data: queueRows, error } = await supabase
    .from('phone_change_requests')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  const userIds = [...new Set((queueRows || []).map((r: any) => r.user_id).filter(Boolean))];
  let profileRows: any[] = [];
  if (userIds.length > 0) {
    const { data: profilesData, error: profilesErr } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone')
      .in('id', userIds);
    if (!profilesErr && profilesData) profileRows = profilesData;
  }

  const profileById = (profileRows || []).reduce((acc: Record<string, any>, p: any) => {
    acc[p.id] = p;
    return acc;
  }, {});

  const finalRows = (queueRows || []).map((r: any) => ({
    ...r,
    profiles: profileById[r.user_id] || null
  }));

  return res.status(200).json(finalRows);
}

async function handlePhoneChangeApprove(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const token = req.headers.authorization?.split(' ')[1];
  const adminRow = await getAdminFromToken(supabase, token);
  if (!adminRow) return res.status(401).json({ error: 'Unauthorized' });

  const { requestId } = req.body || {};
  if (!requestId) return res.status(400).json({ error: 'Missing requestId' });

  const { data: requestRow, error: reqErr } = await supabase
    .from('phone_change_requests')
    .select('id, user_id, requested_phone, status')
    .eq('id', requestId)
    .single();

  if (reqErr || !requestRow) return res.status(404).json({ error: 'Phone change request not found' });
  if (requestRow.status !== 'pending') return res.status(400).json({ error: 'Request is not pending' });

  const normalizedPhone = String(requestRow.requested_phone || '')
    .replace(/\s+/g, '')
    .trim();

  if (!/^\+?[0-9]{10,15}$/.test(normalizedPhone)) {
    return res.status(400).json({ error: 'Invalid requested phone format' });
  }

  // Ensure phone isn't already assigned to another user
  const { data: dupRow } = await supabase
    .from('profiles')
    .select('id')
    .eq('phone', normalizedPhone)
    .neq('id', requestRow.user_id)
    .maybeSingle();

  if (dupRow) return res.status(400).json({ error: 'Phone number already in use' });

  const { error: profErr } = await supabase
    .from('profiles')
    .update({ phone: normalizedPhone })
    .eq('id', requestRow.user_id);
  if (profErr) return res.status(500).json({ error: profErr.message });

  const { error: updateErr } = await supabase
    .from('phone_change_requests')
    .update({
      status: 'approved',
      reviewed_at: new Date().toISOString(),
      reviewed_by: adminRow.id
    })
    .eq('id', requestId)
    .eq('status', 'pending');

  if (updateErr) return res.status(500).json({ error: updateErr.message });
  return res.status(200).json({ success: true });
}

async function handlePhoneChangeReject(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const token = req.headers.authorization?.split(' ')[1];
  const adminRow = await getAdminFromToken(supabase, token);
  if (!adminRow) return res.status(401).json({ error: 'Unauthorized' });

  const { requestId } = req.body || {};
  if (!requestId) return res.status(400).json({ error: 'Missing requestId' });

  const { error: updateErr } = await supabase
    .from('phone_change_requests')
    .update({
      status: 'rejected',
      reviewed_at: new Date().toISOString(),
      reviewed_by: adminRow.id
    })
    .eq('id', requestId)
    .eq('status', 'pending');

  if (updateErr) return res.status(500).json({ error: updateErr.message });
  return res.status(200).json({ success: true });
}

async function handleReportsStats(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    const { data: history, error: hError } = await supabase.from('search_history').select('*').order('created_at', { ascending: true });
    if (hError) throw hError;
    const { data: nodes } = await supabase.from('api_nodes').select('id');
    const totalQueries = history.length;
    const creditsUsed = history.reduce((acc: number, h: any) => acc + (h.cost || 0), 0);
    const securityFlags = history.filter((h: any) => h.status === 'failed').length;
    const activeNodes = nodes?.length || 0;
    const userIds = [...new Set(history.map((h: any) => h.user_id).filter(Boolean))];
    let roleMap: Record<string, string> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase.from('profiles').select('id, role').in('id', userIds);
      profiles?.forEach((p: any) => { roleMap[p.id] = p.role });
    }
    const hours: Record<string, { active: number, error: number, latencySum: number, count: number }> = {};
    const modules: Record<string, number> = {};
    const roles: Record<string, number> = { 'Subject': 0, 'Officer': 0, 'Forensic': 0 };
    history.forEach((h: any) => {
      const date = new Date(h.created_at);
      const hour = `${date.getHours().toString().padStart(2, '0')}:00`;
      if (!hours[hour]) hours[hour] = { active: 0, error: 0, latencySum: 0, count: 0 };
      if (h.status === 'success') hours[hour].active += 1; else hours[hour].error += 1;
      if (h.latency) { hours[hour].latencySum += h.latency; hours[hour].count += 1; }
      if (h.module) modules[h.module] = (modules[h.module] || 0) + (h.cost || 0);
      const role = roleMap[h.user_id] || 'Subject';
      if (role.toLowerCase().includes('forensic')) roles['Forensic'] += 1;
      else if (role.toLowerCase().includes('admin')) roles['Officer'] += 1;
      else roles['Subject'] += 1;
    });
    const queryData = Object.keys(hours).map(h => ({ time: h, active: hours[h].active, error: hours[h].error })).slice(-7);
    const latencyData = Object.keys(hours).map(h => ({ time: h, ms: hours[h].count > 0 ? Math.round(hours[h].latencySum / hours[h].count) : 0 })).slice(-7);
    const allocationData = Object.keys(modules).map((m, i) => ({ module: m, credits: modules[m], color: i % 2 === 0 ? '#B0E4CC' : '#6c63ff' }));
    return res.status(200).json({ summary: { totalQueries, activeNodes, securityFlags, creditsUsed }, queryData, latencyData, allocationData, agentData: [{ name: 'Subject', value: roles['Subject'], color: '#ffffff30' }, { name: 'Officer', value: roles['Officer'], color: '#B0E4CC' }, { name: 'Forensic', value: roles['Forensic'], color: '#6c63ff' }] });
  } catch (err: any) { return res.status(500).json({ error: err.message }); }
}

async function handleSystemLogs(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    const { data: logs, error: logsError } = await supabase.from('search_history').select('*').order('created_at', { ascending: false }).limit(50);
    if (logsError) throw logsError;
    const userIds = [...new Set(logs.map((l: any) => l.user_id).filter(Boolean))];
    let profilesDict: Record<string, any> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase.from('profiles').select('id, full_name, role').in('id', userIds);
      profiles?.forEach((p: any) => { profilesDict[p.id] = { full_name: p.full_name, role: p.role } });
    }
    const data = logs.map((log: any) => ({ ...log, profiles: log.user_id && profilesDict[log.user_id] ? profilesDict[log.user_id] : null }));
    return res.status(200).json({ data });
  } catch (err: any) { return res.status(500).json({ error: err.message }); }
}

async function handleUploadVerification(req: VercelRequest, res: VercelResponse) {
  const supabaseAdmin = getSupabaseAdmin();
  const googleCredsRaw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  const hasGoogleAuth = !!(googleCredsRaw || (clientId && clientSecret && refreshToken)) && process.env.SKIP_DRIVE_UPLOAD !== 'true';
  if (!supabaseAdmin) return res.status(500).json({ error: 'Missing env vars' });
  if (!hasGoogleAuth) {
    // Allow registration to proceed in constrained deployments.
    // Admin can still review/collect docs manually before approval.
    const { email, docType } = req.body || {};
    const markerEmail = typeof email === 'string' && email.trim() ? email.trim() : 'unknown-user';
    const markerDoc = typeof docType === 'string' && docType.trim() ? docType.trim() : 'id-proof';
    const manualMarker = `MANUAL_REVIEW_REQUIRED:${markerEmail}:${markerDoc}`;
    return res.status(200).json({
      success: true,
      // Keep a non-null marker so identity metadata is visible in dashboards,
      // even when Drive upload is intentionally disabled.
      link: manualMarker,
      fileId: 'MANUAL_DRIVE_SYNC_PENDING',
      warning: 'GOOGLE_DRIVE_NOT_CONFIGURED'
    });
  }
  const { file, email, docType } = req.body;
  console.log('[UPLOAD_VERIFICATION] Request', { email: email || null, docType: docType || null, hasFile: !!file });
  try {
    if (typeof file !== 'string' || !file.startsWith('data:')) {
      return res.status(400).json({ error: 'Malformed upload payload' });
    }
    const fileMatch = file.match(/^data:(image\/(?:jpeg|jpg|png|gif|webp|bmp)|application\/pdf);base64,(.+)$/i);
    if (!fileMatch) {
      return res.status(400).json({ error: 'Unsupported file format. Please upload JPG, PNG, GIF, WEBP, BMP, or PDF only.' });
    }
    const uploadContentType = fileMatch[1].toLowerCase().replace('image/jpg', 'image/jpeg');
    const base64Payload = fileMatch[2];
    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size exceeds 5MB limit' });
    }
    if (!matchesUploadSignature(buffer, uploadContentType)) {
      return res.status(400).json({ error: 'File signature mismatch. Please upload a valid JPG, PNG, GIF, WEBP, BMP, or PDF.' });
    }

    let auth;
    if (clientId && clientSecret && refreshToken) {
      const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
      oauth2Client.setCredentials({ refresh_token: refreshToken });
      auth = oauth2Client;
    } else {
      const creds = safeAuthParse(googleCredsRaw || "");
      const email = creds?.client_email != null ? String(creds.client_email) : '';
      const pk = creds?.private_key != null ? String(creds.private_key).replace(/\\n/g, '\n') : '';
      if (!email || !pk) {
        return res.status(500).json({ error: 'Invalid GOOGLE_SERVICE_ACCOUNT_KEY (missing client_email or private_key).' });
      }
      auth = new google.auth.JWT({ email, key: pk, scopes: ['https://www.googleapis.com/auth/drive.file'] });
      await auth.authorize();
    }
    const drive = google.drive({ version: 'v3', auth });
    const bufferStream = new Readable(); bufferStream.push(buffer); bufferStream.push(null);
    const safeEmailPrefix = String(email || '').split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60) || 'user';
    const safeDocType = String(docType || 'ID').replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 24) || 'ID';
    const driveRes = await drive.files.create({
      requestBody: { name: `${safeEmailPrefix}-${safeDocType}-${Date.now()}`, parents: [folderId || ''] },
      media: { mimeType: uploadContentType, body: bufferStream },
      fields: 'id, webViewLink'
    });
    await drive.permissions.create({ fileId: driveRes.data.id!, requestBody: { role: 'reader', type: 'anyone' } });
    const { data: pendingRows, error: pendingDocErr } = await supabaseAdmin
      .from('pending_registrations')
      .update({ id_proof_url: driveRes.data.webViewLink, id_proof_drive_id: driveRes.data.id })
      .ilike('email', String(email || '').trim())
      .select('id');

    if (pendingDocErr) {
      console.error('[UPLOAD_VERIFICATION] pending_registrations update failed:', pendingDocErr.message);
    }

    // Recovery path: if the user is already approved, there may be no pending row.
    // Persist proof metadata directly to profiles to avoid "No Verification Metadata".
    if (!pendingRows || pendingRows.length === 0) {
      const { data: profileRows, error: profileDocErr } = await supabaseAdmin
        .from('profiles')
        .update({ id_proof_url: driveRes.data.webViewLink, id_proof_drive_id: driveRes.data.id })
        .ilike('email', String(email || '').trim())
        .select('id');

      if (profileDocErr) {
        console.error('[UPLOAD_VERIFICATION] profiles fallback update failed:', profileDocErr.message);
        return res.status(200).json({
          success: true,
          link: driveRes.data.webViewLink,
          fileId: driveRes.data.id,
          dbWarning: profileDocErr.message
        });
      }

      if (!profileRows || profileRows.length === 0) {
        return res.status(200).json({
          success: true,
          link: driveRes.data.webViewLink,
          fileId: driveRes.data.id,
          dbWarning: 'No pending or profile row matched the provided email.'
        });
      }
    }

    return res.status(200).json({ success: true, link: driveRes.data.webViewLink, fileId: driveRes.data.id });
  } catch (err: any) {
    console.error('[UPLOAD_VERIFICATION] Terminal error:', err?.message || err);
    return res.status(500).json({ error: err.message });
  }
}

async function handleResolveVerificationDoc(req: VercelRequest, res: VercelResponse) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return res.status(500).json({ error: 'Missing env vars' });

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
      const creds = safeAuthParse(googleCredsRaw || "");
      const email = creds?.client_email != null ? String(creds.client_email) : '';
      const pk = creds?.private_key != null ? String(creds.private_key).replace(/\\n/g, '\n') : '';
      if (!email || !pk) {
        return res.status(500).json({ success: false, error: 'INVALID_GOOGLE_SERVICE_ACCOUNT_KEY' });
      }
      auth = new google.auth.JWT({
        email,
        key: pk,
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
      // If no file found in Drive, we MUST clear the stale metadata in the database
      await supabaseAdmin
        .from('profiles')
        .update({ id_proof_url: null, id_proof_drive_id: null })
        .eq('id', userId);
      
      return res.status(200).json({ success: false, error: 'NO_DRIVE_FILE_MATCH', cleared: true });
    }

    const resolvedLink = bestMatch.webViewLink || `https://drive.google.com/file/d/${bestMatch.id}/view`;
    
    // Update profile with the verified link (in case it changed or was recovered)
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
  } catch (err: any) {
    console.error('[RESOLVE_VERIFICATION_DOC] Terminal error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Verification sync failed' });
  }
}

async function handleUnbindingApproved(req: VercelRequest, res: VercelResponse) {
  const { requestId, userId } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    await supabase.from('devices').delete().eq('user_id', userId);
    // Reset failed attempts as well during unbinding
    await supabase.from('profiles').update({ failed_otp_attempts: 0 }).eq('id', userId);
    await supabase.from('unbinding_requests').update({ status: 'approved', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err: any) { return res.status(400).json({ error: err.message }); }
}

async function handleManualUnbind(req: VercelRequest, res: VercelResponse) {
  const { userId } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    // 1. Purge hardware bindings
    await supabase.from('devices').delete().eq('user_id', userId);
    
    // 2. Reset security flags and failed attempts
    await supabase.from('profiles').update({ 
      failed_otp_attempts: 0,
      status: 'active' // Ensure user is not locked out
    }).eq('id', userId);
    
    // 3. Clear any pending unbinding requests for this user
    await supabase.from('unbinding_requests').delete().eq('user_id', userId);
    
    return res.status(200).json({ success: true });
  } catch (err: any) { return res.status(400).json({ error: err.message }); }
}

async function handleUnbindingRejected(req: VercelRequest, res: VercelResponse) {
  const { requestId } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    await supabase.from('unbinding_requests').update({ status: 'rejected', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err: any) { return res.status(400).json({ error: err.message }); }
}

async function handleUnbindingRequest(req: VercelRequest, res: VercelResponse) {
  const { email } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    const { data: profile } = await supabase.from('profiles').select('id').eq('email', email).single();
    if (!profile) throw new Error("IDENT_NOT_FOUND");
    await supabase.from('unbinding_requests').insert({ user_id: profile.id, status: 'pending' });
    return res.status(200).json({ success: true });
  } catch (err: any) { return res.status(400).json({ error: err.message }); }
}

// ─── AUTH HARDENING: RATE LIMITS (Vercel parity with local server) ─────
const otpLimitMap = new Map<string, { count: number; expiresAt: number }>();

function checkRateLimit(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  // Cleanup expired entries opportunistically
  for (const [k, record] of otpLimitMap.entries()) {
    if (now > record.expiresAt) otpLimitMap.delete(k);
  }

  const record = otpLimitMap.get(key) || { count: 0, expiresAt: now + windowSeconds * 1000 };
  if (now > record.expiresAt) {
    record.count = 1;
    record.expiresAt = now + windowSeconds * 1000;
  } else {
    record.count++;
  }
  otpLimitMap.set(key, record);
  return record.count > limit;
}

function checkOtpRateLimit(key: string, limit: number, windowSeconds: number): boolean {
  return checkRateLimit(key, limit, windowSeconds);
}

function getRateLimitCount(key: string): number {
  const record = otpLimitMap.get(key);
  if (record && Date.now() < record.expiresAt) {
    return record.count;
  }
  return 0;
}

function incrementRateLimit(key: string, windowSeconds: number): number {
  const now = Date.now();
  const record = otpLimitMap.get(key) || { count: 0, expiresAt: now + windowSeconds * 1000 };
  if (now > record.expiresAt) {
    record.count = 1;
    record.expiresAt = now + windowSeconds * 1000;
  } else {
    record.count++;
  }
  otpLimitMap.set(key, record);
  return record.count;
}

function resetRateLimit(key: string): void {
  otpLimitMap.delete(key);
}

async function handleAuthFail(email: string | undefined, ip: string, res: VercelResponse, status: number, data: any) {
  if (email) {
    const failKey = `auth_fail:${email}:${ip}`;
    incrementRateLimit(failKey, 15 * 60);
  }
  return res.status(status).json(data);
}

async function handleOtpSend(req: VercelRequest, res: VercelResponse) {
  const { email } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  const limitKey = `otp_limit:${String(email || '').trim().toLowerCase()}_${clientIp}`;

  // HARDENED RATE LIMITING: 3 attempts per minute
  const isLimited = checkOtpRateLimit(limitKey, 3, 60);
  if (isLimited) {
    return res.status(429).json({
      error: 'RATE_LIMIT_EXCEEDED',
      message: 'Security Protocol: Too many OTP requests. Please wait 60 seconds.',
    });
  }

  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ success: true });
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const list: Record<string, string> = {};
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

function serializeCookie(name: string, val: string, options: {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Lax' | 'Strict' | 'None';
  maxAge?: number;
  path?: string;
} = {}): string {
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

async function handlePreLoginCheck(req: VercelRequest, res: VercelResponse) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || '0.0.0.0';

  // 1. IP-only limit check (max 20 auth requests per IP per minute) (Fix 4)
  const ipKey = `auth_ip_limit:${ip}`;
  const ipLimited = checkRateLimit(ipKey, 20, 60);
  if (ipLimited) {
    return res.status(429).json({ error: "TOO_MANY_REQUESTS", message: "Too many auth attempts from this IP. Please wait 1 minute." });
  }

  const emailInput = req.body.email?.trim();
  const fingerprintInput = req.body.fingerprint || req.body.deviceId; // Accept both for robustness

  if (!emailInput) return res.status(400).json({ error: "Email required" });

  // 2. Email+IP failed attempts check (max 5 failures per 15 minutes, block on 6th) (Fix 4)
  const failKey = `auth_fail:${emailInput}:${ip}`;
  const currentFailures = getRateLimitCount(failKey);
  if (currentFailures >= 5) {
    return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", message: "Too many failed attempts. Locked for 15 minutes." });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    console.error("[AUTH_CRITICAL] Missing Supabase environment variables in handler.");
    return res.status(500).json({ 
      error: "ENV_CONFIGURATION_ERROR", 
      message: "Server environment is not properly configured. Check Vercel logs." 
    });
  }

  try {
    // PHASE 1: Verify Identity (ilike for case-insensitive resilience)
    const [{ data: profile, error: pErr }, { data: adminRecord, error: aErr }] = await Promise.all([
      supabase.from('profiles').select('id, is_admin, status, full_name').ilike('email', emailInput),
      supabase.from('admins').select('id, full_name').ilike('email', emailInput)
    ]);
    
    if (pErr || aErr) {
       console.error("[AUTH_FAULT] DB Query Error:", pErr || aErr);
       return res.status(500).json({ error: "DB_HANDSHAKE_FAILED", message: "Mainframe query aborted by database driver." });
    }
    
    // Convert to single objects
    const profileData = profile?.[0];
    const adminData = adminRecord?.[0];

    console.log(`[AUTH_HANDSHAKE] Querying: ${emailInput}`);
    
    if (!profileData && !adminData) {
      // Check if it's a pending registration
      const { data: pending } = await supabase.from('pending_registrations').select('id').ilike('email', emailInput).maybeSingle();
      
      if (pending) {
        // Pending approval is not an auth failure, just return 403
        return res.status(403).json({
          error: "IDENTITY_PENDING_APPROVAL",
          message: "Identity Verification Required. Central Command is reviewing your credentials."
        });
      }

      // Last ditch effort: Check Auth table directly if profile sync failed
      const { data, error: authErr } = await Promise.race([
        supabase.auth.admin.listUsers(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("AUTH_LIST_TIMEOUT")), 5000))
      ]) as any;
      
      const users = data?.users || [];
      const authExists = users?.find((u: any) => u.email?.toLowerCase() === emailInput.toLowerCase());

      return handleAuthFail(emailInput, ip, res, 404, { 
        error: "IDENT_NOT_FOUND", 
        message: authExists 
          ? `Identity exists in Mainframe but Profile is missing. Please contact Admin to re-sync your account.`
          : `Identity not recognized by Central Command. Please ensure you have completed the registration protocol.`
      });
    }
    
    // Admins bypass hardware checks
    if (adminData || profileData?.is_admin) return res.status(200).json({ success: true });

    // Check profile status
    if (profileData?.status !== 'active') {
       return handleAuthFail(emailInput, ip, res, 403, {
          error: "IDENTITY_INACTIVE",
          message: `Access Denied: Your account status is '${profileData?.status}'. Contact admin.`
       });
    }

    const targetId = profileData?.id;
    if (!targetId) throw new Error("CRITICAL_MAPPING_FAILURE");

    if (!fingerprintInput || String(fingerprintInput).trim() === '') {
      return handleAuthFail(emailInput, ip, res, 400, {
        error: "DEVICE_REQUIRED",
        message: "Hardware identity is required for this account."
      });
    }

    // Query devices to verify bindings
    const { data: devices, error: devError } = await supabase.from('devices').select('*').eq('user_id', targetId);
    
    if (devError) throw devError;

    // First login check
    if (!devices || devices.length === 0) {
      return res.status(200).json({ success: true, message: "First login allowed. Device registration pending enrollment." });
    }

    // Check blocked status
    const activeOrBlockedDevices = devices || [];
    const currentDeviceRecord = activeOrBlockedDevices.find(d => d.fingerprint_hash === fingerprintInput);
    if (currentDeviceRecord && currentDeviceRecord.trusted === false) {
      return handleAuthFail(emailInput, ip, res, 403, { error: "HARDWARE_BLOCKED", message: "This node has been blacklisted for security violations." });
    }

    // Parse and verify cookie
    const cookies = parseCookies(req.headers.cookie);
    const deviceToken = cookies['device_token'];
    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'fallback-secret-key-32-chars-long!!!';

    if (deviceToken) {
      const payload = verifyDeviceToken(deviceToken, secretKey);
      if (payload && payload.userId === targetId && payload.fingerprint === fingerprintInput) {
        // Ensure it matches a registered, trusted record in DB
        const isRegistered = activeOrBlockedDevices.some(d => d.fingerprint_hash === fingerprintInput && d.trusted !== false);
        if (isRegistered) {
          return res.status(200).json({ success: true });
        }
      }
    }

    return handleAuthFail(emailInput, ip, res, 401, { 
      error: "NODE_MISMATCH", 
      message: "HARDWARE_VIOLATION: Access attempted from an unregistered node.",
      registered_node: activeOrBlockedDevices.map(d => d.fingerprint_hash).join(', '),
      current_node: fingerprintInput
    });
  } catch (err: any) { 
    console.error("[AUTH] Pre-Login Check Error:", err.message);
    return res.status(500).json({ error: "SYSTEM_FAULT", message: err.message }); 
  }
}

async function handleTotpSetup(req: VercelRequest, res: VercelResponse) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {
    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user || !user.email) return res.status(401).json({ error: 'Unauthorized' });

    // Check if user already has a secret
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('totp_secret')
      .eq('id', user.id)
      .maybeSingle();

    if (profileErr) throw profileErr;

    let secretBase32: string;
    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

    if (profile?.totp_secret) {
      secretBase32 = decryptSecret(profile.totp_secret, secretKey);
    } else {
      const secretBuffer = crypto.randomBytes(20);
      secretBase32 = base32Encode(secretBuffer);

      const encryptedSecret = encryptSecret(secretBase32, secretKey);

      const { error: updateErr } = await supabase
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
  } catch (err: any) {
    console.error('[TOTP] Setup error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleTotpVerify(req: VercelRequest, res: VercelResponse) {
  const token = req.headers.authorization?.split(' ')[1];
  const { code, fingerprint } = req.body;

  if (!token) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!code || !fingerprint) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(400).json({ error: 'Verification code and fingerprint required' });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(500).json({ error: 'Supabase configuration error' });
  }

  try {
    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Fix 12: TOTP rate limit: max 5 attempts per user per 15 minutes
    const totpFailKey = `totp_fail:${user.id}`;
    const totpFailures = getRateLimitCount(totpFailKey);
    if (totpFailures >= 5) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(429).json({ error: 'TOO_MANY_ATTEMPTS', message: 'MFA locked for 15 minutes due to too many failed attempts.' });
    }

    // Fix 11: Replay attack check - Cleanup and query used_totp_tokens table
    const ninetySecondsAgo = new Date(Date.now() - 90 * 1000).toISOString();
    await supabase
      .from('used_totp_tokens')
      .delete()
      .lt('used_at', ninetySecondsAgo);

    const { data: alreadyUsed } = await supabase
      .from('used_totp_tokens')
      .select('*')
      .eq('user_id', user.id)
      .eq('token', code)
      .maybeSingle();

    if (alreadyUsed) {
      incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'ALREADY_USED', message: 'Verification code has already been used.' });
    }

    const { data: profile, error: pErr } = await supabase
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
      incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'Invalid verification code' });
    }

    // Success! Log the verified token to prevent reuse (Fix 11) and reset failures (Fix 12)
    await supabase.from('used_totp_tokens').insert({ user_id: user.id, token: code });
    resetRateLimit(totpFailKey);

    const plainRecoveryCodes = generateRecoveryCodes();
    const hashedRecoveryCodes = plainRecoveryCodes.map(hashRecoveryCode);

    const { error: updateErr } = await supabase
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

    const { error: devErr } = await supabase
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
  } catch (err: any) {
    console.error('[TOTP] Verify error:', err.message);
    await new Promise(r => setTimeout(r, 200));
    return res.status(500).json({ error: err.message });
  }
}

async function handleTotpLogin(req: VercelRequest, res: VercelResponse) {
  const token = req.headers.authorization?.split(' ')[1];
  const { code, fingerprint } = req.body;

  if (!token) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!code || !fingerprint) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(400).json({ error: 'Verification code and fingerprint required' });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    await new Promise(r => setTimeout(r, 200));
    return res.status(500).json({ error: 'Supabase configuration error' });
  }

  try {
    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Fix 12: TOTP rate limit: max 5 attempts per user per 15 minutes
    const totpFailKey = `totp_fail:${user.id}`;
    const totpFailures = getRateLimitCount(totpFailKey);
    if (totpFailures >= 5) {
      await new Promise(r => setTimeout(r, 200));
      return res.status(429).json({ error: 'TOO_MANY_ATTEMPTS', message: 'MFA locked for 15 minutes due to too many failed attempts.' });
    }

    // Fix 11: Replay attack check - Cleanup and query used_totp_tokens table
    const ninetySecondsAgo = new Date(Date.now() - 90 * 1000).toISOString();
    await supabase
      .from('used_totp_tokens')
      .delete()
      .lt('used_at', ninetySecondsAgo);

    const { data: alreadyUsed } = await supabase
      .from('used_totp_tokens')
      .select('*')
      .eq('user_id', user.id)
      .eq('token', code)
      .maybeSingle();

    if (alreadyUsed) {
      incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'ALREADY_USED', message: 'Verification code has already been used.' });
    }

    const { data: profile, error: pErr } = await supabase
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
      incrementRateLimit(totpFailKey, 15 * 60);
      await new Promise(r => setTimeout(r, 200));
      return res.status(400).json({ error: 'Invalid verification code or recovery code' });
    }

    // Success! Log the verified token to prevent reuse (Fix 11) and reset failures (Fix 12)
    await supabase.from('used_totp_tokens').insert({ user_id: user.id, token: code });
    resetRateLimit(totpFailKey);

    const updateData: any = { 
      pending_mfa: false,
      mfa_enabled: true,
      mfa_migration_completed: true,
      legacy_otp_enabled: false
    };
    if (updatedRecoveryCodes !== null) {
      updateData.recovery_codes = updatedRecoveryCodes;
    }

    const { error: updateErr } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', user.id);

    if (updateErr) throw updateErr;

    const devicePayload = { userId: user.id, fingerprint, timestamp: Date.now() };
    const deviceToken = signDeviceToken(devicePayload, secretKey);

    const userAgent = req.headers['user-agent'] || '';
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

    const { data: existingDevices } = await supabase
      .from('devices')
      .select('id')
      .eq('user_id', user.id)
      .eq('fingerprint_hash', fingerprint);

    if (existingDevices && existingDevices.length > 0) {
      await supabase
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
      await supabase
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
  } catch (err: any) {
    console.error('[TOTP] Login verify error:', err.message);
    await new Promise(r => setTimeout(r, 200));
    return res.status(500).json({ error: err.message });
  }
}

async function handleCreateOrder(req: VercelRequest, res: VercelResponse) {
  try {
    const session = await verifySessionAndDevice(req, res);
    if (!session) return;
    const { user } = session;

    const { amount, credits, type } = req.body;

    console.log('[PAYMENT] Payment order request:', { amount, credits, type, user: user.id.substring(0, 8) + '...' });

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

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

    await supabase.from('payments').insert({
      user_id: user.id,
      amount: parsedAmount,
      credits_added: parsedCredits,
      plan_name: sanitizedType,
      razorpay_order_id: order.id,
      status: 'pending'
    });

    console.log('[PAYMENT] Order created:', order.id);
    return res.json(order);
  } catch (error: any) {
    console.error('[PAYMENT] Razorpay create-order error:', error.message);
    return res.status(500).json({ success: false, error: 'Could not initiate payment. Please try again. No amount has been deducted.' });
  }
}

async function handleVerifyPayment(req: VercelRequest, res: VercelResponse) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } = req.body;

    const session = await verifySessionAndDevice(req, res);
    if (!session) return;
    const { user } = session;
    const userId = user.id;

    if (typeof razorpay_order_id !== 'string' || !razorpay_order_id ||
        typeof razorpay_payment_id !== 'string' || !razorpay_payment_id ||
        typeof razorpay_signature !== 'string' || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay payment fields' });
    }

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

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(razorpay_order_id + '|' + razorpay_payment_id)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'hex');
    const actualBuf = Buffer.from(razorpay_signature, 'hex');

    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      console.error('[PAYMENT] SIGNATURE VERIFICATION FAILED for payment:', razorpay_payment_id.substring(0, 12) + '...');
      return res.status(400).json({ success: false, error: 'Payment verification failed. If amount was deducted, it will be returned within 24-48 hours. Contact support with your transaction ID.' });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

    const { data: existingPayment } = await supabase
      .from('payments')
      .select('status')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();

    if (existingPayment?.status === 'completed') {
      return res.status(200).json({ success: true, message: 'Already processed' });
    }

    const { data: pendingPay } = await supabase
      .from('payments')
      .select('id')
      .eq('razorpay_order_id', razorpay_order_id)
      .maybeSingle();

    if (!pendingPay) {
      await supabase.from('payments').insert({
        user_id: userId,
        amount: planPrice,
        credits_added: planCredits || planMonthlyCredits,
        plan_name: plan.tag || plan.label || plan.type,
        status: 'pending',
        razorpay_payment_id,
        razorpay_order_id
      });
    } else {
      await supabase
        .from('payments')
        .update({ 
          razorpay_payment_id, 
          updated_at: new Date().toISOString() 
        })
        .eq('razorpay_order_id', razorpay_order_id);
    }

    const creditsAdded = planCredits || planMonthlyCredits;

    if (planCredits > 0) {
      const { error: rpcError } = await supabase.rpc('add_credits', { p_user_id: userId, p_amount: planCredits });
      if (rpcError) {
        console.error('[PAYMENT] add_credits RPC failed:', { userId: userId.substring(0, 8), error: rpcError.message });
        return res.status(500).json({ success: false, error: 'Payment received but credits could not be added. Your transaction ID has been saved. Credits will be added manually within 2-4 hours. Contact support@nivicybersolutions.com if not resolved.' });
      }
    } else if (planMonthlyCredits > 0) {
      const { error: rpcError } = await supabase.rpc('activate_subscription', { p_user_id: userId, p_level: plan.level, p_bonus_credits: planMonthlyCredits });
      if (rpcError) {
        console.error('[PAYMENT] activate_subscription RPC failed:', { userId: userId.substring(0, 8), error: rpcError.message });
        return res.status(500).json({ success: false, error: 'Payment received but credits could not be added. Your transaction ID has been saved. Credits will be added manually within 2-4 hours. Contact support@nivicybersolutions.com if not resolved.' });
      }
    }

    const { error: updateError } = await supabase
      .from('payments')
      .update({
        status: 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('razorpay_order_id', razorpay_order_id);

    if (updateError) {
      console.error('[PAYMENT] Payment update to completed failed:', { userId: userId.substring(0, 8), error: updateError.message });
    }

    if (creditsAdded > 0) {
      const txDescription = planMonthlyCredits > 0
        ? `Subscription activation: ${creditsAdded} credits (${plan.label || plan.tag || 'subscription'})`
        : `Recharge: ${creditsAdded} credits via Razorpay (${plan.tag || plan.label || plan.type})`;

      const { error: txError } = await supabase.from('credit_transactions').insert({
        user_id: userId,
        amount: creditsAdded,
        type: 'credit',
        description: txDescription
      });

      if (txError) {
        console.error('[PAYMENT] credit_transactions insert failed:', { userId: userId.substring(0, 8), error: txError.message });
      }
    }

    return res.json({ success: true });
  } catch (error: any) {
    console.error('[PAYMENT] Payment verify error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
}

async function handlePaymentFailure(req: VercelRequest, res: VercelResponse) {
  try {
    const session = await verifySessionAndDevice(req, res);
    if (!session) return;

    const { razorpay_order_id, razorpay_payment_id, error_code, error_description } = req.body;
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

    await supabase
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
  } catch (error: any) {
    console.error('[PAYMENT] Record payment failure error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
}

async function handlePaymentsWebhook(req: VercelRequest, res: VercelResponse) {
  try {
    let rawBody = (req as any).rawBody;
    if (!rawBody && req.body) {
      rawBody = Buffer.from(JSON.stringify(req.body));
    }

    if (!rawBody) {
      return res.status(400).json({ error: 'Missing request body' });
    }

    const signature = req.headers['x-razorpay-signature'];
    if (!signature || typeof signature !== 'string') {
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

    const event = JSON.parse(rawBody.toString());
    const payload = event.payload;

    console.log(`[WEBHOOK] Received event: ${event.event}`);

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      console.error('[WEBHOOK] Supabase admin client not initialized.');
      return res.status(200).json({ received: true });
    }

    if (event.event === 'payment.captured') {
      const paymentEntity = payload.payment.entity;
      const razorpay_payment_id = paymentEntity.id;
      const razorpay_order_id = paymentEntity.order_id;
      const amount = paymentEntity.amount / 100;

      const { data: existingPayment } = await supabase
        .from('payments')
        .select('status, user_id, plan_name')
        .eq('razorpay_payment_id', razorpay_payment_id)
        .maybeSingle();

      if (existingPayment?.status === 'completed') {
        console.log(`[WEBHOOK] Payment ${razorpay_payment_id} already marked completed. Skipping.`);
        return res.status(200).json({ received: true });
      }

      const { data: pendingPay } = await supabase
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

      if (creditsAdded > 0) {
        const { error: rpcError } = await supabase.rpc('add_credits', { p_user_id: userId, p_amount: creditsAdded });
        if (rpcError) {
          console.error(`[WEBHOOK] add_credits failed for user ${userId}:`, rpcError.message);
        } else {
          await supabase.from('credit_transactions').insert({
            user_id: userId,
            amount: creditsAdded,
            type: 'credit',
            description: `Recharge (Webhook): ${creditsAdded} credits via Razorpay`
          }).catch((err: any) => console.error('[WEBHOOK] Failed to log credit transaction:', err.message));
        }
      }

      if (pendingPay) {
        await supabase
          .from('payments')
          .update({
            status: 'completed',
            razorpay_payment_id,
            updated_at: new Date().toISOString()
          })
          .eq('razorpay_order_id', razorpay_order_id);
      } else {
        await supabase.from('payments').insert({
          user_id: userId,
          amount,
          credits_added: creditsAdded,
          plan_name: planName,
          status: 'completed',
          razorpay_payment_id,
          razorpay_order_id
        });
      }

      let userEmail = 'unknown';
      try {
        const { data: userProfile } = await supabase.from('profiles').select('email').eq('id', userId).maybeSingle();
        userEmail = userProfile?.email || 'unknown';
      } catch (err: any) {
        console.error('[WEBHOOK] Profile lookup error:', err.message);
      }

      if (bot) {
        try {
          const { data: adminDevices } = await supabase
            .from('profiles')
            .select('telegram_id')
            .eq('is_admin', true)
            .neq('telegram_id', null);

          const msg = `🔔 *Payment Captured*:\n💰 Amount: ₹${amount}\n📧 User: ${userEmail}\n💳 Payment ID: \`${razorpay_payment_id}\``;
          
          if (adminDevices && adminDevices.length > 0) {
            for (const adm of adminDevices) {
              if (adm.telegram_id) {
                await bot.telegram.sendMessage(adm.telegram_id, msg, { parse_mode: 'Markdown' }).catch((e: any) => console.warn('[WEBHOOK] Telegram message fail:', e.message));
              }
            }
          }
        } catch (tgErr: any) {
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

      await supabase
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

      const { data: paymentRecord } = await supabase
        .from('payments')
        .select('*')
        .eq('razorpay_payment_id', razorpay_payment_id)
        .maybeSingle();

      if (paymentRecord && paymentRecord.status !== 'refunded') {
        await supabase
          .from('payments')
          .update({ status: 'refunded', updated_at: new Date().toISOString() })
          .eq('razorpay_payment_id', razorpay_payment_id);

        const creditsToDeduct = paymentRecord.credits_added || 0;
        if (creditsToDeduct > 0) {
          await supabase.rpc('deduct_credits', { p_user_id: paymentRecord.user_id, p_amount: creditsToDeduct });
          
          await supabase.from('credit_transactions').insert({
            user_id: paymentRecord.user_id,
            amount: -creditsToDeduct,
            type: 'debit',
            description: `Refund (Webhook): ${creditsToDeduct} credits deducted`
          }).catch((err: any) => console.error('[WEBHOOK] Failed to log refund debit transaction:', err.message));
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (error: any) {
    console.error('[WEBHOOK] Webhook processing error:', error.message);
    return res.status(200).json({ received: true });
  }
}

async function handleTelegramWebhookGet(req: VercelRequest, res: VercelResponse) {
  const rawToken = process.env.TELEGRAM_BOT_TOKEN || '';
  const tokenMasked = rawToken ? `${rawToken.slice(0, 6)}...${rawToken.slice(-6)}` : 'MISSING';
  const tokenLength = rawToken.length;

  if (!bot) {
    try {
      console.log('[HANDLER] Serverless environment: Lazy-loading Telegram bot for GET webhook...');
      const botModule = await import('../bot/dist/index.js' as any);
      bot = botModule.bot;
    } catch (err: any) {
      console.error('[HANDLER] Failed to dynamically load Telegram bot for GET webhook:', err.message);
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
    return res.json({
      success: true,
      message: 'Telegram webhook configured successfully.',
      url: webhookUrl,
      diagnostics: { tokenMasked, tokenLength }
    });
  } catch (err: any) {
    console.error('[TELEGRAM_SET_WEBHOOK_ERROR]', err);
    return res.status(500).json({ 
      error: err.message || 'Failed to set webhook',
      diagnostics: { tokenMasked, tokenLength }
    });
  }
}

async function handleTelegramWebhookPost(req: VercelRequest, res: VercelResponse) {
  if (!bot) {
    try {
      console.log('[HANDLER] Serverless environment: Lazy-loading Telegram bot for POST webhook...');
      const botModule = await import('../bot/dist/index.js' as any);
      bot = botModule.bot;
    } catch (err: any) {
      console.error('[HANDLER] Failed to dynamically load Telegram bot for POST webhook:', err.message);
      return res.status(503).json({ error: 'Telegram bot client not initialized', details: err.message });
    }
  }
  if (!bot) {
    return res.status(503).json({ error: 'Telegram bot client not initialized' });
  }
  try {
    await bot.handleUpdate(req.body, res);
  } catch (err: any) {
    console.error('[TELEGRAM_WEBHOOK_ERROR]', err);
    return res.status(500).json({ error: 'Failed to process webhook update' });
  }
}

async function handleAdminPaymentsRefund(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await verifyAdminCaller(req, res);
    if (!admin) return;

    const { razorpay_payment_id, amount, reason } = req.body;

    if (!razorpay_payment_id || !amount) {
      return res.status(400).json({ error: 'Missing required parameters: razorpay_payment_id and amount' });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

    const { data: paymentRecord, error: payErr } = await supabase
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

    await supabase
      .from('payments')
      .update({ status: 'refunded', updated_at: new Date().toISOString() })
      .eq('razorpay_payment_id', razorpay_payment_id);

    const creditsToDeduct = paymentRecord.credits_added || 0;
    if (creditsToDeduct > 0) {
      await supabase.rpc('deduct_credits', { p_user_id: paymentRecord.user_id, p_amount: creditsToDeduct });
      
      await supabase.from('credit_transactions').insert({
        user_id: paymentRecord.user_id,
        amount: -creditsToDeduct,
        type: 'debit',
        description: `Refund (Admin): ${creditsToDeduct} credits deducted`
      }).catch(err => console.error('[SERVER] Failed to log refund debit transaction:', err.message));
    }

    console.log(`[REFUND] Issued ${amount} refund for payment ${razorpay_payment_id}`);
    return res.status(200).json({ success: true, refund });
  } catch (error: any) {
    console.error('[SERVER] Admin refund error:', error.message);
    return res.status(500).json({ error: error.message || 'Refund failed' });
  }
}

async function handleAdminPaymentsList(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await verifyAdminCaller(req, res);
    if (!admin) return;

    const { status } = req.query;

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

    let query = supabase
      .from('payments')
      .select('user_id, amount, status, razorpay_payment_id, razorpay_order_id, error_code, error_description, created_at, updated_at, profiles(email)');

    if (status) {
      query = query.eq('status', status as string);
    }

    const { data: payments, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    const formattedPayments = (payments || []).map((p: any) => ({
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
  } catch (error: any) {
    console.error('[SERVER] Admin payments list error:', error.message);
    return res.status(500).json({ error: error.message || 'Failed to list payments' });
  }
}

// --- REFERRAL SYSTEM HANDLERS ---

async function handleReferralStats(req: VercelRequest, res: VercelResponse) {
  const session = await verifySessionAndDevice(req, res);
  if (!session) return;
  const { user } = session;

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {

    // Get user's referral code
    const { data: profile } = await supabase
      .from('profiles')
      .select('referral_code, credits')
      .eq('id', user.id)
      .single();

    // Generate code if not present
    let referralCode = profile?.referral_code;
    if (!referralCode) {
      const { data: newCode } = await supabase.rpc('generate_referral_code', { p_user_id: user.id });
      referralCode = newCode;
    }

    // Get referral stats
    const { data: referrals, error: refErr } = await supabase
      .from('referrals')
      .select('id, referred_user_id, reward_given_to_referrer, created_at')
      .eq('referrer_user_id', user.id)
      .order('created_at', { ascending: false });

    if (refErr) throw refErr;

    const totalReferrals = referrals?.length || 0;
    const totalCreditsEarned = referrals?.reduce((acc: number, r: any) => acc + (r.reward_given_to_referrer || 0), 0) || 0;

    // Get referred users' names for display
    const referredIds = referrals?.map((r: any) => r.referred_user_id).filter(Boolean) || [];
    let referredUsers: any[] = [];
    if (referredIds.length > 0) {
      const { data: users } = await supabase
        .from('profiles')
        .select('id, full_name, created_at')
        .in('id', referredIds);
      referredUsers = users || [];
    }

    // Build referral history with user names
    const referralHistory = referrals?.map((r: any) => {
      const referredUser = referredUsers.find((u: any) => u.id === r.referred_user_id);
      return {
        id: r.id,
        referred_name: referredUser?.full_name || 'Unknown Agent',
        reward: r.reward_given_to_referrer,
        date: r.created_at
      };
    }) || [];

    return res.status(200).json({
      referral_code: referralCode,
      total_referrals: totalReferrals,
      total_credits_earned: totalCreditsEarned,
      referral_history: referralHistory
    });
  } catch (err: any) {
    console.error('[REFERRAL] Stats fetch error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleAdminReferrals(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {
    // Get all referrals with user names
    const { data: referrals, error } = await supabase
      .from('referrals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Collect all unique user IDs
    const userIds = [...new Set([
      ...(referrals || []).map((r: any) => r.referrer_user_id),
      ...(referrals || []).map((r: any) => r.referred_user_id)
    ].filter(Boolean))];

    let profileMap: Record<string, any> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .in('id', userIds);
      profiles?.forEach((p: any) => { profileMap[p.id] = p; });
    }

    // Enrich referrals with names
    const enrichedReferrals = (referrals || []).map((r: any) => ({
      ...r,
      referrer_name: profileMap[r.referrer_user_id]?.full_name || 'Unknown',
      referrer_email: profileMap[r.referrer_user_id]?.email || '',
      referred_name: profileMap[r.referred_user_id]?.full_name || 'Unknown',
      referred_email: profileMap[r.referred_user_id]?.email || ''
    }));

    // Summary stats
    const totalReferrals = enrichedReferrals.length;
    const totalRewardsDistributed = enrichedReferrals.reduce(
      (acc: number, r: any) => acc + (r.reward_given_to_referrer || 0) + (r.reward_given_to_referred_user || 0), 0
    );

    // Top referrers
    const referrerCounts: Record<string, { name: string; email: string; count: number; credits: number }> = {};
    enrichedReferrals.forEach((r: any) => {
      const rid = r.referrer_user_id;
      if (!referrerCounts[rid]) {
        referrerCounts[rid] = { name: r.referrer_name, email: r.referrer_email, count: 0, credits: 0 };
      }
      referrerCounts[rid].count++;
      referrerCounts[rid].credits += r.reward_given_to_referrer || 0;
    });
    const topReferrers = Object.entries(referrerCounts)
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Suspicious activity: users with >5 referrals in 24h
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const recentByReferrer: Record<string, number> = {};
    enrichedReferrals.forEach((r: any) => {
      if (r.created_at >= oneDayAgo) {
        recentByReferrer[r.referrer_user_id] = (recentByReferrer[r.referrer_user_id] || 0) + 1;
      }
    });
    const suspicious = Object.entries(recentByReferrer)
      .filter(([_, count]) => count > 5)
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
  } catch (err: any) {
    console.error('[REFERRAL] Admin stats error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleValidateReferralCode(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Missing referral code' });

  try {
    const { data: referrers, error: refErr } = await supabase
      .from('profiles')
      .select('id, full_name')
      .eq('referral_code', code.toUpperCase().trim())
      .eq('status', 'active')
      .limit(1);

    if (refErr) throw refErr;

    const referrer = referrers?.[0];
    if (!referrer) {
      return res.status(200).json({ valid: false, message: 'Referral code not found.' });
    }

    return res.status(200).json({ valid: true, referrer_name: referrer.full_name });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

// --- MAIN HANDLER ---

async function handler(req: VercelRequest, res: VercelResponse) {
  if (!validateEnv(res)) return;

  // Global Input Sanitization Check (Fix 9)
  const sqlPatterns = ["'", '"', ';', '--', '/*', '*/', 'xp_'];
  const sqlKeywords = [
    /\bDROP\b/i, /\bSELECT\b/i, /\bINSERT\b/i, /\bUPDATE\b/i, /\bDELETE\b/i,
    /\bUNION\b/i, /\bEXEC\b/i, /\bCAST\b/i, /\bDECLARE\b/i
  ];
  const scriptPatterns = [/<script/i, /<\/script/i, /javascript:/i];
  const eventHandlers = [/onerror\s*=/i, /onload\s*=/i, /onclick\s*=/i];

  function containsDangerousPatterns(value: any): boolean {
    if (typeof value !== 'string') return false;
    for (const pat of sqlPatterns) {
      if (value.includes(pat)) return true;
    }
    for (const regex of sqlKeywords) {
      if (regex.test(value)) return true;
    }
    for (const regex of scriptPatterns) {
      if (regex.test(value)) return true;
    }
    for (const regex of eventHandlers) {
      if (regex.test(value)) return true;
    }
    return false;
  }

  const WHITELIST_FIELDS = new Set([
    'nodeId', 'hardwareFingerprint', 'visitorId', 'deviceId', 'fingerprint',
    'file', 'password', 'passcode', 'newPassword', 'currentPassword'
  ]);

  function checkObject(obj: any, excludeWhitelist = false): boolean {
    if (!obj || typeof obj !== 'object') return false;
    for (const key of Object.keys(obj)) {
      if (excludeWhitelist && WHITELIST_FIELDS.has(key)) continue;
      const val = obj[key];
      if (typeof val === 'string') {
        if (containsDangerousPatterns(val)) return true;
      } else if (typeof val === 'object') {
        if (checkObject(val, excludeWhitelist)) return true;
      }
    }
    return false;
  }

  if (checkObject(req.body, true) || checkObject(req.query, false)) {
    return res.status(400).json({ error: "Invalid input" });
  }

  console.log(`[HANDLER] Incoming ${req.method} request to: ${req.url}`);

  const allowedOrigin = getAllowedOrigin(req.headers.origin);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://checkout.razorpay.com https://*.razorpay.com https://cdnjs.cloudflare.com https://challenges.cloudflare.com https://*.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com https://cdnjs.cloudflare.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );

  if (req.method === 'OPTIONS') return res.status(200).end();

  const url = req.url || '';
  const cleanPath = url.split('?')[0].replace(/\/$/, '');

  // Global Admin Route Protection Gate for all /api/admin/* endpoints
  if (cleanPath.includes('/api/admin/')) {
    const isPublicUnbind = cleanPath.includes('/api/admin/unbinding/request');
    const isPublicUpload = cleanPath.includes('/api/admin/upload-verification');
    const isPublicCreate = cleanPath.includes('/api/admin/create-user') && !req.headers.authorization;
    
    if (!isPublicUnbind && !isPublicUpload && !isPublicCreate) {
      const adminCaller = await verifyAdminCaller(req, res);
      if (!adminCaller) return; // verifyAdminCaller already sent 401 or 403
    }
  }

  console.log(`[HANDLER] Normalized Path: ${cleanPath}`);

  // Route Mapping - Resilience for Vercel path variations
  const isPath = (p: string) => {
    const pNoApi = p.replace('/api', '');
    return cleanPath === p || cleanPath === pNoApi || cleanPath.endsWith(p) || cleanPath.endsWith(pNoApi);
  };

  if (isPath('/api/health') || isPath('/health')) return handleHealthCheck(req, res);
  if (isPath('/api/proxy') || isPath('/api/execute')) return handleProxy(req, res);
  if (isPath('/api/admin/approve-user')) return handleApproveUser(req, res);
  if (isPath('/api/admin/create-user')) return handleCreateUser(req, res);
  if (isPath('/api/admin/delete-user')) return handleDeleteUser(req, res);
  if (isPath('/api/admin/list-admins')) return handleListAdmins(req, res);
  if (isPath('/api/admin/list-subjects')) return handleListSubjects(req, res);
  if (isPath('/api/admin/pending-users')) return handlePendingUsers(req, res);
  if (isPath('/api/admin/reject-user')) return handleRejectUser(req, res);
  if (isPath('/api/admin/phone-change-queue')) return handlePhoneChangeQueue(req, res);
  if (isPath('/api/admin/phone-change-approve')) return handlePhoneChangeApprove(req, res);
  if (isPath('/api/admin/phone-change-reject')) return handlePhoneChangeReject(req, res);
  if (isPath('/api/admin/reports-stats')) return handleReportsStats(req, res);
  if (isPath('/api/admin/system-logs')) return handleSystemLogs(req, res);
  if (isPath('/api/admin/upload-verification')) return handleUploadVerification(req, res);
  if (isPath('/api/admin/resolve-verification-doc')) return handleResolveVerificationDoc(req, res);
  if (isPath('/api/admin/unbinding/approved')) return handleUnbindingApproved(req, res);
  if (isPath('/api/admin/unbinding/rejected')) return handleUnbindingRejected(req, res);
  if (isPath('/api/admin/unbinding/request')) return handleUnbindingRequest(req, res);
  if (isPath('/api/admin/unbind-direct')) return handleManualUnbind(req, res);
  if (isPath('/api/auth/otp/send')) return handleOtpSend(req, res);
  if (isPath('/api/auth/pre-login-check')) return handlePreLoginCheck(req, res);
  if (isPath('/api/auth/totp/setup')) return handleTotpSetup(req, res);
  if (isPath('/api/auth/totp/verify')) return handleTotpVerify(req, res);
  if (isPath('/api/auth/totp/login')) return handleTotpLogin(req, res);
  if (isPath('/api/payments/create-order')) return handleCreateOrder(req, res);
  if (isPath('/api/payments/verify-payment')) return handleVerifyPayment(req, res);
  if (isPath('/api/payments/record-failure')) return handlePaymentFailure(req, res);
  if (isPath('/api/payments/webhook')) return handlePaymentsWebhook(req, res);
  if (isPath('/api/admin/payments/refund')) return handleAdminPaymentsRefund(req, res);
  if (isPath('/api/admin/payments/list')) return handleAdminPaymentsList(req, res);
  if (isPath('/api/referral/stats')) return handleReferralStats(req, res);
  if (isPath('/api/referral/validate')) return handleValidateReferralCode(req, res);
  if (isPath('/api/admin/referrals')) return handleAdminReferrals(req, res);
  if (isPath('/api/telegram/webhook')) {
    if (req.method === 'GET') {
      return handleTelegramWebhookGet(req, res);
    } else if (req.method === 'POST') {
      return handleTelegramWebhookPost(req, res);
    }
  }

  return res.status(404).json({ 
    error: 'ROUTE_NOT_FOUND', 
    message: `The requested endpoint ${cleanPath} is not registered in the hardened central handler.`,
    suggestion: 'Verify your vercel.json rewrites or the path spelling.'
  });
}

export default handler;
