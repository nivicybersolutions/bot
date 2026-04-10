import express from 'express';
import cors from 'cors';

import path from 'path';
import fs from 'fs-extra';
import dotenv from 'dotenv';
dotenv.config({ path: ['.env.local', '.env'] });
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = 3001;

// --- CONFIG ---
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',') 
  : ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://localhost:5173', 'http://127.0.0.1:5173'];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
app.use(express.json());

const VECTORS_FILE = path.join(process.cwd(), 'secure_vectors.json');

const loadVectors = () => {
  if (fs.existsSync(VECTORS_FILE)) {
    return fs.readJsonSync(VECTORS_FILE);
  }
  return {
    "RAPIDAPI_IP_LOCATION": process.env.RAPIDAPI_IP_LOCATION || "",
    "PHONE_INTEL_KEY": process.env.PHONE_INTEL_KEY || "",
    "ADMIN_API_KEY": process.env.ADMIN_API_KEY || "ADMIN_DEV_KEY"
  };
};

let SECURE_VECTORS = loadVectors();

// --- HELPERS ---

const escapeRegExp = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const injectTemplate = (template, input, apiKey) => {
  if (!template) return '';
  let result = template;
  result = result.replace(new RegExp(escapeRegExp('{{input}}'), 'g'), input);
  result = result.replace(new RegExp(escapeRegExp('{{API_KEY}}'), 'g'), apiKey);
  return result;
};

const getNestedProperty = (obj, path) => {
  return path.split('.').reduce((prev, curr) => prev ? prev[curr] : undefined, obj);
};

const normalizeResponse = (data, mappingStr) => {
  if (!mappingStr) return data;
  try {
    const mapping = JSON.parse(mappingStr);
    const result = {};
    for (const [key, path] of Object.entries(mapping)) {
      result[key] = getNestedProperty(data, path) ?? 'N/A';
    }
    return result;
  } catch (e) {
    return data;
  }
};

const detectInputType = (input) => {
  if (/^[\d+ ]+$/.test(input)) return 'phone';
  if (input.includes('@')) return 'email';
  if (/^[A-Z]{2}\d{2}[A-Z]{1,2}\d{4}$/.test(input.toUpperCase())) return 'vehicle';
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(input.toUpperCase())) return 'gst';
  return 'generic';
};

// --- CORE ENGINE ---

/**
 * STEP 2 & 3: Execution Logic
 */
async function executeNode(node, input) {
  // Priority: provided key (dynamic node) -> secure vector (system node)
  const apiKey = node.key || SECURE_VECTORS[node.envKey] || '';
  const url = injectTemplate(node.url, input, apiKey);
  const rawHeaders = JSON.parse(injectTemplate(node.headers || '{}', input, apiKey));
  
  // Mimic browser to prevent being blocked by some API providers
  const host = new URL(url).host;
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': `https://${host}/`,
    'Origin': `https://${host}`,
    'Connection': 'keep-alive',
    ...rawHeaders
  };

  const body = node.method === 'POST' ? JSON.parse(injectTemplate(node.bodyTemplate || '{}', input, apiKey)) : null;

  console.log(`[VECTOR_PROBE] Testing Node: ${node.name || 'DYNAMIC'} | URL: ${url.split('?')[0]}...`);

  try {
    const response = await fetch(url, {
      method: node.method || 'GET',
      headers: headers,
      body: node.method === 'POST' ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(15000) // Increased to 15s
    });

    if (!response.ok) {
      console.error(`[VECTOR_FAIL] ${node.name}: HTTP ${response.status}`);
      return { success: false, error: `Provider returned HTTP ${response.status}`, code: response.status };
    }

    const data = await response.json();
    return { success: true, data };
  } catch (err) {
    console.error(`[VECTOR_CRITICAL] ${node.name}:`, err.message);
    return { success: false, error: err.message, code: 500 };
  }
}

app.post('/api/execute', async (req, res) => {
  const { config, input, userBalance = 100 } = req.body;
  const actionName = config.action || config.mode || 'Unknown Action';
  const actionCost = config.cost || 5;

  // STEP 1: PRE-FLIGHT CHECK
  // Check Node availability (Logic: if we have a primary config, we proceed)
  if (!config.url) {
    return res.status(400).json({
      success: false,
      error: `⚠️ NO ACTIVE VECTOR FOUND FOR ${actionName.toUpperCase()}. Contact your administrator to connect an API node.`
    });
  }

  // Check Credit Balance
  if (userBalance < actionCost) {
    return res.status(402).json({
      success: false,
      error: `💳 INSUFFICIENT CREDITS. This query costs ${actionCost} credits. Your balance: ${userBalance} credits. Top up your wallet to continue.`
    });
  }

  // STEP 2: BUILD REQUEST (Automated Input Detection already handled in executeNode templates)
  // config.inputType = detectInputType(input); // Diagnostic

  // STEP 3: EXECUTE PRIMARY NODE
  let result = await executeNode(config, input);
  let usedNode = 'PRIMARY';

  // STEP 4: FAILOVER TO BACKUP NODE
  if (!result.success && config.backupNode) {
    console.log(`[FAILOVER] Primary node failed for ${actionName}. Trying backup...`);
    result = await executeNode(config.backupNode, input);
    usedNode = 'BACKUP';
  }

  if (!result.success) {
    const errorMsg = "🔴 QUERY FAILED — ALL VECTORS OFFLINE. No data could be retrieved for this query. No credits have been deducted. Please try again shortly.";
    return res.status(502).json({
      success: false,
      error: errorMsg,
      intel: { success: false, message: errorMsg, code: 502 }
    });
  }

  // STEP 5: VALIDATE THE RESPONSE
  const normalizedData = normalizeResponse(result.data, config.responseMapping);
  
  // Check if meaningful data exists (all fields 'N/A'?)
  const hasData = Object.values(normalizedData).some(v => v !== 'N/A' && v !== null && v !== '');
  if (!hasData) {
    const emptyMsg = "⚪ NO DATA FOUND. No records exist for this query in available sources. No credits have been deducted.";
    return res.json({
      success: false,
      error: emptyMsg,
      intel: { success: false, message: emptyMsg, code: 404 }
    });
  }

  // STEP 6: DEDUCT CREDITS (Handled by returning success flag to frontend, or logic here)
  // LOGGING (Implicitly success here)
  console.log(`[EXECUTION] ${actionName} | Node: ${usedNode} | Latency: ${result.latency}ms | Credits: ${actionCost}`);

  // STEP 7: GENERATE OUTPUT (Frontend handles the formatting based on this success response)
  res.json({
    success: true,
    intel: normalizedData,
    nodeUsed: usedNode,
    latency: result.latency,
    creditsUsed: actionCost
  });
});

app.post('/api/register-vector', async (req, res) => {
  const { key, value } = req.body;
  const adminKey = req.headers['authorization']?.split(' ')[1];

  if (adminKey !== (SECURE_VECTORS.ADMIN_API_KEY || "ADMIN_DEV_KEY")) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }

  SECURE_VECTORS[key] = value;
  try {
    fs.writeJsonSync(VECTORS_FILE, SECURE_VECTORS, { spaces: 2 });
  } catch (err) {
    console.warn('[VECTOR] Could not persist vector to disk (Vercel read-only FS):', err.message);
  }
  res.json({ success: true });
});


// Forwards requests to ANY external API, bypassing CORS.
// Frontend sends: /api-proxy?target=https://some-api.com/endpoint?key=abc&num=123
app.all('/api-proxy', async (req, res) => {
  const targetUrl = req.query.target;
  
  if (!targetUrl) {
    return res.status(400).json({ error: 'Missing target URL parameter' });
  }

  console.log(`[PROXY BRIDGE] Forwarding to: ${targetUrl}`);

  try {
    const targetHost = new URL(targetUrl).host;
    
    const forwardHeaders = { ...req.headers };
    delete forwardHeaders['host'];
    delete forwardHeaders['connection'];
    delete forwardHeaders['content-length'];

    const fetchOptions = {
      method: req.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        ...forwardHeaders,
        'Referer': `https://${targetHost}/`,
        'Origin': `https://${targetHost}`,
      },
      signal: AbortSignal.timeout(45000)
    };

    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const response = await fetch(targetUrl, fetchOptions);

    const contentType = response.headers.get('content-type') || '';
    
    if (contentType.includes('application/json')) {
      const data = await response.json();
      return res.status(response.status).json(data);
    } else {
      const text = await response.text();
      // Try to parse as JSON anyway
      try {
        const data = JSON.parse(text);
        return res.status(response.status).json(data);
      } catch {
        return res.status(response.status).send(text);
      }
    }
  } catch (err) {
    console.error(`[PROXY ERROR]`, err.message);
    return res.status(502).json({ error: `Proxy bridge failure: ${err.message}` });
  }
});
// --- SUPABASE ADMIN CLIENT (SERVICE ROLE - NEVER EXPOSE TO FRONTEND) ---

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

let supabaseAdmin = null;
let supabaseAnon = null;

if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  console.log('[SUPABASE] Admin client initialized with service role.');
} else {
  console.warn('[SUPABASE] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — admin endpoints disabled.');
}

if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  supabaseAnon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// --- ADMIN AUTH MIDDLEWARE ---
// Verifies the caller is a valid admin by checking their JWT against the admins table
const requireAdmin = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verify the JWT and get the user
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }

    // Check if the user is in the admins table
    const { data: adminData, error: adminError } = await supabaseAdmin
      .from('admins')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();

    if (adminError || !adminData) {
      return res.status(403).json({ error: 'Access denied. Admin privileges required.' });
    }

    req.adminUser = user;
    next();
  } catch (err) {
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
};

// --- SECURE USER CREATION ENDPOINT ---
app.post('/api/admin/create-user', requireAdmin, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: 'Supabase admin client not configured. Check server env vars.' });
  }

  const { email, password, full_name, phone, role, level } = req.body;

  // Validation
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const validLevels = [1, 2, 3];
  const userLevel = validLevels.includes(Number(level)) ? Number(level) : 1;

  let createdAuthUser = null;

  try {
    // STEP 1: Create user in Supabase Auth (bypasses email confirmation)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm so admin-created users can log in immediately
      user_metadata: { full_name: full_name || '', phone: phone || '' }
    });

    if (authError) {
      // Handle duplicate email
      if (authError.message?.includes('already been registered') || authError.message?.includes('already exists')) {
        return res.status(409).json({ error: `Email ${email} is already registered in the system.` });
      }
      throw authError;
    }

    createdAuthUser = authData.user;
    if (!createdAuthUser?.id) {
      throw new Error('Auth user created but no ID returned.');
    }

    console.log(`[USER_CREATE] Auth user created: ${createdAuthUser.id} (${email})`);

    // STEP 2: Insert into profiles table
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      id: createdAuthUser.id,
      full_name: full_name || '',
      email: email,
      phone: phone || '',
      role: (role || 'student').toLowerCase(),
      level: userLevel,
      status: 'active', // Admin-created users are active immediately
      credits: 0,
    }, { onConflict: 'id' });

    if (profileError) {
      // ROLLBACK: Delete the auth user since profile creation failed
      console.error(`[USER_CREATE] Profile insert failed, rolling back auth user: ${createdAuthUser.id}`);
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUser.id);
      throw profileError;
    }

    console.log(`[USER_CREATE] Profile synced for: ${email} | Level: L${userLevel} | Role: ${role || 'student'}`);

    // STEP 3: Return success (never return sensitive data)
    return res.status(201).json({
      success: true,
      message: `User ${full_name || email} created successfully.`,
      user: {
        id: createdAuthUser.id,
        email: email,
        level: userLevel,
        role: (role || 'student').toLowerCase(),
        status: 'active'
      }
    });

  } catch (err) {
    console.error('[USER_CREATE] Error:', err.message);

    // If we created an auth user but something else failed, clean up
    if (createdAuthUser?.id) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(createdAuthUser.id);
        console.log(`[USER_CREATE] Rolled back auth user: ${createdAuthUser.id}`);
      } catch (rollbackErr) {
        console.error('[USER_CREATE] Rollback failed:', rollbackErr.message);
      }
    }

    return res.status(500).json({ error: err.message || 'User creation failed.' });
  }
});

app.get('/api/health', (req, res) => {
  res.send('Chitragupta Backend is Online');
});

export default app;

if (process.env.NODE_ENV !== 'production' && process.argv[1] && process.argv[1].endsWith('index.js')) {
  const host = process.env.HOST || '0.0.0.0';
  app.listen(port, host, () => {
    console.log(`Backend server running at http://${host}:${port}`);
  });
}
