// vite.config.ts
import { defineConfig } from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/vite/dist/node/index.js";
import react from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/@vitejs/plugin-react-swc/index.js";
import path2 from "path";

// server/index.js
import express from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/express/index.js";
import cors from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/cors/lib/index.js";
import path from "path";
import fs from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/fs-extra/lib/index.js";
import dotenv from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/dotenv/lib/main.js";
import { fileURLToPath } from "url";
import { createClient } from "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/node_modules/@supabase/supabase-js/dist/index.mjs";
var __vite_injected_original_import_meta_url = "file:///C:/Users/spmte/Downloads/Projects/chitrgupta-dashboard-design/server/index.js";
dotenv.config({ path: [".env.local", ".env"] });
var __filename = fileURLToPath(__vite_injected_original_import_meta_url);
var __dirname2 = path.dirname(__filename);
var app = express();
var port = 3001;
var ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",") : ["http://localhost:8080", "http://127.0.0.1:8080", "http://localhost:5173", "http://127.0.0.1:5173"];
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || process.env.NODE_ENV !== "production") {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true
}));
app.use(express.json());
var VECTORS_FILE = path.join(process.cwd(), "secure_vectors.json");
var loadVectors = () => {
  if (fs.existsSync(VECTORS_FILE)) {
    return fs.readJsonSync(VECTORS_FILE);
  }
  return {
    "RAPIDAPI_IP_LOCATION": process.env.RAPIDAPI_IP_LOCATION || "",
    "PHONE_INTEL_KEY": process.env.PHONE_INTEL_KEY || "",
    "ADMIN_API_KEY": process.env.ADMIN_API_KEY || "ADMIN_DEV_KEY"
  };
};
var SECURE_VECTORS = loadVectors();
var escapeRegExp = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};
var injectTemplate = (template, input, apiKey) => {
  if (!template) return "";
  let result = template;
  result = result.replace(new RegExp(escapeRegExp("{{input}}"), "g"), input);
  result = result.replace(new RegExp(escapeRegExp("{{API_KEY}}"), "g"), apiKey);
  return result;
};
var getNestedProperty = (obj, path3) => {
  return path3.split(".").reduce((prev, curr) => prev ? prev[curr] : void 0, obj);
};
var normalizeResponse = (data, mappingStr) => {
  if (!mappingStr) return data;
  try {
    const mapping = JSON.parse(mappingStr);
    const result = {};
    for (const [key, path3] of Object.entries(mapping)) {
      result[key] = getNestedProperty(data, path3) ?? "N/A";
    }
    return result;
  } catch (e) {
    return data;
  }
};
async function executeNode(node, input) {
  const apiKey = node.key || SECURE_VECTORS[node.envKey] || "";
  const url = injectTemplate(node.url, input, apiKey);
  const rawHeaders = JSON.parse(injectTemplate(node.headers || "{}", input, apiKey));
  const host = new URL(url).host;
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": `https://${host}/`,
    "Origin": `https://${host}`,
    "Connection": "keep-alive",
    ...rawHeaders
  };
  const body = node.method === "POST" ? JSON.parse(injectTemplate(node.bodyTemplate || "{}", input, apiKey)) : null;
  console.log(`[VECTOR_PROBE] Testing Node: ${node.name || "DYNAMIC"} | URL: ${url.split("?")[0]}...`);
  try {
    const response = await fetch(url, {
      method: node.method || "GET",
      headers,
      body: node.method === "POST" ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(15e3)
      // Increased to 15s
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
app.post("/api/execute", async (req, res) => {
  const { config, input, userBalance = 100 } = req.body;
  const actionName = config.action || config.mode || "Unknown Action";
  const actionCost = config.cost || 5;
  if (!config.url) {
    return res.status(400).json({
      success: false,
      error: `\u26A0\uFE0F NO ACTIVE VECTOR FOUND FOR ${actionName.toUpperCase()}. Contact your administrator to connect an API node.`
    });
  }
  if (userBalance < actionCost) {
    return res.status(402).json({
      success: false,
      error: `\u{1F4B3} INSUFFICIENT CREDITS. This query costs ${actionCost} credits. Your balance: ${userBalance} credits. Top up your wallet to continue.`
    });
  }
  let result = await executeNode(config, input);
  let usedNode = "PRIMARY";
  if (!result.success && config.backupNode) {
    console.log(`[FAILOVER] Primary node failed for ${actionName}. Trying backup...`);
    result = await executeNode(config.backupNode, input);
    usedNode = "BACKUP";
  }
  if (!result.success) {
    const errorMsg = "\u{1F534} QUERY FAILED \u2014 ALL VECTORS OFFLINE. No data could be retrieved for this query. No credits have been deducted. Please try again shortly.";
    return res.status(502).json({
      success: false,
      error: errorMsg,
      intel: { success: false, message: errorMsg, code: 502 }
    });
  }
  const normalizedData = normalizeResponse(result.data, config.responseMapping);
  const hasData = Object.values(normalizedData).some((v) => v !== "N/A" && v !== null && v !== "");
  if (!hasData) {
    const emptyMsg = "\u26AA NO DATA FOUND. No records exist for this query in available sources. No credits have been deducted.";
    return res.json({
      success: false,
      error: emptyMsg,
      intel: { success: false, message: emptyMsg, code: 404 }
    });
  }
  console.log(`[EXECUTION] ${actionName} | Node: ${usedNode} | Latency: ${result.latency}ms | Credits: ${actionCost}`);
  res.json({
    success: true,
    intel: normalizedData,
    nodeUsed: usedNode,
    latency: result.latency,
    creditsUsed: actionCost
  });
});
app.post("/api/register-vector", async (req, res) => {
  const { key, value } = req.body;
  const adminKey = req.headers["authorization"]?.split(" ")[1];
  if (adminKey !== (SECURE_VECTORS.ADMIN_API_KEY || "ADMIN_DEV_KEY")) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }
  SECURE_VECTORS[key] = value;
  try {
    fs.writeJsonSync(VECTORS_FILE, SECURE_VECTORS, { spaces: 2 });
  } catch (err) {
    console.warn("[VECTOR] Could not persist vector to disk (Vercel read-only FS):", err.message);
  }
  res.json({ success: true });
});
app.all("/api-proxy", async (req, res) => {
  const targetUrl = req.query.target;
  if (!targetUrl) {
    return res.status(400).json({ error: "Missing target URL parameter" });
  }
  console.log(`[PROXY BRIDGE] Forwarding to: ${targetUrl}`);
  try {
    const targetHost = new URL(targetUrl).host;
    const forwardHeaders = { ...req.headers };
    delete forwardHeaders["host"];
    delete forwardHeaders["connection"];
    delete forwardHeaders["content-length"];
    const fetchOptions = {
      method: req.method || "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        ...forwardHeaders,
        "Referer": `https://${targetHost}/`,
        "Origin": `https://${targetHost}`
      },
      signal: AbortSignal.timeout(15e3)
    };
    if (["POST", "PUT", "PATCH"].includes(req.method)) {
      fetchOptions.body = JSON.stringify(req.body);
    }
    const response = await fetch(targetUrl, fetchOptions);
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await response.json();
      return res.status(response.status).json(data);
    } else {
      const text = await response.text();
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
var SUPABASE_URL = process.env.SUPABASE_URL;
var SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
var SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
var supabaseAdmin = null;
var supabaseAnon = null;
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  console.log("[SUPABASE] Admin client initialized with service role.");
} else {
  console.warn("[SUPABASE] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY \u2014 admin endpoints disabled.");
}
if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  supabaseAnon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
var requireAdmin = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing authorization header." });
  }
  const token = authHeader.split(" ")[1];
  try {
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ error: "Invalid or expired token." });
    }
    const { data: adminData, error: adminError } = await supabaseAdmin.from("admins").select("id").eq("id", user.id).maybeSingle();
    if (adminError || !adminData) {
      return res.status(403).json({ error: "Access denied. Admin privileges required." });
    }
    req.adminUser = user;
    next();
  } catch (err) {
    return res.status(500).json({ error: "Authentication verification failed." });
  }
};
app.post("/api/admin/create-user", requireAdmin, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase admin client not configured. Check server env vars." });
  }
  const { email, password, full_name, phone, role, level } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }
  const validLevels = [1, 2, 3];
  const userLevel = validLevels.includes(Number(level)) ? Number(level) : 1;
  let createdAuthUser = null;
  try {
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      // Auto-confirm so admin-created users can log in immediately
      user_metadata: { full_name: full_name || "", phone: phone || "" }
    });
    if (authError) {
      if (authError.message?.includes("already been registered") || authError.message?.includes("already exists")) {
        return res.status(409).json({ error: `Email ${email} is already registered in the system.` });
      }
      throw authError;
    }
    createdAuthUser = authData.user;
    if (!createdAuthUser?.id) {
      throw new Error("Auth user created but no ID returned.");
    }
    console.log(`[USER_CREATE] Auth user created: ${createdAuthUser.id} (${email})`);
    const { error: profileError } = await supabaseAdmin.from("profiles").upsert({
      id: createdAuthUser.id,
      full_name: full_name || "",
      email,
      phone: phone || "",
      role: (role || "student").toLowerCase(),
      level: userLevel,
      status: "active",
      // Admin-created users are active immediately
      credits: 0
    }, { onConflict: "id" });
    if (profileError) {
      console.error(`[USER_CREATE] Profile insert failed, rolling back auth user: ${createdAuthUser.id}`);
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUser.id);
      throw profileError;
    }
    console.log(`[USER_CREATE] Profile synced for: ${email} | Level: L${userLevel} | Role: ${role || "student"}`);
    return res.status(201).json({
      success: true,
      message: `User ${full_name || email} created successfully.`,
      user: {
        id: createdAuthUser.id,
        email,
        level: userLevel,
        role: (role || "student").toLowerCase(),
        status: "active"
      }
    });
  } catch (err) {
    console.error("[USER_CREATE] Error:", err.message);
    if (createdAuthUser?.id) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(createdAuthUser.id);
        console.log(`[USER_CREATE] Rolled back auth user: ${createdAuthUser.id}`);
      } catch (rollbackErr) {
        console.error("[USER_CREATE] Rollback failed:", rollbackErr.message);
      }
    }
    return res.status(500).json({ error: err.message || "User creation failed." });
  }
});
app.get("/api/health", (req, res) => {
  res.send("Chitragupta Backend is Online");
});
var server_default = app;
if (process.env.NODE_ENV !== "production" && process.argv[1] && process.argv[1].endsWith("index.js")) {
  const host = process.env.HOST || "0.0.0.0";
  app.listen(port, host, () => {
    console.log(`Backend server running at http://${host}:${port}`);
  });
}

// vite.config.ts
var __vite_injected_original_dirname = "C:\\Users\\spmte\\Downloads\\Projects\\chitrgupta-dashboard-design";
var vite_config_default = defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false
    }
  },
  plugins: [
    react(),
    {
      name: "express-plugin",
      configureServer(server) {
        server.middlewares.use(server_default);
      }
    }
  ],
  resolve: {
    alias: {
      "@": path2.resolve(__vite_injected_original_dirname, "./src")
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"]
  }
}));
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiLCAic2VydmVyL2luZGV4LmpzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZGlybmFtZSA9IFwiQzpcXFxcVXNlcnNcXFxcc3BtdGVcXFxcRG93bmxvYWRzXFxcXFByb2plY3RzXFxcXGNoaXRyZ3VwdGEtZGFzaGJvYXJkLWRlc2lnblwiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9maWxlbmFtZSA9IFwiQzpcXFxcVXNlcnNcXFxcc3BtdGVcXFxcRG93bmxvYWRzXFxcXFByb2plY3RzXFxcXGNoaXRyZ3VwdGEtZGFzaGJvYXJkLWRlc2lnblxcXFx2aXRlLmNvbmZpZy50c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vQzovVXNlcnMvc3BtdGUvRG93bmxvYWRzL1Byb2plY3RzL2NoaXRyZ3VwdGEtZGFzaGJvYXJkLWRlc2lnbi92aXRlLmNvbmZpZy50c1wiO2ltcG9ydCB7IGRlZmluZUNvbmZpZywgVml0ZURldlNlcnZlciB9IGZyb20gXCJ2aXRlXCI7XG5pbXBvcnQgcmVhY3QgZnJvbSBcIkB2aXRlanMvcGx1Z2luLXJlYWN0LXN3Y1wiO1xuaW1wb3J0IHBhdGggZnJvbSBcInBhdGhcIjtcbi8vIEB0cy1pZ25vcmVcbmltcG9ydCBleHByZXNzQXBwIGZyb20gXCIuL3NlcnZlci9pbmRleC5qc1wiO1xuXG4vLyBodHRwczovL3ZpdGVqcy5kZXYvY29uZmlnL1xuZXhwb3J0IGRlZmF1bHQgZGVmaW5lQ29uZmlnKCh7IG1vZGUgfTogeyBtb2RlOiBzdHJpbmcgfSkgPT4gKHtcbiAgc2VydmVyOiB7XG4gICAgaG9zdDogXCI6OlwiLFxuICAgIHBvcnQ6IDgwODAsXG4gICAgaG1yOiB7XG4gICAgICBvdmVybGF5OiBmYWxzZSxcbiAgICB9XG4gIH0sXG5cbiAgcGx1Z2luczogW1xuICAgIHJlYWN0KCksXG4gICAge1xuICAgICAgbmFtZTogJ2V4cHJlc3MtcGx1Z2luJyxcbiAgICAgIGNvbmZpZ3VyZVNlcnZlcihzZXJ2ZXI6IFZpdGVEZXZTZXJ2ZXIpIHtcbiAgICAgICAgc2VydmVyLm1pZGRsZXdhcmVzLnVzZShleHByZXNzQXBwKTtcbiAgICAgIH1cbiAgICB9XG4gIF0sXG4gIHJlc29sdmU6IHtcbiAgICBhbGlhczoge1xuICAgICAgXCJAXCI6IHBhdGgucmVzb2x2ZShfX2Rpcm5hbWUsIFwiLi9zcmNcIiksXG4gICAgfSxcbiAgICBkZWR1cGU6IFtcInJlYWN0XCIsIFwicmVhY3QtZG9tXCIsIFwicmVhY3QvanN4LXJ1bnRpbWVcIiwgXCJyZWFjdC9qc3gtZGV2LXJ1bnRpbWVcIl0sXG4gIH0sXG59KSk7XG4iLCAiY29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2Rpcm5hbWUgPSBcIkM6XFxcXFVzZXJzXFxcXHNwbXRlXFxcXERvd25sb2Fkc1xcXFxQcm9qZWN0c1xcXFxjaGl0cmd1cHRhLWRhc2hib2FyZC1kZXNpZ25cXFxcc2VydmVyXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFxzcG10ZVxcXFxEb3dubG9hZHNcXFxcUHJvamVjdHNcXFxcY2hpdHJndXB0YS1kYXNoYm9hcmQtZGVzaWduXFxcXHNlcnZlclxcXFxpbmRleC5qc1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vQzovVXNlcnMvc3BtdGUvRG93bmxvYWRzL1Byb2plY3RzL2NoaXRyZ3VwdGEtZGFzaGJvYXJkLWRlc2lnbi9zZXJ2ZXIvaW5kZXguanNcIjtpbXBvcnQgZXhwcmVzcyBmcm9tICdleHByZXNzJztcbmltcG9ydCBjb3JzIGZyb20gJ2NvcnMnO1xuXG5pbXBvcnQgcGF0aCBmcm9tICdwYXRoJztcbmltcG9ydCBmcyBmcm9tICdmcy1leHRyYSc7XG5pbXBvcnQgZG90ZW52IGZyb20gJ2RvdGVudic7XG5kb3RlbnYuY29uZmlnKHsgcGF0aDogWycuZW52LmxvY2FsJywgJy5lbnYnXSB9KTtcbmltcG9ydCB7IGZpbGVVUkxUb1BhdGggfSBmcm9tICd1cmwnO1xuaW1wb3J0IHsgY3JlYXRlQ2xpZW50IH0gZnJvbSAnQHN1cGFiYXNlL3N1cGFiYXNlLWpzJztcblxuY29uc3QgX19maWxlbmFtZSA9IGZpbGVVUkxUb1BhdGgoaW1wb3J0Lm1ldGEudXJsKTtcbmNvbnN0IF9fZGlybmFtZSA9IHBhdGguZGlybmFtZShfX2ZpbGVuYW1lKTtcblxuY29uc3QgYXBwID0gZXhwcmVzcygpO1xuY29uc3QgcG9ydCA9IDMwMDE7XG5cbi8vIC0tLSBDT05GSUcgLS0tXG5jb25zdCBBTExPV0VEX09SSUdJTlMgPSBwcm9jZXNzLmVudi5BTExPV0VEX09SSUdJTlMgXG4gID8gcHJvY2Vzcy5lbnYuQUxMT1dFRF9PUklHSU5TLnNwbGl0KCcsJykgXG4gIDogWydodHRwOi8vbG9jYWxob3N0OjgwODAnLCAnaHR0cDovLzEyNy4wLjAuMTo4MDgwJywgJ2h0dHA6Ly9sb2NhbGhvc3Q6NTE3MycsICdodHRwOi8vMTI3LjAuMC4xOjUxNzMnXTtcblxuYXBwLnVzZShjb3JzKHtcbiAgb3JpZ2luOiAob3JpZ2luLCBjYWxsYmFjaykgPT4ge1xuICAgIGlmICghb3JpZ2luIHx8IEFMTE9XRURfT1JJR0lOUy5pbmNsdWRlcyhvcmlnaW4pIHx8IHByb2Nlc3MuZW52Lk5PREVfRU5WICE9PSAncHJvZHVjdGlvbicpIHtcbiAgICAgIGNhbGxiYWNrKG51bGwsIHRydWUpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjYWxsYmFjayhuZXcgRXJyb3IoJ05vdCBhbGxvd2VkIGJ5IENPUlMnKSk7XG4gICAgfVxuICB9LFxuICBjcmVkZW50aWFsczogdHJ1ZVxufSkpO1xuYXBwLnVzZShleHByZXNzLmpzb24oKSk7XG5cbmNvbnN0IFZFQ1RPUlNfRklMRSA9IHBhdGguam9pbihwcm9jZXNzLmN3ZCgpLCAnc2VjdXJlX3ZlY3RvcnMuanNvbicpO1xuXG5jb25zdCBsb2FkVmVjdG9ycyA9ICgpID0+IHtcbiAgaWYgKGZzLmV4aXN0c1N5bmMoVkVDVE9SU19GSUxFKSkge1xuICAgIHJldHVybiBmcy5yZWFkSnNvblN5bmMoVkVDVE9SU19GSUxFKTtcbiAgfVxuICByZXR1cm4ge1xuICAgIFwiUkFQSURBUElfSVBfTE9DQVRJT05cIjogcHJvY2Vzcy5lbnYuUkFQSURBUElfSVBfTE9DQVRJT04gfHwgXCJcIixcbiAgICBcIlBIT05FX0lOVEVMX0tFWVwiOiBwcm9jZXNzLmVudi5QSE9ORV9JTlRFTF9LRVkgfHwgXCJcIixcbiAgICBcIkFETUlOX0FQSV9LRVlcIjogcHJvY2Vzcy5lbnYuQURNSU5fQVBJX0tFWSB8fCBcIkFETUlOX0RFVl9LRVlcIlxuICB9O1xufTtcblxubGV0IFNFQ1VSRV9WRUNUT1JTID0gbG9hZFZlY3RvcnMoKTtcblxuLy8gLS0tIEhFTFBFUlMgLS0tXG5cbmNvbnN0IGVzY2FwZVJlZ0V4cCA9IChzdHJpbmcpID0+IHtcbiAgcmV0dXJuIHN0cmluZy5yZXBsYWNlKC9bLiorP14ke30oKXxbXFxdXFxcXF0vZywgJ1xcXFwkJicpO1xufTtcblxuY29uc3QgaW5qZWN0VGVtcGxhdGUgPSAodGVtcGxhdGUsIGlucHV0LCBhcGlLZXkpID0+IHtcbiAgaWYgKCF0ZW1wbGF0ZSkgcmV0dXJuICcnO1xuICBsZXQgcmVzdWx0ID0gdGVtcGxhdGU7XG4gIHJlc3VsdCA9IHJlc3VsdC5yZXBsYWNlKG5ldyBSZWdFeHAoZXNjYXBlUmVnRXhwKCd7e2lucHV0fX0nKSwgJ2cnKSwgaW5wdXQpO1xuICByZXN1bHQgPSByZXN1bHQucmVwbGFjZShuZXcgUmVnRXhwKGVzY2FwZVJlZ0V4cCgne3tBUElfS0VZfX0nKSwgJ2cnKSwgYXBpS2V5KTtcbiAgcmV0dXJuIHJlc3VsdDtcbn07XG5cbmNvbnN0IGdldE5lc3RlZFByb3BlcnR5ID0gKG9iaiwgcGF0aCkgPT4ge1xuICByZXR1cm4gcGF0aC5zcGxpdCgnLicpLnJlZHVjZSgocHJldiwgY3VycikgPT4gcHJldiA/IHByZXZbY3Vycl0gOiB1bmRlZmluZWQsIG9iaik7XG59O1xuXG5jb25zdCBub3JtYWxpemVSZXNwb25zZSA9IChkYXRhLCBtYXBwaW5nU3RyKSA9PiB7XG4gIGlmICghbWFwcGluZ1N0cikgcmV0dXJuIGRhdGE7XG4gIHRyeSB7XG4gICAgY29uc3QgbWFwcGluZyA9IEpTT04ucGFyc2UobWFwcGluZ1N0cik7XG4gICAgY29uc3QgcmVzdWx0ID0ge307XG4gICAgZm9yIChjb25zdCBba2V5LCBwYXRoXSBvZiBPYmplY3QuZW50cmllcyhtYXBwaW5nKSkge1xuICAgICAgcmVzdWx0W2tleV0gPSBnZXROZXN0ZWRQcm9wZXJ0eShkYXRhLCBwYXRoKSA/PyAnTi9BJztcbiAgICB9XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfSBjYXRjaCAoZSkge1xuICAgIHJldHVybiBkYXRhO1xuICB9XG59O1xuXG5jb25zdCBkZXRlY3RJbnB1dFR5cGUgPSAoaW5wdXQpID0+IHtcbiAgaWYgKC9eW1xcZCsgXSskLy50ZXN0KGlucHV0KSkgcmV0dXJuICdwaG9uZSc7XG4gIGlmIChpbnB1dC5pbmNsdWRlcygnQCcpKSByZXR1cm4gJ2VtYWlsJztcbiAgaWYgKC9eW0EtWl17Mn1cXGR7Mn1bQS1aXXsxLDJ9XFxkezR9JC8udGVzdChpbnB1dC50b1VwcGVyQ2FzZSgpKSkgcmV0dXJuICd2ZWhpY2xlJztcbiAgaWYgKC9eXFxkezJ9W0EtWl17NX1cXGR7NH1bQS1aXXsxfVtBLVpcXGRdezF9W1pdezF9W0EtWlxcZF17MX0kLy50ZXN0KGlucHV0LnRvVXBwZXJDYXNlKCkpKSByZXR1cm4gJ2dzdCc7XG4gIHJldHVybiAnZ2VuZXJpYyc7XG59O1xuXG4vLyAtLS0gQ09SRSBFTkdJTkUgLS0tXG5cbi8qKlxuICogU1RFUCAyICYgMzogRXhlY3V0aW9uIExvZ2ljXG4gKi9cbmFzeW5jIGZ1bmN0aW9uIGV4ZWN1dGVOb2RlKG5vZGUsIGlucHV0KSB7XG4gIC8vIFByaW9yaXR5OiBwcm92aWRlZCBrZXkgKGR5bmFtaWMgbm9kZSkgLT4gc2VjdXJlIHZlY3RvciAoc3lzdGVtIG5vZGUpXG4gIGNvbnN0IGFwaUtleSA9IG5vZGUua2V5IHx8IFNFQ1VSRV9WRUNUT1JTW25vZGUuZW52S2V5XSB8fCAnJztcbiAgY29uc3QgdXJsID0gaW5qZWN0VGVtcGxhdGUobm9kZS51cmwsIGlucHV0LCBhcGlLZXkpO1xuICBjb25zdCByYXdIZWFkZXJzID0gSlNPTi5wYXJzZShpbmplY3RUZW1wbGF0ZShub2RlLmhlYWRlcnMgfHwgJ3t9JywgaW5wdXQsIGFwaUtleSkpO1xuICBcbiAgLy8gTWltaWMgYnJvd3NlciB0byBwcmV2ZW50IGJlaW5nIGJsb2NrZWQgYnkgc29tZSBBUEkgcHJvdmlkZXJzXG4gIGNvbnN0IGhvc3QgPSBuZXcgVVJMKHVybCkuaG9zdDtcbiAgY29uc3QgaGVhZGVycyA9IHtcbiAgICAnVXNlci1BZ2VudCc6ICdNb3ppbGxhLzUuMCAoV2luZG93cyBOVCAxMC4wOyBXaW42NDsgeDY0KSBBcHBsZVdlYktpdC81MzcuMzYgKEtIVE1MLCBsaWtlIEdlY2tvKSBDaHJvbWUvMTIxLjAuMC4wIFNhZmFyaS81MzcuMzYnLFxuICAgICdBY2NlcHQnOiAnYXBwbGljYXRpb24vanNvbiwgdGV4dC9wbGFpbiwgKi8qJyxcbiAgICAnQWNjZXB0LUxhbmd1YWdlJzogJ2VuLVVTLGVuO3E9MC45JyxcbiAgICAnUmVmZXJlcic6IGBodHRwczovLyR7aG9zdH0vYCxcbiAgICAnT3JpZ2luJzogYGh0dHBzOi8vJHtob3N0fWAsXG4gICAgJ0Nvbm5lY3Rpb24nOiAna2VlcC1hbGl2ZScsXG4gICAgLi4ucmF3SGVhZGVyc1xuICB9O1xuXG4gIGNvbnN0IGJvZHkgPSBub2RlLm1ldGhvZCA9PT0gJ1BPU1QnID8gSlNPTi5wYXJzZShpbmplY3RUZW1wbGF0ZShub2RlLmJvZHlUZW1wbGF0ZSB8fCAne30nLCBpbnB1dCwgYXBpS2V5KSkgOiBudWxsO1xuXG4gIGNvbnNvbGUubG9nKGBbVkVDVE9SX1BST0JFXSBUZXN0aW5nIE5vZGU6ICR7bm9kZS5uYW1lIHx8ICdEWU5BTUlDJ30gfCBVUkw6ICR7dXJsLnNwbGl0KCc/JylbMF19Li4uYCk7XG5cbiAgdHJ5IHtcbiAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKHVybCwge1xuICAgICAgbWV0aG9kOiBub2RlLm1ldGhvZCB8fCAnR0VUJyxcbiAgICAgIGhlYWRlcnM6IGhlYWRlcnMsXG4gICAgICBib2R5OiBub2RlLm1ldGhvZCA9PT0gJ1BPU1QnID8gSlNPTi5zdHJpbmdpZnkoYm9keSkgOiBudWxsLFxuICAgICAgc2lnbmFsOiBBYm9ydFNpZ25hbC50aW1lb3V0KDE1MDAwKSAvLyBJbmNyZWFzZWQgdG8gMTVzXG4gICAgfSk7XG5cbiAgICBpZiAoIXJlc3BvbnNlLm9rKSB7XG4gICAgICBjb25zb2xlLmVycm9yKGBbVkVDVE9SX0ZBSUxdICR7bm9kZS5uYW1lfTogSFRUUCAke3Jlc3BvbnNlLnN0YXR1c31gKTtcbiAgICAgIHJldHVybiB7IHN1Y2Nlc3M6IGZhbHNlLCBlcnJvcjogYFByb3ZpZGVyIHJldHVybmVkIEhUVFAgJHtyZXNwb25zZS5zdGF0dXN9YCwgY29kZTogcmVzcG9uc2Uuc3RhdHVzIH07XG4gICAgfVxuXG4gICAgY29uc3QgZGF0YSA9IGF3YWl0IHJlc3BvbnNlLmpzb24oKTtcbiAgICByZXR1cm4geyBzdWNjZXNzOiB0cnVlLCBkYXRhIH07XG4gIH0gY2F0Y2ggKGVycikge1xuICAgIGNvbnNvbGUuZXJyb3IoYFtWRUNUT1JfQ1JJVElDQUxdICR7bm9kZS5uYW1lfTpgLCBlcnIubWVzc2FnZSk7XG4gICAgcmV0dXJuIHsgc3VjY2VzczogZmFsc2UsIGVycm9yOiBlcnIubWVzc2FnZSwgY29kZTogNTAwIH07XG4gIH1cbn1cblxuYXBwLnBvc3QoJy9hcGkvZXhlY3V0ZScsIGFzeW5jIChyZXEsIHJlcykgPT4ge1xuICBjb25zdCB7IGNvbmZpZywgaW5wdXQsIHVzZXJCYWxhbmNlID0gMTAwIH0gPSByZXEuYm9keTtcbiAgY29uc3QgYWN0aW9uTmFtZSA9IGNvbmZpZy5hY3Rpb24gfHwgY29uZmlnLm1vZGUgfHwgJ1Vua25vd24gQWN0aW9uJztcbiAgY29uc3QgYWN0aW9uQ29zdCA9IGNvbmZpZy5jb3N0IHx8IDU7XG5cbiAgLy8gU1RFUCAxOiBQUkUtRkxJR0hUIENIRUNLXG4gIC8vIENoZWNrIE5vZGUgYXZhaWxhYmlsaXR5IChMb2dpYzogaWYgd2UgaGF2ZSBhIHByaW1hcnkgY29uZmlnLCB3ZSBwcm9jZWVkKVxuICBpZiAoIWNvbmZpZy51cmwpIHtcbiAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDApLmpzb24oe1xuICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICBlcnJvcjogYFx1MjZBMFx1RkUwRiBOTyBBQ1RJVkUgVkVDVE9SIEZPVU5EIEZPUiAke2FjdGlvbk5hbWUudG9VcHBlckNhc2UoKX0uIENvbnRhY3QgeW91ciBhZG1pbmlzdHJhdG9yIHRvIGNvbm5lY3QgYW4gQVBJIG5vZGUuYFxuICAgIH0pO1xuICB9XG5cbiAgLy8gQ2hlY2sgQ3JlZGl0IEJhbGFuY2VcbiAgaWYgKHVzZXJCYWxhbmNlIDwgYWN0aW9uQ29zdCkge1xuICAgIHJldHVybiByZXMuc3RhdHVzKDQwMikuanNvbih7XG4gICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgIGVycm9yOiBgXHVEODNEXHVEQ0IzIElOU1VGRklDSUVOVCBDUkVESVRTLiBUaGlzIHF1ZXJ5IGNvc3RzICR7YWN0aW9uQ29zdH0gY3JlZGl0cy4gWW91ciBiYWxhbmNlOiAke3VzZXJCYWxhbmNlfSBjcmVkaXRzLiBUb3AgdXAgeW91ciB3YWxsZXQgdG8gY29udGludWUuYFxuICAgIH0pO1xuICB9XG5cbiAgLy8gU1RFUCAyOiBCVUlMRCBSRVFVRVNUIChBdXRvbWF0ZWQgSW5wdXQgRGV0ZWN0aW9uIGFscmVhZHkgaGFuZGxlZCBpbiBleGVjdXRlTm9kZSB0ZW1wbGF0ZXMpXG4gIC8vIGNvbmZpZy5pbnB1dFR5cGUgPSBkZXRlY3RJbnB1dFR5cGUoaW5wdXQpOyAvLyBEaWFnbm9zdGljXG5cbiAgLy8gU1RFUCAzOiBFWEVDVVRFIFBSSU1BUlkgTk9ERVxuICBsZXQgcmVzdWx0ID0gYXdhaXQgZXhlY3V0ZU5vZGUoY29uZmlnLCBpbnB1dCk7XG4gIGxldCB1c2VkTm9kZSA9ICdQUklNQVJZJztcblxuICAvLyBTVEVQIDQ6IEZBSUxPVkVSIFRPIEJBQ0tVUCBOT0RFXG4gIGlmICghcmVzdWx0LnN1Y2Nlc3MgJiYgY29uZmlnLmJhY2t1cE5vZGUpIHtcbiAgICBjb25zb2xlLmxvZyhgW0ZBSUxPVkVSXSBQcmltYXJ5IG5vZGUgZmFpbGVkIGZvciAke2FjdGlvbk5hbWV9LiBUcnlpbmcgYmFja3VwLi4uYCk7XG4gICAgcmVzdWx0ID0gYXdhaXQgZXhlY3V0ZU5vZGUoY29uZmlnLmJhY2t1cE5vZGUsIGlucHV0KTtcbiAgICB1c2VkTm9kZSA9ICdCQUNLVVAnO1xuICB9XG5cbiAgaWYgKCFyZXN1bHQuc3VjY2Vzcykge1xuICAgIGNvbnN0IGVycm9yTXNnID0gXCJcdUQ4M0RcdUREMzQgUVVFUlkgRkFJTEVEIFx1MjAxNCBBTEwgVkVDVE9SUyBPRkZMSU5FLiBObyBkYXRhIGNvdWxkIGJlIHJldHJpZXZlZCBmb3IgdGhpcyBxdWVyeS4gTm8gY3JlZGl0cyBoYXZlIGJlZW4gZGVkdWN0ZWQuIFBsZWFzZSB0cnkgYWdhaW4gc2hvcnRseS5cIjtcbiAgICByZXR1cm4gcmVzLnN0YXR1cyg1MDIpLmpzb24oe1xuICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICBlcnJvcjogZXJyb3JNc2csXG4gICAgICBpbnRlbDogeyBzdWNjZXNzOiBmYWxzZSwgbWVzc2FnZTogZXJyb3JNc2csIGNvZGU6IDUwMiB9XG4gICAgfSk7XG4gIH1cblxuICAvLyBTVEVQIDU6IFZBTElEQVRFIFRIRSBSRVNQT05TRVxuICBjb25zdCBub3JtYWxpemVkRGF0YSA9IG5vcm1hbGl6ZVJlc3BvbnNlKHJlc3VsdC5kYXRhLCBjb25maWcucmVzcG9uc2VNYXBwaW5nKTtcbiAgXG4gIC8vIENoZWNrIGlmIG1lYW5pbmdmdWwgZGF0YSBleGlzdHMgKGFsbCBmaWVsZHMgJ04vQSc/KVxuICBjb25zdCBoYXNEYXRhID0gT2JqZWN0LnZhbHVlcyhub3JtYWxpemVkRGF0YSkuc29tZSh2ID0+IHYgIT09ICdOL0EnICYmIHYgIT09IG51bGwgJiYgdiAhPT0gJycpO1xuICBpZiAoIWhhc0RhdGEpIHtcbiAgICBjb25zdCBlbXB0eU1zZyA9IFwiXHUyNkFBIE5PIERBVEEgRk9VTkQuIE5vIHJlY29yZHMgZXhpc3QgZm9yIHRoaXMgcXVlcnkgaW4gYXZhaWxhYmxlIHNvdXJjZXMuIE5vIGNyZWRpdHMgaGF2ZSBiZWVuIGRlZHVjdGVkLlwiO1xuICAgIHJldHVybiByZXMuanNvbih7XG4gICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgIGVycm9yOiBlbXB0eU1zZyxcbiAgICAgIGludGVsOiB7IHN1Y2Nlc3M6IGZhbHNlLCBtZXNzYWdlOiBlbXB0eU1zZywgY29kZTogNDA0IH1cbiAgICB9KTtcbiAgfVxuXG4gIC8vIFNURVAgNjogREVEVUNUIENSRURJVFMgKEhhbmRsZWQgYnkgcmV0dXJuaW5nIHN1Y2Nlc3MgZmxhZyB0byBmcm9udGVuZCwgb3IgbG9naWMgaGVyZSlcbiAgLy8gTE9HR0lORyAoSW1wbGljaXRseSBzdWNjZXNzIGhlcmUpXG4gIGNvbnNvbGUubG9nKGBbRVhFQ1VUSU9OXSAke2FjdGlvbk5hbWV9IHwgTm9kZTogJHt1c2VkTm9kZX0gfCBMYXRlbmN5OiAke3Jlc3VsdC5sYXRlbmN5fW1zIHwgQ3JlZGl0czogJHthY3Rpb25Db3N0fWApO1xuXG4gIC8vIFNURVAgNzogR0VORVJBVEUgT1VUUFVUIChGcm9udGVuZCBoYW5kbGVzIHRoZSBmb3JtYXR0aW5nIGJhc2VkIG9uIHRoaXMgc3VjY2VzcyByZXNwb25zZSlcbiAgcmVzLmpzb24oe1xuICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgaW50ZWw6IG5vcm1hbGl6ZWREYXRhLFxuICAgIG5vZGVVc2VkOiB1c2VkTm9kZSxcbiAgICBsYXRlbmN5OiByZXN1bHQubGF0ZW5jeSxcbiAgICBjcmVkaXRzVXNlZDogYWN0aW9uQ29zdFxuICB9KTtcbn0pO1xuXG5hcHAucG9zdCgnL2FwaS9yZWdpc3Rlci12ZWN0b3InLCBhc3luYyAocmVxLCByZXMpID0+IHtcbiAgY29uc3QgeyBrZXksIHZhbHVlIH0gPSByZXEuYm9keTtcbiAgY29uc3QgYWRtaW5LZXkgPSByZXEuaGVhZGVyc1snYXV0aG9yaXphdGlvbiddPy5zcGxpdCgnICcpWzFdO1xuXG4gIGlmIChhZG1pbktleSAhPT0gKFNFQ1VSRV9WRUNUT1JTLkFETUlOX0FQSV9LRVkgfHwgXCJBRE1JTl9ERVZfS0VZXCIpKSB7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNDAxKS5qc29uKHsgZXJyb3I6IFwiVU5BVVRIT1JJWkVEXCIgfSk7XG4gIH1cblxuICBTRUNVUkVfVkVDVE9SU1trZXldID0gdmFsdWU7XG4gIHRyeSB7XG4gICAgZnMud3JpdGVKc29uU3luYyhWRUNUT1JTX0ZJTEUsIFNFQ1VSRV9WRUNUT1JTLCB7IHNwYWNlczogMiB9KTtcbiAgfSBjYXRjaCAoZXJyKSB7XG4gICAgY29uc29sZS53YXJuKCdbVkVDVE9SXSBDb3VsZCBub3QgcGVyc2lzdCB2ZWN0b3IgdG8gZGlzayAoVmVyY2VsIHJlYWQtb25seSBGUyk6JywgZXJyLm1lc3NhZ2UpO1xuICB9XG4gIHJlcy5qc29uKHsgc3VjY2VzczogdHJ1ZSB9KTtcbn0pO1xuXG5cbi8vIEZvcndhcmRzIHJlcXVlc3RzIHRvIEFOWSBleHRlcm5hbCBBUEksIGJ5cGFzc2luZyBDT1JTLlxuLy8gRnJvbnRlbmQgc2VuZHM6IC9hcGktcHJveHk/dGFyZ2V0PWh0dHBzOi8vc29tZS1hcGkuY29tL2VuZHBvaW50P2tleT1hYmMmbnVtPTEyM1xuYXBwLmFsbCgnL2FwaS1wcm94eScsIGFzeW5jIChyZXEsIHJlcykgPT4ge1xuICBjb25zdCB0YXJnZXRVcmwgPSByZXEucXVlcnkudGFyZ2V0O1xuICBcbiAgaWYgKCF0YXJnZXRVcmwpIHtcbiAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDApLmpzb24oeyBlcnJvcjogJ01pc3NpbmcgdGFyZ2V0IFVSTCBwYXJhbWV0ZXInIH0pO1xuICB9XG5cbiAgY29uc29sZS5sb2coYFtQUk9YWSBCUklER0VdIEZvcndhcmRpbmcgdG86ICR7dGFyZ2V0VXJsfWApO1xuXG4gIHRyeSB7XG4gICAgY29uc3QgdGFyZ2V0SG9zdCA9IG5ldyBVUkwodGFyZ2V0VXJsKS5ob3N0O1xuICAgIFxuICAgIGNvbnN0IGZvcndhcmRIZWFkZXJzID0geyAuLi5yZXEuaGVhZGVycyB9O1xuICAgIGRlbGV0ZSBmb3J3YXJkSGVhZGVyc1snaG9zdCddO1xuICAgIGRlbGV0ZSBmb3J3YXJkSGVhZGVyc1snY29ubmVjdGlvbiddO1xuICAgIGRlbGV0ZSBmb3J3YXJkSGVhZGVyc1snY29udGVudC1sZW5ndGgnXTtcblxuICAgIGNvbnN0IGZldGNoT3B0aW9ucyA9IHtcbiAgICAgIG1ldGhvZDogcmVxLm1ldGhvZCB8fCAnR0VUJyxcbiAgICAgIGhlYWRlcnM6IHtcbiAgICAgICAgJ1VzZXItQWdlbnQnOiAnTW96aWxsYS81LjAgKFdpbmRvd3MgTlQgMTAuMDsgV2luNjQ7IHg2NCkgQXBwbGVXZWJLaXQvNTM3LjM2IChLSFRNTCwgbGlrZSBHZWNrbykgQ2hyb21lLzEyMS4wLjAuMCBTYWZhcmkvNTM3LjM2JyxcbiAgICAgICAgLi4uZm9yd2FyZEhlYWRlcnMsXG4gICAgICAgICdSZWZlcmVyJzogYGh0dHBzOi8vJHt0YXJnZXRIb3N0fS9gLFxuICAgICAgICAnT3JpZ2luJzogYGh0dHBzOi8vJHt0YXJnZXRIb3N0fWAsXG4gICAgICB9LFxuICAgICAgc2lnbmFsOiBBYm9ydFNpZ25hbC50aW1lb3V0KDE1MDAwKVxuICAgIH07XG5cbiAgICBpZiAoWydQT1NUJywgJ1BVVCcsICdQQVRDSCddLmluY2x1ZGVzKHJlcS5tZXRob2QpKSB7XG4gICAgICBmZXRjaE9wdGlvbnMuYm9keSA9IEpTT04uc3RyaW5naWZ5KHJlcS5ib2R5KTtcbiAgICB9XG5cbiAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKHRhcmdldFVybCwgZmV0Y2hPcHRpb25zKTtcblxuICAgIGNvbnN0IGNvbnRlbnRUeXBlID0gcmVzcG9uc2UuaGVhZGVycy5nZXQoJ2NvbnRlbnQtdHlwZScpIHx8ICcnO1xuICAgIFxuICAgIGlmIChjb250ZW50VHlwZS5pbmNsdWRlcygnYXBwbGljYXRpb24vanNvbicpKSB7XG4gICAgICBjb25zdCBkYXRhID0gYXdhaXQgcmVzcG9uc2UuanNvbigpO1xuICAgICAgcmV0dXJuIHJlcy5zdGF0dXMocmVzcG9uc2Uuc3RhdHVzKS5qc29uKGRhdGEpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCB0ZXh0ID0gYXdhaXQgcmVzcG9uc2UudGV4dCgpO1xuICAgICAgLy8gVHJ5IHRvIHBhcnNlIGFzIEpTT04gYW55d2F5XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBkYXRhID0gSlNPTi5wYXJzZSh0ZXh0KTtcbiAgICAgICAgcmV0dXJuIHJlcy5zdGF0dXMocmVzcG9uc2Uuc3RhdHVzKS5qc29uKGRhdGEpO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIHJldHVybiByZXMuc3RhdHVzKHJlc3BvbnNlLnN0YXR1cykuc2VuZCh0ZXh0KTtcbiAgICAgIH1cbiAgICB9XG4gIH0gY2F0Y2ggKGVycikge1xuICAgIGNvbnNvbGUuZXJyb3IoYFtQUk9YWSBFUlJPUl1gLCBlcnIubWVzc2FnZSk7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNTAyKS5qc29uKHsgZXJyb3I6IGBQcm94eSBicmlkZ2UgZmFpbHVyZTogJHtlcnIubWVzc2FnZX1gIH0pO1xuICB9XG59KTtcbi8vIC0tLSBTVVBBQkFTRSBBRE1JTiBDTElFTlQgKFNFUlZJQ0UgUk9MRSAtIE5FVkVSIEVYUE9TRSBUTyBGUk9OVEVORCkgLS0tXG5cbmNvbnN0IFNVUEFCQVNFX1VSTCA9IHByb2Nlc3MuZW52LlNVUEFCQVNFX1VSTDtcbmNvbnN0IFNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVkgPSBwcm9jZXNzLmVudi5TVVBBQkFTRV9TRVJWSUNFX1JPTEVfS0VZO1xuY29uc3QgU1VQQUJBU0VfQU5PTl9LRVkgPSBwcm9jZXNzLmVudi5TVVBBQkFTRV9BTk9OX0tFWTtcblxubGV0IHN1cGFiYXNlQWRtaW4gPSBudWxsO1xubGV0IHN1cGFiYXNlQW5vbiA9IG51bGw7XG5cbmlmIChTVVBBQkFTRV9VUkwgJiYgU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWSkge1xuICBzdXBhYmFzZUFkbWluID0gY3JlYXRlQ2xpZW50KFNVUEFCQVNFX1VSTCwgU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWSwge1xuICAgIGF1dGg6IHsgYXV0b1JlZnJlc2hUb2tlbjogZmFsc2UsIHBlcnNpc3RTZXNzaW9uOiBmYWxzZSB9XG4gIH0pO1xuICBjb25zb2xlLmxvZygnW1NVUEFCQVNFXSBBZG1pbiBjbGllbnQgaW5pdGlhbGl6ZWQgd2l0aCBzZXJ2aWNlIHJvbGUuJyk7XG59IGVsc2Uge1xuICBjb25zb2xlLndhcm4oJ1tTVVBBQkFTRV0gTWlzc2luZyBTVVBBQkFTRV9VUkwgb3IgU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWSBcdTIwMTQgYWRtaW4gZW5kcG9pbnRzIGRpc2FibGVkLicpO1xufVxuXG5pZiAoU1VQQUJBU0VfVVJMICYmIFNVUEFCQVNFX0FOT05fS0VZKSB7XG4gIHN1cGFiYXNlQW5vbiA9IGNyZWF0ZUNsaWVudChTVVBBQkFTRV9VUkwsIFNVUEFCQVNFX0FOT05fS0VZKTtcbn1cblxuLy8gLS0tIEFETUlOIEFVVEggTUlERExFV0FSRSAtLS1cbi8vIFZlcmlmaWVzIHRoZSBjYWxsZXIgaXMgYSB2YWxpZCBhZG1pbiBieSBjaGVja2luZyB0aGVpciBKV1QgYWdhaW5zdCB0aGUgYWRtaW5zIHRhYmxlXG5jb25zdCByZXF1aXJlQWRtaW4gPSBhc3luYyAocmVxLCByZXMsIG5leHQpID0+IHtcbiAgY29uc3QgYXV0aEhlYWRlciA9IHJlcS5oZWFkZXJzLmF1dGhvcml6YXRpb247XG4gIGlmICghYXV0aEhlYWRlciB8fCAhYXV0aEhlYWRlci5zdGFydHNXaXRoKCdCZWFyZXIgJykpIHtcbiAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDEpLmpzb24oeyBlcnJvcjogJ01pc3NpbmcgYXV0aG9yaXphdGlvbiBoZWFkZXIuJyB9KTtcbiAgfVxuXG4gIGNvbnN0IHRva2VuID0gYXV0aEhlYWRlci5zcGxpdCgnICcpWzFdO1xuXG4gIHRyeSB7XG4gICAgLy8gVmVyaWZ5IHRoZSBKV1QgYW5kIGdldCB0aGUgdXNlclxuICAgIGNvbnN0IHsgZGF0YTogeyB1c2VyIH0sIGVycm9yIH0gPSBhd2FpdCBzdXBhYmFzZUFkbWluLmF1dGguZ2V0VXNlcih0b2tlbik7XG4gICAgaWYgKGVycm9yIHx8ICF1c2VyKSB7XG4gICAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDEpLmpzb24oeyBlcnJvcjogJ0ludmFsaWQgb3IgZXhwaXJlZCB0b2tlbi4nIH0pO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGlmIHRoZSB1c2VyIGlzIGluIHRoZSBhZG1pbnMgdGFibGVcbiAgICBjb25zdCB7IGRhdGE6IGFkbWluRGF0YSwgZXJyb3I6IGFkbWluRXJyb3IgfSA9IGF3YWl0IHN1cGFiYXNlQWRtaW5cbiAgICAgIC5mcm9tKCdhZG1pbnMnKVxuICAgICAgLnNlbGVjdCgnaWQnKVxuICAgICAgLmVxKCdpZCcsIHVzZXIuaWQpXG4gICAgICAubWF5YmVTaW5nbGUoKTtcblxuICAgIGlmIChhZG1pbkVycm9yIHx8ICFhZG1pbkRhdGEpIHtcbiAgICAgIHJldHVybiByZXMuc3RhdHVzKDQwMykuanNvbih7IGVycm9yOiAnQWNjZXNzIGRlbmllZC4gQWRtaW4gcHJpdmlsZWdlcyByZXF1aXJlZC4nIH0pO1xuICAgIH1cblxuICAgIHJlcS5hZG1pblVzZXIgPSB1c2VyO1xuICAgIG5leHQoKTtcbiAgfSBjYXRjaCAoZXJyKSB7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNTAwKS5qc29uKHsgZXJyb3I6ICdBdXRoZW50aWNhdGlvbiB2ZXJpZmljYXRpb24gZmFpbGVkLicgfSk7XG4gIH1cbn07XG5cbi8vIC0tLSBTRUNVUkUgVVNFUiBDUkVBVElPTiBFTkRQT0lOVCAtLS1cbmFwcC5wb3N0KCcvYXBpL2FkbWluL2NyZWF0ZS11c2VyJywgcmVxdWlyZUFkbWluLCBhc3luYyAocmVxLCByZXMpID0+IHtcbiAgaWYgKCFzdXBhYmFzZUFkbWluKSB7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNTAzKS5qc29uKHsgZXJyb3I6ICdTdXBhYmFzZSBhZG1pbiBjbGllbnQgbm90IGNvbmZpZ3VyZWQuIENoZWNrIHNlcnZlciBlbnYgdmFycy4nIH0pO1xuICB9XG5cbiAgY29uc3QgeyBlbWFpbCwgcGFzc3dvcmQsIGZ1bGxfbmFtZSwgcGhvbmUsIHJvbGUsIGxldmVsIH0gPSByZXEuYm9keTtcblxuICAvLyBWYWxpZGF0aW9uXG4gIGlmICghZW1haWwgfHwgIXBhc3N3b3JkKSB7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNDAwKS5qc29uKHsgZXJyb3I6ICdFbWFpbCBhbmQgcGFzc3dvcmQgYXJlIHJlcXVpcmVkLicgfSk7XG4gIH1cbiAgaWYgKHBhc3N3b3JkLmxlbmd0aCA8IDYpIHtcbiAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDApLmpzb24oeyBlcnJvcjogJ1Bhc3N3b3JkIG11c3QgYmUgYXQgbGVhc3QgNiBjaGFyYWN0ZXJzLicgfSk7XG4gIH1cblxuICBjb25zdCB2YWxpZExldmVscyA9IFsxLCAyLCAzXTtcbiAgY29uc3QgdXNlckxldmVsID0gdmFsaWRMZXZlbHMuaW5jbHVkZXMoTnVtYmVyKGxldmVsKSkgPyBOdW1iZXIobGV2ZWwpIDogMTtcblxuICBsZXQgY3JlYXRlZEF1dGhVc2VyID0gbnVsbDtcblxuICB0cnkge1xuICAgIC8vIFNURVAgMTogQ3JlYXRlIHVzZXIgaW4gU3VwYWJhc2UgQXV0aCAoYnlwYXNzZXMgZW1haWwgY29uZmlybWF0aW9uKVxuICAgIGNvbnN0IHsgZGF0YTogYXV0aERhdGEsIGVycm9yOiBhdXRoRXJyb3IgfSA9IGF3YWl0IHN1cGFiYXNlQWRtaW4uYXV0aC5hZG1pbi5jcmVhdGVVc2VyKHtcbiAgICAgIGVtYWlsLFxuICAgICAgcGFzc3dvcmQsXG4gICAgICBlbWFpbF9jb25maXJtOiB0cnVlLCAvLyBBdXRvLWNvbmZpcm0gc28gYWRtaW4tY3JlYXRlZCB1c2VycyBjYW4gbG9nIGluIGltbWVkaWF0ZWx5XG4gICAgICB1c2VyX21ldGFkYXRhOiB7IGZ1bGxfbmFtZTogZnVsbF9uYW1lIHx8ICcnLCBwaG9uZTogcGhvbmUgfHwgJycgfVxuICAgIH0pO1xuXG4gICAgaWYgKGF1dGhFcnJvcikge1xuICAgICAgLy8gSGFuZGxlIGR1cGxpY2F0ZSBlbWFpbFxuICAgICAgaWYgKGF1dGhFcnJvci5tZXNzYWdlPy5pbmNsdWRlcygnYWxyZWFkeSBiZWVuIHJlZ2lzdGVyZWQnKSB8fCBhdXRoRXJyb3IubWVzc2FnZT8uaW5jbHVkZXMoJ2FscmVhZHkgZXhpc3RzJykpIHtcbiAgICAgICAgcmV0dXJuIHJlcy5zdGF0dXMoNDA5KS5qc29uKHsgZXJyb3I6IGBFbWFpbCAke2VtYWlsfSBpcyBhbHJlYWR5IHJlZ2lzdGVyZWQgaW4gdGhlIHN5c3RlbS5gIH0pO1xuICAgICAgfVxuICAgICAgdGhyb3cgYXV0aEVycm9yO1xuICAgIH1cblxuICAgIGNyZWF0ZWRBdXRoVXNlciA9IGF1dGhEYXRhLnVzZXI7XG4gICAgaWYgKCFjcmVhdGVkQXV0aFVzZXI/LmlkKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0F1dGggdXNlciBjcmVhdGVkIGJ1dCBubyBJRCByZXR1cm5lZC4nKTtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZyhgW1VTRVJfQ1JFQVRFXSBBdXRoIHVzZXIgY3JlYXRlZDogJHtjcmVhdGVkQXV0aFVzZXIuaWR9ICgke2VtYWlsfSlgKTtcblxuICAgIC8vIFNURVAgMjogSW5zZXJ0IGludG8gcHJvZmlsZXMgdGFibGVcbiAgICBjb25zdCB7IGVycm9yOiBwcm9maWxlRXJyb3IgfSA9IGF3YWl0IHN1cGFiYXNlQWRtaW4uZnJvbSgncHJvZmlsZXMnKS51cHNlcnQoe1xuICAgICAgaWQ6IGNyZWF0ZWRBdXRoVXNlci5pZCxcbiAgICAgIGZ1bGxfbmFtZTogZnVsbF9uYW1lIHx8ICcnLFxuICAgICAgZW1haWw6IGVtYWlsLFxuICAgICAgcGhvbmU6IHBob25lIHx8ICcnLFxuICAgICAgcm9sZTogKHJvbGUgfHwgJ3N0dWRlbnQnKS50b0xvd2VyQ2FzZSgpLFxuICAgICAgbGV2ZWw6IHVzZXJMZXZlbCxcbiAgICAgIHN0YXR1czogJ2FjdGl2ZScsIC8vIEFkbWluLWNyZWF0ZWQgdXNlcnMgYXJlIGFjdGl2ZSBpbW1lZGlhdGVseVxuICAgICAgY3JlZGl0czogMCxcbiAgICB9LCB7IG9uQ29uZmxpY3Q6ICdpZCcgfSk7XG5cbiAgICBpZiAocHJvZmlsZUVycm9yKSB7XG4gICAgICAvLyBST0xMQkFDSzogRGVsZXRlIHRoZSBhdXRoIHVzZXIgc2luY2UgcHJvZmlsZSBjcmVhdGlvbiBmYWlsZWRcbiAgICAgIGNvbnNvbGUuZXJyb3IoYFtVU0VSX0NSRUFURV0gUHJvZmlsZSBpbnNlcnQgZmFpbGVkLCByb2xsaW5nIGJhY2sgYXV0aCB1c2VyOiAke2NyZWF0ZWRBdXRoVXNlci5pZH1gKTtcbiAgICAgIGF3YWl0IHN1cGFiYXNlQWRtaW4uYXV0aC5hZG1pbi5kZWxldGVVc2VyKGNyZWF0ZWRBdXRoVXNlci5pZCk7XG4gICAgICB0aHJvdyBwcm9maWxlRXJyb3I7XG4gICAgfVxuXG4gICAgY29uc29sZS5sb2coYFtVU0VSX0NSRUFURV0gUHJvZmlsZSBzeW5jZWQgZm9yOiAke2VtYWlsfSB8IExldmVsOiBMJHt1c2VyTGV2ZWx9IHwgUm9sZTogJHtyb2xlIHx8ICdzdHVkZW50J31gKTtcblxuICAgIC8vIFNURVAgMzogUmV0dXJuIHN1Y2Nlc3MgKG5ldmVyIHJldHVybiBzZW5zaXRpdmUgZGF0YSlcbiAgICByZXR1cm4gcmVzLnN0YXR1cygyMDEpLmpzb24oe1xuICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgIG1lc3NhZ2U6IGBVc2VyICR7ZnVsbF9uYW1lIHx8IGVtYWlsfSBjcmVhdGVkIHN1Y2Nlc3NmdWxseS5gLFxuICAgICAgdXNlcjoge1xuICAgICAgICBpZDogY3JlYXRlZEF1dGhVc2VyLmlkLFxuICAgICAgICBlbWFpbDogZW1haWwsXG4gICAgICAgIGxldmVsOiB1c2VyTGV2ZWwsXG4gICAgICAgIHJvbGU6IChyb2xlIHx8ICdzdHVkZW50JykudG9Mb3dlckNhc2UoKSxcbiAgICAgICAgc3RhdHVzOiAnYWN0aXZlJ1xuICAgICAgfVxuICAgIH0pO1xuXG4gIH0gY2F0Y2ggKGVycikge1xuICAgIGNvbnNvbGUuZXJyb3IoJ1tVU0VSX0NSRUFURV0gRXJyb3I6JywgZXJyLm1lc3NhZ2UpO1xuXG4gICAgLy8gSWYgd2UgY3JlYXRlZCBhbiBhdXRoIHVzZXIgYnV0IHNvbWV0aGluZyBlbHNlIGZhaWxlZCwgY2xlYW4gdXBcbiAgICBpZiAoY3JlYXRlZEF1dGhVc2VyPy5pZCkge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgc3VwYWJhc2VBZG1pbi5hdXRoLmFkbWluLmRlbGV0ZVVzZXIoY3JlYXRlZEF1dGhVc2VyLmlkKTtcbiAgICAgICAgY29uc29sZS5sb2coYFtVU0VSX0NSRUFURV0gUm9sbGVkIGJhY2sgYXV0aCB1c2VyOiAke2NyZWF0ZWRBdXRoVXNlci5pZH1gKTtcbiAgICAgIH0gY2F0Y2ggKHJvbGxiYWNrRXJyKSB7XG4gICAgICAgIGNvbnNvbGUuZXJyb3IoJ1tVU0VSX0NSRUFURV0gUm9sbGJhY2sgZmFpbGVkOicsIHJvbGxiYWNrRXJyLm1lc3NhZ2UpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiByZXMuc3RhdHVzKDUwMCkuanNvbih7IGVycm9yOiBlcnIubWVzc2FnZSB8fCAnVXNlciBjcmVhdGlvbiBmYWlsZWQuJyB9KTtcbiAgfVxufSk7XG5cbmFwcC5nZXQoJy9hcGkvaGVhbHRoJywgKHJlcSwgcmVzKSA9PiB7XG4gIHJlcy5zZW5kKCdDaGl0cmFndXB0YSBCYWNrZW5kIGlzIE9ubGluZScpO1xufSk7XG5cbmV4cG9ydCBkZWZhdWx0IGFwcDtcblxuaWYgKHByb2Nlc3MuZW52Lk5PREVfRU5WICE9PSAncHJvZHVjdGlvbicgJiYgcHJvY2Vzcy5hcmd2WzFdICYmIHByb2Nlc3MuYXJndlsxXS5lbmRzV2l0aCgnaW5kZXguanMnKSkge1xuICBjb25zdCBob3N0ID0gcHJvY2Vzcy5lbnYuSE9TVCB8fCAnMC4wLjAuMCc7XG4gIGFwcC5saXN0ZW4ocG9ydCwgaG9zdCwgKCkgPT4ge1xuICAgIGNvbnNvbGUubG9nKGBCYWNrZW5kIHNlcnZlciBydW5uaW5nIGF0IGh0dHA6Ly8ke2hvc3R9OiR7cG9ydH1gKTtcbiAgfSk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQXFYLFNBQVMsb0JBQW1DO0FBQ2phLE9BQU8sV0FBVztBQUNsQixPQUFPQSxXQUFVOzs7QUNGK1csT0FBTyxhQUFhO0FBQ3BaLE9BQU8sVUFBVTtBQUVqQixPQUFPLFVBQVU7QUFDakIsT0FBTyxRQUFRO0FBQ2YsT0FBTyxZQUFZO0FBRW5CLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsb0JBQW9CO0FBUjBOLElBQU0sMkNBQTJDO0FBTXhTLE9BQU8sT0FBTyxFQUFFLE1BQU0sQ0FBQyxjQUFjLE1BQU0sRUFBRSxDQUFDO0FBSTlDLElBQU0sYUFBYSxjQUFjLHdDQUFlO0FBQ2hELElBQU1DLGFBQVksS0FBSyxRQUFRLFVBQVU7QUFFekMsSUFBTSxNQUFNLFFBQVE7QUFDcEIsSUFBTSxPQUFPO0FBR2IsSUFBTSxrQkFBa0IsUUFBUSxJQUFJLGtCQUNoQyxRQUFRLElBQUksZ0JBQWdCLE1BQU0sR0FBRyxJQUNyQyxDQUFDLHlCQUF5Qix5QkFBeUIseUJBQXlCLHVCQUF1QjtBQUV2RyxJQUFJLElBQUksS0FBSztBQUFBLEVBQ1gsUUFBUSxDQUFDLFFBQVEsYUFBYTtBQUM1QixRQUFJLENBQUMsVUFBVSxnQkFBZ0IsU0FBUyxNQUFNLEtBQUssUUFBUSxJQUFJLGFBQWEsY0FBYztBQUN4RixlQUFTLE1BQU0sSUFBSTtBQUFBLElBQ3JCLE9BQU87QUFDTCxlQUFTLElBQUksTUFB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
