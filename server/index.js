import express from 'express';
import cors from 'cors';
import axios from 'axios';
import PDFDocument from 'pdfkit';
import fs from 'fs-extra';
import path from 'path';

const app = express();
const port = 3001;

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',') 
  : ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://localhost:5173', 'http://127.0.0.1:5173'];

app.use(cors({
  origin: (origin, callback) => {
    // In development or if origin matches, allow it
    if (!origin || ALLOWED_ORIGINS.includes(origin) || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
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
    "PHONE_INTEL_KEY": process.env.PHONE_INTEL_KEY || ""
  };
};

let SECURE_VECTORS = loadVectors();

const saveVectors = () => {
  fs.writeJsonSync(VECTORS_FILE, SECURE_VECTORS, { spaces: 2 });
};

// --- AUTH MIDDLEWARE ---
const validateApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'] || req.headers['authorization']?.split(' ')[1];
  const serverKey = process.env.ADMIN_API_KEY || "ADMIN_DEV_KEY";
  
  if (!apiKey || apiKey !== serverKey) {
    return res.status(401).json({ error: "UNAUTHORIZED", details: "Invalid or missing API key" });
  }
  next();
};

const ensureAdmin = (req, res, next) => {
  // Simple admin check: check if a specific header or token property exists
  // For now, reuse API key logic or check for admin-specific key
  const adminSecret = req.headers['x-admin-secret'];
  if (adminSecret && adminSecret === process.env.ADMIN_SECRET) {
    return next();
  }
  
  // Alternative: if using JWT, check req.user.isAdmin
  // For this demo, we'll just check the standard API key
  validateApiKey(req, res, next);
};

// --- LOGGING & MONITORING ---
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// --- HELPER: TEMPLATE INJECTOR ---
const injectTemplate = (str, data) => {
  if (!str) return str;
  let result = str;
  Object.keys(data).forEach(key => {
    const value = data[key];
    const placeholder = `{{${key}}}`;
    // Escape regex special characters in placeholder
    const escapedPlaceholder = placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(escapedPlaceholder, 'g'), value);
  });
  return result;
};

// --- HELPER: RESPONSE NORMALIZER ---
const normalizeResponse = (data, mapping) => {
  if (!mapping) return data;
  try {
    const mapObj = typeof mapping === 'string' ? JSON.parse(mapping) : mapping;
    const normalized = {};
    
    Object.keys(mapObj).forEach(key => {
      const path = mapObj[key];
      // Basic path resolver with optional chaining
      const val = path.split('.').reduce((obj, p) => obj?.[p], data);
      normalized[key] = val ?? "NOT_FOUND";
    });
    
    return normalized;
  } catch (e) {
    console.error("Normalization Error:", e);
    return data;
  }
};

// --- EXECUTION ENGINE (PROXY) ---
app.post('/api/execute', validateApiKey, async (req, res) => {
  const { config, input } = req.body;

  if (!config || !config.url) {
    return res.status(400).json({ error: "INVALID_CONFIG", details: "API vector incomplete" });
  }

  // SSRF Protection & URL Validation
  try {
    const urlObj = new URL(config.url);
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      return res.status(400).json({ error: "INVALID_PROTOCOL", details: "Only HTTP/HTTPS protocols allowed" });
    }
    
    // Simple allowlist check or private IP rejection
    const privateIpPatterns = [
      /^127\./, /^10\./, /^172\.(1[6-9]|2[0-9]|3[0-1])\./, /^192\.168\./, 
      /^169\.254\./, /^localhost/
    ];
    
    if (privateIpPatterns.some(pattern => pattern.test(urlObj.hostname))) {
      return res.status(403).json({ error: "SSRF_PROTECTION", details: "Internal or private addresses are restricted" });
    }
  } catch (e) {
    return res.status(400).json({ error: "INVALID_URL", details: "Malformed API URL" });
  }

  try {
    // 1. Prepare sensitive data for injection
    const apiKey = SECURE_VECTORS[config.envKey] || "MISSING_VECTOR";
    const injectionData = {
      input: input || "",
      API_KEY: apiKey
    };

    // 2. Resolve templates safely
    const finalUrl = injectTemplate(config.url, injectionData);
    
    let finalHeaders = {};
    try {
      finalHeaders = config.headers ? JSON.parse(injectTemplate(config.headers, injectionData)) : {};
    } catch (e) {
      console.error("[PARSE_ERROR] Headers template invalid:", e.message);
      finalHeaders = {};
    }

    let finalBody = undefined;
    try {
      finalBody = config.bodyTemplate 
        ? JSON.parse(injectTemplate(config.bodyTemplate, injectionData)) 
        : (config.method === 'POST' ? { input } : undefined);
    } catch (e) {
      console.error("[PARSE_ERROR] Body template invalid:", e.message);
      finalBody = config.method === 'POST' ? { input } : undefined;
    }

    console.log(`[EXEC] Routing request to: ${config.method || 'GET'} ${finalUrl.split('?')[0]}...`);

    // 3. Execute request
    const response = await axios({
      method: config.method || 'GET',
      url: finalUrl,
      headers: finalHeaders,
      data: finalBody,
      timeout: config.timeout || 10000,
      validateStatus: () => true // Handle all status codes
    });

    // 4. Normalize response
    const normalizedData = normalizeResponse(response.data, config.responseMapping);

    // 5. Build clean intelligence package
    res.json({
      success: response.status >= 200 && response.status < 300,
      status: response.status,
      intel: normalizedData,
      latency: response.headers['x-response-time'] || 'N/A',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error(`[EXEC_FAILURE] ${error.message}`);
    res.status(500).json({ 
      error: "EXECUTION_FAILURE", 
      details: error.message,
      code: error.code 
    });
  }
});

// --- VECTOR REGISTRATION ---
app.post('/api/register-vector', ensureAdmin, (req, res) => {
  const { key, value, overwrite } = req.body;
  
  if (!key || !value) {
    return res.status(400).json({ error: "KEY_VALUE_REQUIRED" });
  }
  
  // Sanitize key (remove spaces, special chars)
  const sanitizedKey = key.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  
  if (SECURE_VECTORS[sanitizedKey] && !overwrite) {
    return res.status(409).json({ 
      error: "ALREADY_EXISTS", 
      details: `Vector ${sanitizedKey} already registered. Use overwrite:true to update.` 
    });
  }
  
  SECURE_VECTORS[sanitizedKey] = value;
  saveVectors();
  
  console.log(`[VECTOR_VAULT] Node key registered for: ${sanitizedKey} | Actor: ${req.headers['x-admin-id'] || 'ADMIN'}`);
  res.json({ success: true, message: `Vector ${sanitizedKey} registered successfully` });
});

// Health Check
app.get('/api/health', (req, res) => {
  res.send('Chitragupta Backend is Online');
});

// Mock Data for Reports (Unchanged)
const queryData = [
  { time: '00:00', active: 2400, error: 400 }, { time: '04:00', active: 1398, error: 210 },
  { time: '08:00', active: 9800, error: 2290 }, { time: '12:00', active: 3908, error: 2000 },
  { time: '16:00', active: 4800, error: 181 }, { time: '20:00', active: 3800, error: 250 },
  { time: '23:00', active: 4300, error: 210 },
];

const allocationData = [
  { module: 'Phone', credits: 400 }, { module: 'Vehicle', credits: 300 },
  { module: 'Corp', credits: 200 }, { module: 'Email', credits: 278 },
  { module: 'Standalone', credits: 189 },
];

app.get('/api/reports/download', (req, res) => {
  const doc = new PDFDocument({ margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=Reports.pdf');
  doc.pipe(res);
  const primaryColor = '#B0E4CC';
  doc.fillColor('#000000').rect(0, 0, 612, 120).fill();
  doc.fillColor(primaryColor).fontSize(24).text('CHITRAGUPTA', 50, 45, { characterSpacing: 2 });
  doc.fontSize(10).fillColor('#666666').text('INTELLIGENCE DOSSIER // NODE STATUS: ONLINE', 50, 75);
  doc.strokeColor(primaryColor).lineWidth(2).moveTo(50, 95).lineTo(562, 95).stroke();
  doc.moveDown(4);
  doc.fillColor('#333333').fontSize(14).text('01. PROTOCOL INTERACTION MATRIX', 50).moveDown(0.5);
  doc.fontSize(10).fillColor('#000000');
  const tableTop = doc.y;
  doc.text('TIME', 50, tableTop).text('ACTIVE QUERIES', 150, tableTop).text('ERROR RATE', 300, tableTop).text('STATUS', 450, tableTop);
  doc.moveTo(50, tableTop + 15).lineTo(562, tableTop + 15).lineWidth(1).stroke();
  let rowY = tableTop + 25;
  queryData.forEach(item => {
    doc.text(item.time, 50, rowY).text(item.active.toString(), 150, rowY).text(item.error.toString(), 300, rowY);
    doc.fillColor(item.error > 1000 ? '#ef4444' : '#22c55e').text(item.error > 1000 ? 'WARNING' : 'STABLE', 450, rowY).fillColor('#000000');
    rowY += 20;
  });
  if (rowY > 650) { doc.addPage(); rowY = 50; } else { rowY += 30; }
  doc.fillColor('#333333').fontSize(14).text('02. CREDIT ALLOCATION VECTORS', 50, rowY).moveDown(0.5);
  rowY = doc.y;
  doc.fontSize(10).fillColor('#000000');
  allocationData.forEach(entry => {
    doc.text(`${entry.module}:`, 50, rowY);
    doc.rect(150, rowY - 2, entry.credits / 2, 8).fill(primaryColor);
    doc.fillColor('#000000').text(`${entry.credits} units`, 400, rowY);
    rowY += 25;
  });
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fontSize(8).fillColor('#999999').text(`Generated: ${new Date().toLocaleString()} | Security Clearance: Level 3 | Page ${i + 1} of ${range.count}`, 50, 750, { align: 'center', width: 512 });
  }
  doc.end();
});

export default app;

if (process.env.NODE_ENV !== 'production' && process.argv[1] && process.argv[1].endsWith('index.js')) {
  const host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => {
    console.log(`Backend server running at http://${host}:${port}`);
  });
}
