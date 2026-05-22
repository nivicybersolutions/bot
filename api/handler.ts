import { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { Readable } from 'stream';
import crypto from 'crypto';
import { google } from 'googleapis';
import Razorpay from 'razorpay';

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

const getAllowedOrigin = (origin?: string) => {
  if (!origin) return '';
  const configuredOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (origin.startsWith('http://localhost:')) return origin;
  if (origin.startsWith('http://127.0.0.1:')) return origin;
  if (origin.endsWith('.vercel.app')) return origin;
  if (configuredOrigins.includes(origin)) return origin;
  return '';
};

const handleHealthCheck = (req: VercelRequest, res: VercelResponse) => {
  return res.status(200).json({
    status: 'ONLINE'
  });
};

const getSupabaseAdmin = () => {
// ... existing code ...
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
};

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

// --- TOTP MFA HELPERS ---
function base32ToBuf(str: string): Buffer {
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

function verifyTOTP(secret: string, code: string, window = 1): boolean {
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

function generateBase32Secret(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let secret = '';
  const bytes = crypto.randomBytes(10); // 10 bytes = 80 bits
  for (let i = 0; i < bytes.length; i++) {
    secret += alphabet[bytes[i] % 32];
  }
  return secret;
}

function generateRecoveryCodes(): string[] {
  const codes: string[] = [];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Readable chars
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


const isNoData = (data: any, keywords: string[] = []) => {
  if (!data) return true;
  
  // 🛡️ STATUS-BASED ERROR DETECTION
  if (data?.status === false || data?.success === false) {
    const msg = String(data?.message || data?.error || data?.data || "").toLowerCase();
    if (msg.includes('not found') || msg.includes('no data') || msg.includes('does not exist') || msg.includes('no result') || msg.includes('no record')) return true;
    return false; // It's a real error, let the proxy report it
  }

  const str = JSON.stringify(data).toLowerCase();
  
  // Empty array/object checks
  if (Array.isArray(data) && data.length === 0) return true;
  if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true;
  if (typeof data === 'object' && data !== null && Object.keys(data).length === 0) return true;
  
  // 🛡️ PLACEHOLDER DETECTION: If the response contains raw templates, it's a "no data" or "handshake failure"
  if (str.includes('{term}') || str.includes('{input}') || str.includes('{{input}}')) return true;

  // Keyword matching (Synchronized with local server)
  const markers = [...keywords, 'not available', 'no information found', '[]', '{}', 'record not found', 'no data found'];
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

  // SECURITY GATE: Only allow fully verified MFA sessions to execute intelligence.
  // This prevents OTP-bypass by calling /api/execute directly.
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }
  const token = authHeader.split(' ')[1];
  const { data: authUser, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authUser) {
    return res.status(401).json({ error: 'Unauthorized: Invalid session' });
  }

  const verifiedUserId = authUser.user.id;
  const { data: profileRow, error: profileErr } = await supabase
    .from('profiles')
    .select('pending_mfa,status')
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
        const { data: modules, error: modErr } = await supabase
          .from('modules')
          .select('id, label');
        if (modErr) {
          console.error('[PROXY] modules lookup failed:', { moduleLabel, error: modErr });
        } else {
          const modRow = modules?.find(m => String(m.label || '').trim().toLowerCase() === moduleLabel.toLowerCase());
          if (modRow?.id && actionName) {
            const { data: subModules, error: smErr } = await supabase
              .from('sub_modules')
              .select('id, name, cost')
              .eq('module_id', modRow.id);
            if (smErr) {
              console.error('[PROXY] sub_modules lookup failed:', { moduleId: modRow.id, actionName, error: smErr });
            } else {
              const sm = subModules?.find(s => String(s.name || '').trim().toLowerCase() === actionName.toLowerCase());
              if (sm && typeof sm.cost === 'number') {
                executionCredits = sm.cost;
              }
            }
          }
          if (!modErr) {
            executionCreditsCache.set(cacheKey, { credits: executionCredits, createdAt: nowMs });
          }
        }
      }
    } catch (err) {
      console.error('[PROXY] executionCredits resolve failed; using node.credit_cost fallback:', err);
    }
    const keywords = node.no_data_keywords || ['not found', 'no data', 'no result'];
    
    // Construct the list of configs to try sequentially!
    const configs = [
      {
        key: node.key,
        url: node.url,
        base_url: node.base_url
      }
    ];

    if (node.backup_key || node.backup_url) {
      configs.push({
        key: node.backup_key,
        url: node.backup_url || node.url,
        base_url: node.backup_base_url || node.base_url
      });
    }

    let backupsArray: any[] = [];
    if (node.backups) {
      try {
        backupsArray = typeof node.backups === 'string' ? JSON.parse(node.backups) : node.backups;
      } catch (e) {
        console.warn("Backups parse error:", e);
      }
    }

    if (Array.isArray(backupsArray)) {
      backupsArray.forEach((b: any) => {
        if (b && (b.key || b.url)) {
          configs.push({
            key: b.key,
            url: b.url || node.url,
            base_url: b.base_url || node.base_url
          });
        }
      });
    }

    let finalData: any = null;
    let shouldChargeCredits = true;
    let latency = 0;
    let executionSuccess = false;
    let lastError: any = null;

    const isVercel = !!process.env.VERCEL;
    const timeoutDuration = isVercel ? 8000 : 25000; // 8s on Vercel, 25s locally

    for (let configIndex = 0; configIndex < configs.length; configIndex++) {
      const activeConfig = configs[configIndex];
      const isBackup = configIndex > 0;
      
      const configStartTime = Date.now();
      const method = node.method || 'GET';
      const activeUrl = buildFinalUrl(activeConfig.url || node.url, activeConfig.key || node.key, activeConfig.base_url || node.base_url, node.node_type, node.key_param || 'key', node.input_param || 'term', input, method);
      const activeHeaders = buildHeaders(node.headers, node.auth_type, activeConfig.key || node.key, activeUrl);
      const activeBody = resolveBody(node.body_template, input, activeConfig.key || node.key);

      console.log(`[PROXY_HANDSHAKE] Try ${configIndex + 1}/${configs.length} (Backup: ${isBackup}): Key=${activeConfig.key ? '***' + String(activeConfig.key).slice(-4) : 'NONE'}`);
      console.log(`[PROXY_TARGET] Vector: ${activeUrl.split('?')[0]}`);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutDuration);

      let configFailed = false;
      let responseData: any = null;

      try {
        const hasBody = ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase());
        const resObj = await fetch(activeUrl, { 
          method,
          headers: {
            ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
            ...activeHeaders
          },
          body: hasBody ? activeBody : undefined,
          signal: controller.signal
        });
        clearTimeout(timeout);

        console.log(`[PROXY_RESPONSE] Try ${configIndex + 1} -> HTTP ${resObj.status}`);

        let text = "";
        if (resObj.ok) {
          try {
            text = await resObj.text();
            try {
              responseData = JSON.parse(text);
            } catch (jsonErr) {
              const startObj = text.indexOf('{'), endObj = text.lastIndexOf('}');
              const startArr = text.indexOf('['), endArr = text.lastIndexOf(']');
              const start = (startObj !== -1 && (startArr === -1 || startObj < startArr)) ? startObj : startArr;
              const end = (endObj !== -1 && (endArr === -1 || endObj > endArr)) ? endObj : endArr;

              if (start !== -1 && end !== -1 && end > start) {
                try {
                  responseData = JSON.parse(text.substring(start, end + 1));
                } catch (innerJsonErr) {
                  configFailed = true;
                }
              } else {
                configFailed = true;
              }
            }
          } catch (readErr) {
            console.error("[HANDLER] Extraction failed:", readErr);
            configFailed = true;
          }
        } else {
          console.error(`[HANDLER] Fetch failed: HTTP ${resObj.status} for ${activeUrl.split('?')[0]}`);
          configFailed = true;
          responseData = { error: `Node error ${resObj.status}`, details: text.substring(0, 100) };
        }
      } catch (apiErr: any) {
        clearTimeout(timeout);
        console.error(`[PROXY_FETCH_FAULT] Try ${configIndex + 1} error:`, apiErr.message);
        configFailed = true;
        responseData = { error: apiErr.message };
      }

      const configLatency = Date.now() - configStartTime;
      latency += configLatency;

      if (!configFailed && !isNoData(responseData, keywords)) {
        // Success! We found valid data.
        finalData = responseData;
        executionSuccess = true;
        break;
      } else {
        // If it failed or yielded "no data", record the last error/result and continue to the next backup config
        lastError = responseData || { error: 'Unknown connection fault or empty data' };
      }
    }

    if (!executionSuccess) {
      shouldChargeCredits = false;
      await supabase.from('search_history').insert({
        user_id: userId, module: node.module, action: node.action, query: input,
        case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
        latency: latency, result_summary: { preview: 'All nodes failed or returned no data', fields: 0 },
        mac_address: deviceId || 'UNKNOWN', ip_address: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '0.0.0.0'
      });

      if (lastError && lastError.error && !lastError.error.toLowerCase().includes('no data') && !lastError.error.toLowerCase().includes('not found')) {
        return res.status(502).json({ 
          error: 'INTELLIGENCE_NODE_FAULT', 
          message: `The intelligence nodes are currently unresponsive. Details: ${lastError.error || 'All backup vectors failed.'}`
        });
      }

      return res.status(200).json({ noData: true, message: 'No intelligence found.', creditsCharged: 0 });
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

async function handleTestNode(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Missing environment variables.' });

  // Security gate
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }
  const token = authHeader.split(' ')[1];
  const { data: authUser, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authUser) {
    return res.status(401).json({ error: 'Unauthorized: Invalid session' });
  }

  // Check if admin
  const { data: adminRow, error: adminErr } = await supabase
    .from('admins')
    .select('id')
    .eq('id', authUser.user.id)
    .maybeSingle();

  if (adminErr || !adminRow) {
    return res.status(403).json({ error: 'Forbidden: Admin access required' });
  }

  const { node, input } = req.body;
  if (!node || !input) {
    return res.status(400).json({ error: 'Missing node data or test input target.' });
  }

  console.log(`[TEST_VECTOR] Serverless testing node. Input: ${input}`);

  // Re-use logic for testing from handleProxy
  const keywords = node.no_data_keywords || ['not found', 'no data', 'no result'];
  const configs = [
    {
      key: node.key,
      url: node.url,
      base_url: node.base_url
    }
  ];

  if (node.backup_key || node.backup_url) {
    configs.push({
      key: node.backup_key,
      url: node.backup_url || node.url,
      base_url: node.backup_base_url || node.base_url
    });
  }

  let backupsArray: any[] = [];
  if (node.backups) {
    try {
      backupsArray = typeof node.backups === 'string' ? JSON.parse(node.backups) : node.backups;
    } catch (e) {
      console.warn("Backups parse error:", e);
    }
  }

  if (Array.isArray(backupsArray)) {
    backupsArray.forEach((b: any) => {
      if (b && (b.key || b.url)) {
        configs.push({
          key: b.key,
          url: b.url || node.url,
          base_url: b.base_url || node.base_url
        });
      }
    });
  }

  let finalData: any = null;
  let latency = 0;
  let executionSuccess = false;
  let lastError: any = null;

  const timeoutDuration = 8000; // 8s timeout on serverless

  for (let configIndex = 0; configIndex < configs.length; configIndex++) {
    const activeConfig = configs[configIndex];
    const isBackup = configIndex > 0;
    
    const configStartTime = Date.now();
    const method = node.method || 'GET';
    const activeUrl = buildFinalUrl(activeConfig.url || node.url, activeConfig.key || node.key, activeConfig.base_url || node.base_url, node.node_type, node.key_param || 'key', node.input_param || 'term', input, method);
    const activeHeaders = buildHeaders(node.headers, node.auth_type, activeConfig.key || node.key, activeUrl);
    const activeBody = resolveBody(node.body_template, input, activeConfig.key || node.key);

    console.log(`[TEST_VECTOR_HANDSHAKE] Try ${configIndex + 1}/${configs.length} (Backup: ${isBackup}): Key=${activeConfig.key ? '***' + String(activeConfig.key).slice(-4) : 'NONE'}`);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutDuration);

    let configFailed = false;
    let responseData: any = null;

    try {
      const hasBody = ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase());
      const resObj = await fetch(activeUrl, { 
        method,
        headers: {
          ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
          ...activeHeaders
        },
        body: hasBody ? activeBody : undefined,
        signal: controller.signal
      });
      clearTimeout(timeout);

      console.log(`[TEST_VECTOR_RESPONSE] Try ${configIndex + 1} -> HTTP ${resObj.status}`);

      let text = "";
      if (resObj.ok) {
        try {
          text = await resObj.text();
          try {
            responseData = JSON.parse(text);
          } catch (jsonErr) {
            const startObj = text.indexOf('{'), endObj = text.lastIndexOf('}');
            const startArr = text.indexOf('['), endArr = text.lastIndexOf(']');
            const start = (startObj !== -1 && (startArr === -1 || startObj < startArr)) ? startObj : startArr;
            const end = (endObj !== -1 && (endArr === -1 || endObj > endArr)) ? endObj : endArr;

            if (start !== -1 && end !== -1 && end > start) {
              try {
                responseData = JSON.parse(text.substring(start, end + 1));
              } catch (innerJsonErr) {
                configFailed = true;
              }
            } else {
              configFailed = true;
            }
          }
        } catch (readErr) {
          configFailed = true;
        }
      } else {
        configFailed = true;
        text = await resObj.text().catch(() => "");
        responseData = { error: `Node error ${resObj.status}`, details: text.substring(0, 100) };
      }
    } catch (apiErr: any) {
      clearTimeout(timeout);
      configFailed = true;
      responseData = { error: apiErr.message };
    }

    const configLatency = Date.now() - configStartTime;
    latency += configLatency;

    if (!configFailed && !isNoData(responseData, keywords)) {
      finalData = responseData;
      executionSuccess = true;
      break;
    } else {
      lastError = responseData || { error: 'Unknown connection fault or empty data' };
    }
  }

  if (!executionSuccess) {
    return res.status(502).json({ 
      error: 'TEST_VECTOR_FAILED', 
      message: lastError?.error || 'All configured backup and primary vectors returned error or no data.' 
    });
  }

  return res.status(200).json({ 
    success: true, 
    data: finalData, 
    latency 
  });
}

async function handleApproveUser(req: VercelRequest, res: VercelResponse) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return res.status(500).json({ error: 'Missing environment variables.' });
  const { pendingId } = req.body;
  if (!pendingId) return res.status(400).json({ error: 'Missing pendingId' });

  // Identify admin actor for audit logs (best-effort).
  let reviewerId: string | null = null;
  let reviewerName = 'Admin';
  const authHeader = req.headers.authorization;
  if (authHeader && String(authHeader).startsWith('Bearer ')) {
    try {
      const token = String(authHeader).split(' ')[1];
      const { data: authUser, error: authErr } = await supabaseAdmin.auth.getUser(token);
      if (!authErr && authUser?.user?.id) {
        reviewerId = authUser.user.id;
        const { data: adminRow } = await supabaseAdmin
          .from('admins')
          .select('full_name')
          .eq('id', reviewerId)
          .maybeSingle();
        reviewerName = adminRow?.full_name || reviewerName;
      }
    } catch (e) {
      console.warn('[APPROVE] Reviewer identification failed:', e && (e as any).message ? (e as any).message : String(e));
    }
  }

  try {
    const { data: pData, error: pError } = await supabaseAdmin.from('pending_registrations').select('*').eq('id', pendingId).single();
    if (pError || !pData) throw new Error(`Pending registration not found: ${pendingId}`);

    console.log(`[APPROVE] Resolving identity for: ${pData.email}`);

    // 1. Attempt to create user
    // 0. Resolve Level and Department before creation
    const levelMap: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
    let resolvedLevel = (pData.level != null && !Number.isNaN(Number(pData.level)))
      ? Math.min(3, Math.max(1, parseInt(String(pData.level), 10)))
      : 1;
    if (pData.role === 'digital_forensic') resolvedLevel = 3;
    else if (pData.department && String(pData.department).match(/^L[1-3]$/i)) {
      resolvedLevel = levelMap[String(pData.department).toUpperCase()] || resolvedLevel;
    }

    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: pData.email,
      password: pData.password,
      email_confirm: true,
      user_metadata: { 
        full_name: pData.full_name, 
        role: pData.role,
        level: resolvedLevel,
        department: pData.department || `L${resolvedLevel}`,
        status: 'active'
      }
    });
    
    let userId = authData?.user?.id;

    // 2. If user exists, find their ID
    if (!userId && authErr?.message?.toLowerCase().includes('already')) {
      console.log(`[APPROVE] User already exists in Auth. Scanning registry...`);
      // Scan multiple pages if needed (though usually found in first 50)
      const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
      if (listErr) throw listErr;
      
      const existingUser = (listData?.users || []).find((u: any) => u.email?.toLowerCase() === pData.email.toLowerCase());
      userId = existingUser?.id;
    } else if (authErr) {
      throw authErr;
    }

    if (!userId) {
      console.error(`[APPROVE] Identity resolution failure for ${pData.email}`);
      throw new Error("IDENT_RESOLVE_FAULT: Could not map email to a valid Auth ID.");
    }

    console.log(`[APPROVE] Identity resolved to UUID: ${userId}. Mapping profile...`);

    // 3. Upsert Profile
    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name: pData.full_name,
      email: pData.email,
      phone: pData.phone || '',
      role: pData.role || 'student',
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
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Missing environment variables.' });
  const { email, password, full_name, phone, role, ncs_id, id_proof_url, id_proof_drive_id, level, department, referral_code_used } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Missing email or password' });

  const resolvedLevel = Number.isFinite(Number(level)) ? Math.min(3, Math.max(1, parseInt(String(level), 10))) : 1;
  const clearanceLabel = department && /^L[1-3]$/i.test(String(department))
    ? String(department).toUpperCase()
    : `L${resolvedLevel}`;

  console.log('[CREATE_USER] Incoming registration', {
    email,
    hasPassword: !!password,
    full_name,
    phone: phone ? '[set]' : null,
    role: role || 'student',
    resolvedLevel,
    clearanceLabel,
    hasIdProofUrl: !!id_proof_url,
    hasIdProofDriveId: !!id_proof_drive_id,
    referral_code_used: referral_code_used || null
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
    const pendingFull = {
      email,
      password,
      full_name,
      phone,
      role: 'student',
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
          email, password, full_name, phone, role: 'student', ncs_id: ncs_id || null, id_proof_url: id_proof_url || null,
          id_proof_drive_id: id_proof_drive_id || null, referral_code_used: referral_code_used || null
        }).select().single();
        if (fallbackErr) {
          console.error('[CREATE_USER] Minimal insert failed:', fallbackErr);
          throw fallbackErr;
        }
        return res.status(200).json({ success: true, user: { id: fallbackData?.id, email } });
      }
      console.error('[CREATE_USER] pending_registrations insert failed:', pError);
      throw pError;
    }
    return res.status(200).json({ success: true, user: { id: pData?.id, email } });
  } catch (err: any) {
    console.error('[CREATE_USER] Terminal error:', err?.message || err, err);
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
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const { data, error } = await supabase.from('admins').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json(data || []);
}

async function handleListSubjects(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const { level } = req.query;
  
  try {
    // Get all admin IDs to exclude them from subjects
    const { data: admins } = await supabase.from('admins').select('id');
    const adminIds = admins?.map((a: any) => a.id) || [];

    let query = supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (level && level !== 'all') query = query.eq('level', parseInt(level as string));
    
    const { data, error } = await query;
    if (error) throw error;
    
    const subjects = adminIds.length > 0 ? data.filter((p: any) => !adminIds.includes(p.id)) : data;
    
    return res.status(200).json(subjects || []);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function handlePendingUsers(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const { data, error } = await supabase.from('pending_registrations').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ data });
}

async function handleRejectUser(req: VercelRequest, res: VercelResponse) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return res.status(500).json({ error: 'Supabase configuration error' });
  const { pendingId } = req.body;
  const { error } = await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ success: true });
}

async function getAdminFromToken(supabaseAdmin: any, token?: string) {
  if (!token) return null;
  const { data: { user: authUser }, error: authErr } = await supabaseAdmin.auth.getUser(token);
  if (authErr || !authUser?.id) return null;
  const { data: adminRow } = await supabaseAdmin
    .from('admins')
    .select('id, full_name')
    .eq('id', authUser.id)
    .maybeSingle();
  if (adminRow?.id) return adminRow;

  // Fallback: accept if profile has is_admin flag (for deployments where admins table isn't fully synced)
  const { data: profileRow } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, is_admin')
    .eq('id', authUser.id)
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
  const hasGoogleAuth = !!(googleCredsRaw || (clientId && clientSecret && refreshToken));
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
      const creds = safeAuthParse(googleCredsRaw as string);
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
      const creds = safeAuthParse(googleCredsRaw as string);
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
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const isAdmin = await verifyAdminSession(req, supabase);
  if (!isAdmin) return res.status(403).json({ error: 'Forbidden: Admin access required' });
  try {
    const { requestId } = req.body;
    if (!requestId) return res.status(400).json({ error: 'requestId required' });
    const { data: row } = await supabase
      .from('unbinding_requests')
      .select('user_id')
      .eq('id', requestId)
      .maybeSingle();
    if (!row?.user_id) return res.status(404).json({ error: 'Request not found' });
    const targetUserId = row.user_id;
    await supabase.from('devices').delete().eq('user_id', targetUserId);
    await supabase.from('profiles').update({ failed_otp_attempts: 0, hardware_uid: null }).eq('id', targetUserId);
    await supabase.from('unbinding_requests').update({ status: 'approved', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err: any) { 
    return res.status(400).json({ error: err.message }); 
  }
}

async function handleManualUnbind(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const isAdmin = await verifyAdminSession(req, supabase);
  if (!isAdmin) return res.status(403).json({ error: 'Forbidden: Admin access required' });
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Identity ID required' });
    await supabase.from('devices').delete().eq('user_id', userId);
    await supabase.from('profiles').update({ hardware_uid: null, failed_otp_attempts: 0 }).eq('id', userId);
    await supabase.from('unbinding_requests').delete().eq('user_id', userId);
    return res.status(200).json({ success: true, message: 'Node access revoked.' });
  } catch (err: any) { 
    return res.status(400).json({ error: err.message }); 
  }
}

async function handleUnbindingRejected(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const isAdmin = await verifyAdminSession(req, supabase);
  if (!isAdmin) return res.status(403).json({ error: 'Forbidden: Admin access required' });
  try {
    const { requestId } = req.body;
    if (!requestId) return res.status(400).json({ error: 'requestId required' });
    await supabase.from('unbinding_requests').update({ status: 'rejected', resolved_at: new Date().toISOString() }).eq('id', requestId);
    return res.status(200).json({ success: true });
  } catch (err: any) { 
    return res.status(400).json({ error: err.message }); 
  }
}

async function handleUnbindingRequest(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    const { data: profile } = await supabase.from('profiles').select('id').eq('email', email).maybeSingle();
    if (!profile) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    
    // Auth Check
    const authUser = await verifyAuthSession(req, supabase);
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const callerId = authUser.id;
    const isAdmin = await verifyAdminSession(req, supabase);
    if (!isAdmin && callerId !== profile.id) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    const { error } = await supabase.from('unbinding_requests').insert({ user_id: profile.id, status: 'pending' });
    if (error) throw error;
    return res.status(200).json({ success: true });
  } catch (err: any) { 
    return res.status(404).json({ error: 'Resource not found' }); 
  }
}

// ─── AUTH HARDENING MODULES ──────────────────────────────────────────
const failedAttemptsStore = new Map<string, { count: number; lockTime: number | null }>();
const ipEmailStore = new Map<string, { count: number; lockTime: number | null }>();
const ipRateStore = new Map<string, number[]>();

function checkLoginLockout(email: string) {
  if (!email) return { locked: false, remainingMin: 0 };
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
  return { locked: false, remainingMin: 0 };
}

function incrementFailedAttempts(email: string) {
  if (!email) return;
  const cleanEmail = String(email).trim().toLowerCase();
  const record = failedAttemptsStore.get(cleanEmail) || { count: 0, lockTime: null };
  record.count += 1;
  if (record.count >= 5) {
    record.lockTime = Date.now() + 15 * 60000; // 15 minutes lock
  }
  failedAttemptsStore.set(cleanEmail, record);
}

function clearFailedAttempts(email: string) {
  if (!email) return;
  const cleanEmail = String(email).trim().toLowerCase();
  failedAttemptsStore.delete(cleanEmail);
}

function checkIpEmailLockout(ip: string, email: string) {
  if (!email) return { locked: false, remainingMin: 0 };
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
  return { locked: false, remainingMin: 0 };
}

function incrementIpEmailFailed(ip: string, email: string) {
  if (!email) return;
  const key = `${ip}|${String(email).trim().toLowerCase()}`;
  const record = ipEmailStore.get(key) || { count: 0, lockTime: null };
  record.count += 1;
  if (record.count >= 5) {
    record.lockTime = Date.now() + 15 * 60000; // 15 minutes lock
  }
  ipEmailStore.set(key, record);
}

function clearIpEmailFailed(ip: string, email: string) {
  if (!email) return;
  const key = `${ip}|${String(email).trim().toLowerCase()}`;
  ipEmailStore.delete(key);
}

function checkIpAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - 60000;
  let attempts = ipRateStore.get(ip) || [];
  attempts = attempts.filter(t => t > windowStart);
  if (attempts.length >= 20) {
    return true; // Limited!
  }
  attempts.push(now);
  ipRateStore.set(ip, attempts);
  return false;
}

function getCookie(req: VercelRequest, name: string): string | null {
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

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '0.0.0.0';
}

function setupResponseDelay(res: VercelResponse) {
  const start = Date.now();
  const originalJson = res.json;
  const originalSend = res.send;
  const originalEnd = res.end;

  const delayResponse = (originalFn: Function) => {
    return function(this: any, ...args: any[]) {
      const elapsed = Date.now() - start;
      const remaining = 300 - elapsed;
      if (remaining > 0) {
        setTimeout(() => originalFn.apply(this, args), remaining);
      } else {
        originalFn.apply(this, args);
      }
      return res;
    };
  };

  res.json = delayResponse(originalJson) as any;
  res.send = delayResponse(originalSend) as any;
  res.end = delayResponse(originalEnd) as any;
}

function setDeviceTokenCookie(res: VercelResponse, token: string) {
  res.setHeader('Set-Cookie', `device_token=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${365 * 24 * 60 * 60}`);
}

async function verifyAdminSession(req: VercelRequest, supabase: any): Promise<boolean> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const token = authHeader.split(' ')[1];
  const { data: authUser, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authUser?.user) {
    return false;
  }
  const { data: adminRow } = await supabase
    .from('admins')
    .select('id')
    .eq('id', authUser.user.id)
    .maybeSingle();
  return !!adminRow?.id;
}

async function verifyAuthSession(req: VercelRequest, supabase: any): Promise<any | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.split(' ')[1];
  const { data: authUser, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authUser?.user) {
    return null;
  }
  return authUser.user;
}

// ─── AUTH HARDENING: OTP RATE LIMIT (Vercel parity with local server) ─────
const otpLimitMap = new Map<string, { count: number; expiresAt: number }>();

function checkOtpRateLimit(key: string, limit: number, windowSeconds: number) {
  const now = Date.now();
  // Cleanup expired entries opportunistically
  for (const [k, record] of otpLimitMap.entries()) {
    if (now > record.expiresAt) otpLimitMap.delete(k);
  }

  const record = otpLimitMap.get(key);
  if (!record || now > record.expiresAt) {
    otpLimitMap.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return false;
  }

  record.count += 1;
  return record.count > limit;
}

async function handleOtpSend(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const { email } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const emailInput = String(email || '').trim();
  if (!emailInput) {
    return res.status(400).json({ error: 'Email required', message: 'Email required' });
  }

  const ip = getClientIp(req);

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

  if (checkIpAuthRateLimit(ip)) {
    return res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Rate limit exceeded: Max 20 authentication requests per minute from this IP address.'
    });
  }

  const limitKey = `otp_limit:${emailInput.toLowerCase()}_${ip}`;

  // HARDENED RATE LIMITING: 3 attempts per minute
  const isLimited = checkOtpRateLimit(limitKey, 3, 60);
  if (isLimited) {
    return res.status(429).json({
      error: 'RATE_LIMIT_EXCEEDED',
      message: 'Security Protocol: Too many OTP requests. Please wait 60 seconds.',
    });
  }

  const { error } = await supabase.auth.signInWithOtp({ email: emailInput, options: { shouldCreateUser: false } });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ success: true });
}

async function handlePreLoginCheck(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const emailInput = String(req.body.email || '').trim();
  const ip = getClientIp(req);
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

  if (checkIpAuthRateLimit(ip)) {
    return res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Rate limit exceeded: Max 20 authentication requests per minute from this IP address.'
    });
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
    let profileData: any = null;
    let adminData: any = null;
    let attempt = 0;
    
    while (attempt < 2) {
      const [{ data: profile, error: pErr }, { data: adminRecord, error: aErr }] = await Promise.all([
        supabase.from('profiles').select('id, is_admin, status, full_name').ilike('email', emailInput),
        supabase.from('admins').select('id, full_name').ilike('email', emailInput)
      ]);
      
      profileData = profile?.[0];
      adminData = adminRecord?.[0];
      
      if (!pErr && !aErr && (profileData || adminData)) break;
      if (attempt === 1 && (pErr || aErr)) {
         console.error("[AUTH_FAULT] DB Query Error after retry:", pErr || aErr);
         return res.status(500).json({ error: "DB_HANDSHAKE_FAILED", message: "Mainframe query aborted by database driver." });
      }
      attempt++;
      if (!profileData && !adminData && attempt < 2) await new Promise(r => setTimeout(r, 800));
    }
    
    console.log(`[AUTH_HANDSHAKE] Querying: ${emailInput}`);
    
    if (!profileData && !adminData) {
      const { data: pending } = await supabase.from('pending_registrations').select('id').ilike('email', emailInput).maybeSingle();
      
      incrementFailedAttempts(emailInput);
      incrementIpEmailFailed(ip, emailInput);

      if (pending) {
        return res.status(403).json({
          error: "IDENTITY_PENDING_APPROVAL",
          message: "Identity Verification Required. Central Command is reviewing your credentials."
        });
      }

      return res.status(404).json({ 
        error: "IDENT_NOT_FOUND", 
        message: `Identity not recognized by Central Command. Please ensure you have completed the registration protocol.`
      });
    }
    
    if (adminData || profileData?.is_admin) return res.status(200).json({ success: true });

    if (profileData?.status !== 'active') {
       incrementFailedAttempts(emailInput);
       incrementIpEmailFailed(ip, emailInput);
       return res.status(403).json({
          error: "IDENTITY_INACTIVE",
          message: `Access Denied: Your account status is '${profileData?.status}'. Contact admin.`
       });
    }

    const targetId = profileData?.id;
    if (!targetId) throw new Error("CRITICAL_MAPPING_FAILURE");

    const { data: deviceRecord, error: devError } = await supabase.from('devices').select('*').eq('user_id', targetId).maybeSingle();
    if (devError) throw devError;

    if (!deviceRecord) {
      const generatedToken = crypto.randomUUID();
      await supabase.from('devices').insert({
        user_id: targetId,
        mac_address: derivedDeviceFingerprint,
        device_name: generatedToken,
        status: 'active'
      });
      setDeviceTokenCookie(res, generatedToken);
      return res.status(200).json({ success: true, message: 'Hardware Verified (New Node Bound)' });
    } 
    
    if (deviceRecord.status === 'blocked') {
      incrementFailedAttempts(emailInput);
      incrementIpEmailFailed(ip, emailInput);
      return res.status(403).json({ error: "HARDWARE_BLOCKED", message: "This node has been blacklisted for security violations." });
    }

    const cookieToken = getCookie(req, 'device_token');
    const storedToken = deviceRecord.device_name;

    if (!storedToken || storedToken === 'Primary Node' || storedToken === '') {
      const generatedToken = crypto.randomUUID();
      await supabase.from('devices').update({ 
        mac_address: derivedDeviceFingerprint,
        device_name: generatedToken
      }).eq('id', deviceRecord.id);
      setDeviceTokenCookie(res, generatedToken);
      return res.status(200).json({ success: true, message: 'Web Identity Upgraded' });
    }

    if (cookieToken !== storedToken) {
      await supabase.from('auth_security_events').insert({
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
        error: "DEVICE_TOKEN_MISMATCH",
        message: "Device verification token mismatch. Access denied."
      });
    }

    if (deviceRecord.mac_address !== derivedDeviceFingerprint) {
      await supabase.from('devices').update({
        mac_address: derivedDeviceFingerprint
      }).eq('id', deviceRecord.id);
    }

    return res.status(200).json({ success: true });
  } catch (err: any) {
    console.error("[AUTH] Pre-Login Check Error:", err?.message || err);
    return res.status(500).json({
      error: "SYSTEM_FAULT",
      message: "Device verification could not be completed. Please try again.",
    });
  }
}

async function handleRegister(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Missing environment variables.' });

  try {
    const payload = { ...req.body, role: 'student' };
    const { email, password, full_name } = payload;

    if (!email || !password || !full_name) {
      return res.status(400).json({ error: 'Missing required credentials' });
    }

    const ip = getClientIp(req);
    const lockout = checkLoginLockout(email);
    if (lockout.locked) {
      return res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: `Too many failed login attempts. Access is locked for another ${lockout.remainingMin} minute(s).`
      });
    }

    if (checkIpAuthRateLimit(ip)) {
      return res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: 'Rate limit exceeded: Max 20 authentication requests per minute from this IP address.'
      });
    }

    const userMetadata = { ...payload };
    delete userMetadata.email;
    delete userMetadata.password;

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: userMetadata
    });

    if (authError) {
      return res.status(400).json({ error: authError.message });
    }

    return res.status(200).json({ 
      success: true, 
      user: { id: authData?.user?.id, email } 
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

async function handleMfaComplete(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {
    const authUser = await verifyAuthSession(req, supabase);
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const email = authUser.email;
    if (email) {
      clearFailedAttempts(email);
      const ip = getClientIp(req);
      clearIpEmailFailed(ip, email);
    }

    const { error: rpcErr } = await supabase.rpc('complete_mfa_verification_svc', {
      p_user_id: authUser.id,
    });
    if (rpcErr) {
      console.warn('[MFA_COMPLETE] RPC complete_mfa_verification_svc failed, falling back to direct table update:', rpcErr.message);
      const { error: updateErr } = await supabase
        .from('profiles')
        .update({ pending_mfa: false, failed_otp_attempts: 0 })
        .eq('id', authUser.id);
      if (updateErr) throw updateErr;
    }

    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}

async function handleOtpFailure(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {
    const authUser = await verifyAuthSession(req, supabase);
    const email = authUser?.email || req.body?.email;
    if (email) {
      incrementFailedAttempts(email);
      const ip = getClientIp(req);
      incrementIpEmailFailed(ip, email);
    }

    if (authUser?.id) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('failed_otp_attempts')
        .eq('id', authUser.id)
        .maybeSingle();

      const attempts = (profile?.failed_otp_attempts || 0) + 1;
      const updates: any = { failed_otp_attempts: attempts };
      await supabase.from('profiles').update(updates).eq('id', authUser.id);
    }

    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}

async function handleMfaSetup(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {
    const authUser = await verifyAuthSession(req, supabase);
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: profile, error: pErr } = await supabase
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

    const { error: uErr } = await supabase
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
  } catch (err: any) {
    console.error('[MFA_SETUP] Setup error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleMfaVerify(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const { code, mode } = req.body;
  if (!code) {
    return res.status(400).json({ error: 'CODE_REQUIRED', message: 'Verification code is required.' });
  }

  try {
    const authUser = await verifyAuthSession(req, supabase);
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: profile, error: pErr } = await supabase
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
    let usedRecoveryCode: string | null = null;
    let updatedRecoveryCodes: string[] = [];

    if (isRecovery) {
      const codes: string[] = Array.isArray(profile.recovery_codes) ? profile.recovery_codes : [];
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
      await supabase
        .from('profiles')
        .update({ failed_otp_attempts: attempts })
        .eq('id', authUser.id);

      const email = authUser.email;
      if (email) {
        incrementFailedAttempts(email);
        const ip = getClientIp(req);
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
      const ip = getClientIp(req);
      clearIpEmailFailed(ip, email);
    }

    const updates: any = {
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

    const { error: uErr } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', authUser.id);

    if (uErr) throw uErr;

    if (usedRecoveryCode) {
      const ip = getClientIp(req);
      await supabase.from('auth_security_events').insert({
        user_id: authUser.id,
        event_type: 'mfa_recovery_code_used',
        ip_address: ip,
        metadata: { recovery_code: usedRecoveryCode }
      }).catch(err => console.error('[SECURITY_EVENT_ERR] Failed to log recovery code usage:', err.message));
    }

    return res.status(200).json({ success: true, mode });
  } catch (err: any) {
    console.error('[MFA_VERIFY] Verification error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleTelegramGenerateToken(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  try {
    const authUser = await verifyAuthSession(req, supabase);
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('pending_mfa')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profile?.pending_mfa === true) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Security Protocol: MFA verification is pending.' });
    }

    const token = Array.from(crypto.randomBytes(6)).map(b => (b % 10).toString()).join('');

    const deviceId = getCookie(req, 'device_token') || '';
    const authHeader = req.headers.authorization || '';
    const sessionId = crypto.createHash('sha256').update(authHeader).digest('hex');
    const expiresAt = new Date(Date.now() + 90 * 1000).toISOString();

    await supabase
      .from('telegram_pairing_tokens')
      .update({ used: true })
      .eq('user_id', authUser.id)
      .eq('used', false);

    const { error: insErr } = await supabase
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
  } catch (err: any) {
    console.error('[TELEGRAM_TOKEN] Token generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleTelegramPair(req: VercelRequest, res: VercelResponse) {
  setupResponseDelay(res);
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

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
  } catch (err: any) {
    console.error('[TELEGRAM_PAIR] Pairing error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}

async function handleCreateOrder(req: VercelRequest, res: VercelResponse) {
  const { amount, credits, type, currency = 'INR', receipt = 'receipt_' + Date.now() } = req.body;
  const instance = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID!, key_secret: process.env.RAZORPAY_KEY_SECRET! });
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const token = req.headers.authorization?.split(' ')[1];
  const { data: { user } } = await supabase.auth.getUser(token!);
  
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  // SECURITY GATE: block payments until OTP/MFA is fully verified
  const { data: profileRow, error: profileErr } = await supabase
    .from('profiles')
    .select('pending_mfa,status')
    .eq('id', user.id)
    .maybeSingle();
  if (profileErr || !profileRow) {
    return res.status(403).json({ error: 'Forbidden: Profile not available' });
  }
  if (profileRow.pending_mfa === true || profileRow.status !== 'active') {
    return res.status(403).json({ error: 'Forbidden: OTP not verified' });
  }

  try {
    const order = await instance.orders.create({ amount: Math.round(Number(amount) * 100), currency, receipt });
    
    // Create a pending record immediately to track the attempt
    await supabase.from('payments').insert({
      user_id: user.id,
      amount: amount,
      credits_added: credits || 0,
      plan_name: type,
      razorpay_order_id: order.id,
      status: 'pending'
    });

    return res.status(200).json(order);
  } catch (error: any) { 
    console.error("[PAYMENT] Order Creation Error:", error);
    return res.status(500).json({ error: 'Failed to create order' }); 
  }
}

async function handleVerifyPayment(req: VercelRequest, res: VercelResponse) {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } = req.body;
  const expectedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!).update(razorpay_order_id + '|' + razorpay_payment_id).digest('hex');
  if (expectedSignature !== razorpay_signature) return res.status(400).json({ error: 'Invalid signature' });
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  const token = req.headers.authorization?.split(' ')[1];
  const { data: { user } } = await supabase.auth.getUser(token!);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    // SECURITY GATE: block crediting until OTP/MFA is fully verified
    const { data: profileRow, error: profileErr } = await supabase
      .from('profiles')
      .select('pending_mfa,status')
      .eq('id', user.id)
      .maybeSingle();
    if (profileErr || !profileRow) {
      return res.status(403).json({ error: 'Forbidden: Profile not available' });
    }
    if (profileRow.pending_mfa === true || profileRow.status !== 'active') {
      return res.status(403).json({ error: 'Forbidden: OTP not verified' });
    }
    if (plan.credits) await supabase.rpc('add_credits', { p_user_id: user.id, p_amount: plan.credits });
    else if (plan.monthlyCredits) await supabase.rpc('activate_subscription', { p_user_id: user.id, p_level: plan.level, p_bonus_credits: plan.monthlyCredits });
    
    // Update the existing pending record to completed
    await supabase.from('payments')
      .update({ 
        status: 'completed', 
        razorpay_payment_id: razorpay_payment_id 
      })
      .eq('razorpay_order_id', razorpay_order_id);
      
    return res.status(200).json({ success: true });
  } catch (error: any) { return res.status(500).json({ error: error.message }); }
}

async function handlePaymentFailure(req: VercelRequest, res: VercelResponse) {
  const { razorpay_order_id, razorpay_payment_id, error_code, error_description } = req.body;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });
  
  try {
    await supabase.from('payments')
      .update({ 
        status: 'failed', 
        razorpay_payment_id: razorpay_payment_id || null 
      })
      .eq('razorpay_order_id', razorpay_order_id);
      
    return res.status(200).json({ success: true });
  } catch (error: any) { return res.status(500).json({ error: error.message }); }
}

// --- REFERRAL SYSTEM HANDLERS ---

async function handleReferralStats(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: 'Supabase configuration error' });

  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!validateEnv(res)) return;

  console.log(`[HANDLER] Incoming ${req.method} request to: ${req.url}`);

  const allowedOrigin = getAllowedOrigin(req.headers.origin);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://*.razorpay.com https://cdnjs.cloudflare.com https://challenges.cloudflare.com https://*.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com https://cdnjs.cloudflare.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");

  if (req.method === 'OPTIONS') return res.status(200).end();

  const url = req.url || '';
  const cleanPath = url.split('?')[0].replace(/\/$/, '');

  console.log(`[HANDLER] Normalized Path: ${cleanPath}`);

  // Route Mapping - Resilience for Vercel path variations
  const isPath = (p: string) => {
    const pNoApi = p.replace('/api', '');
    return cleanPath === p || cleanPath === pNoApi || cleanPath.endsWith(p) || cleanPath.endsWith(pNoApi);
  };

  if (isPath('/api/health') || isPath('/health')) return handleHealthCheck(req, res);
  if (isPath('/api/proxy') || isPath('/api/execute')) return handleProxy(req, res);
  if (isPath('/api/admin/test-node')) return handleTestNode(req, res);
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
  if (isPath('/api/auth/register')) return handleRegister(req, res);
  if (isPath('/api/auth/mfa/complete')) return handleMfaComplete(req, res);
  if (isPath('/api/auth/otp/failure')) return handleOtpFailure(req, res);
  if (isPath('/api/auth/mfa/setup')) return handleMfaSetup(req, res);
  if (isPath('/api/auth/mfa/verify')) return handleMfaVerify(req, res);
  if (isPath('/api/auth/telegram/generate-token')) return handleTelegramGenerateToken(req, res);
  if (isPath('/api/auth/telegram/pair')) return handleTelegramPair(req, res);
  if (isPath('/api/payments/create-order')) return handleCreateOrder(req, res);
  if (isPath('/api/payments/verify-payment')) return handleVerifyPayment(req, res);
  if (isPath('/api/payments/record-failure')) return handlePaymentFailure(req, res);
  if (isPath('/api/referral/stats')) return handleReferralStats(req, res);
  if (isPath('/api/referral/validate')) return handleValidateReferralCode(req, res);
  if (isPath('/api/admin/referrals')) return handleAdminReferrals(req, res);

  return res.status(404).json({ 
    error: 'ROUTE_NOT_FOUND', 
    message: `The requested endpoint ${cleanPath} is not registered in the hardened central handler.`,
    suggestion: 'Verify your vercel.json rewrites or the path spelling.'
  });
}
