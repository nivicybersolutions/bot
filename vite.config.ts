import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import fs from "fs";
import { google } from "googleapis";
import { Readable } from "stream";

// Load environment variables for the middleware
dotenv.config({ path: path.resolve(__dirname, ".env.local") });
dotenv.config();

// Global Supabase Admin Client for internal use
const supabase = createClient(
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

console.log(">>> [SYSTEM] INTELLIGENCE PROTOCOL V5.0 ACTIVE - PORT 5173 <<<");

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'api-proxy-middleware',
      configureServer(server) {
        const isNoData = (data: any, keywords: string[]) => {
          if (!data) return true;
          
          // CRITICAL: If the response is an error object, it's NOT "no data", it's a FAILURE.
          // We should only return true here if the API successfully executed but found no record.
          if (data?.error || data?.data?.error || data?.status === false || data?.success === false) {
             // If it has a message like "not found", then it's No Data.
             const msg = (data?.message || data?.error || "").toLowerCase();
             if (msg.includes('not found') || msg.includes('no data') || msg.includes('does not exist')) return true;
             return false; // Otherwise treat as a potential execution error
          }

          const str = JSON.stringify(data).toLowerCase();
          if (Array.isArray(data) && data.length === 0) return true;
          if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true;
          
          // Specific keywords for "not found"
          const noDataKeywords = keywords.filter(k => 
            !['error', 'failed', 'invalid', 'exception'].includes(k.toLowerCase())
          );
          
          const markers = [...noDataKeywords, 'not available', 'no information found'];
          return markers.some(k => str.includes(k.toLowerCase()));
        };

        // ─── INTELLIGENCE PROXY ───────────────────────────────────────────
        server.middlewares.use('/api-proxy', async (req: any, res: any) => {
          const url = new URL(req.url || '', `http://${req.headers.host}`);
          const targetUrl = url.searchParams.get('target');

          // 1. DIRECT TARGET MODE (Mainly for testing new nodes)
          if (targetUrl) {
            try {
              const chunks: Uint8Array[] = [];
              req.on('data', chunk => { chunks.push(chunk); });
              req.on('end', async () => {
                try {
                  const body = chunks.length > 0 ? Buffer.concat(chunks).toString() : undefined;
                  const fetchOptions: any = { 
                    method: req.method, 
                    headers: { ...req.headers } 
                  };
                  delete fetchOptions.headers.host;
                  if (body) fetchOptions.body = body;

                  const response = await fetch(targetUrl, fetchOptions);
                  const data = await response.json();
                  res.statusCode = response.status;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(data));
                } catch (err: any) {
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: err.message }));
                }
              });
              return;
            } catch (err: any) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message }));
              return;
            }
          }

          // 2. SECURE NODE_ID MODE (For production-like flow)
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Method not allowed. Use POST with nodeId.' }));
            return;
          }
          
          try {
            const chunks: Uint8Array[] = [];
            req.on('data', chunk => { chunks.push(chunk); });
            req.on('end', async () => {
              let nodeId, input, userId, caseId;
              try {
                const body = Buffer.concat(chunks).toString();
                
                try {
                   const parsed = JSON.parse(body);
                   nodeId = parsed.nodeId;
                   input = parsed.input;
                   userId = parsed.userId;
                   caseId = parsed.caseId;
                } catch (e) {
                   res.statusCode = 400;
                   res.end(JSON.stringify({ error: 'Invalid JSON body' }));
                   return;
                }
                
                if (!nodeId || !input) {
                  res.statusCode = 400;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Missing nodeId or input' }));
                  return;
                }

                // Fetch node details from Supabase using the global admin client
                const { data: node, error } = await supabase
                  .from('api_nodes')
                  .select(`
                    id, url, key, method, name, module, action,
                    node_type, base_url, key_param, input_param,
                    headers, body_template, auth_type,
                    backup_key, backup_url, backup_base_url, credit_cost, no_data_keywords
                  `)
                  .eq('id', nodeId)
                  .single();

                if (error || !node) {
                  res.statusCode = 404;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Node not found in Database' }));
                  return;
                }

                let finalUrl = '';
                const method = node.method || 'GET';

                const isKeyMode = node.node_type === 'key' || (!node.url && node.key && node.base_url);

                if (isKeyMode) {
                  const keyParam = node.key_param || 'key';
                  const inputParam = node.input_param || 'term';
                  const base = node.base_url;

                  if (!base || !node.key) {
                    res.statusCode = 400;
                    res.end(JSON.stringify({ error: 'Node configuration incomplete for Key Mode' }));
                    return;
                  }

                  const separator = base.includes('?') ? '&' : '?';
                  finalUrl = `${base}${separator}${keyParam}=${encodeURIComponent(node.key)}&${inputParam}=${encodeURIComponent(input)}`;
                } else {
                  if (!node.url) {
                    res.statusCode = 400;
                    res.end(JSON.stringify({ error: 'Node has no URL configured' }));
                    return;
                  }

                  // Robust replacement for various template styles
                  finalUrl = node.url
                    .replace(/\{\{\{input\}\}\}/g, encodeURIComponent(input))
                    .replace(/\{\{input\}\}/g, encodeURIComponent(input))
                    .replace(/\{input\}/g, encodeURIComponent(input))
                    .replace(/\{term\}/g, encodeURIComponent(input))
                    .replace(/\{mobile\}/g, encodeURIComponent(input))
                    .replace(/\{number\}/g, encodeURIComponent(input))
                    .replace(/\{query\}/g, encodeURIComponent(input))
                    .replace(/\{phone\}/g, encodeURIComponent(input));

                  // Normalize URL (fix accidental double slashes from template concatenation)
                  finalUrl = finalUrl.replace(/([^:])\/\//g, '$1/');

                  // Auto-inject key if present but not in URL template
                  const hasKeyInUrl = finalUrl.toLowerCase().includes('key=') || 
                                     finalUrl.toLowerCase().includes('api_key=') || 
                                     finalUrl.toLowerCase().includes('token=') ||
                                     finalUrl.includes('{key}');
                                     
                  if (node.key && !hasKeyInUrl) {
                    const separator = finalUrl.includes('?') ? '&' : '?';
                    finalUrl += `${separator}${node.key_param || 'key'}=${encodeURIComponent(node.key)}`;
                  }
                }

                // Headers processing
                let fetchHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
                if (node.auth_type === 'bearer' && node.key) {
                  fetchHeaders['Authorization'] = `Bearer ${node.key}`;
                }
                if (node.headers && typeof node.headers === 'object') {
                  fetchHeaders = { ...fetchHeaders, ...node.headers };
                }

                const commonHeaders = {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                  'Accept': 'application/json, text/plain, */*',
                  'Referer': process.env.DEFAULT_REFERER || 'https://osint-info.great-site.net/',
                };

                const fetchOptions: any = { 
                  method, 
                  headers: { ...commonHeaders, ...fetchHeaders } 
                };

                if (method === 'POST' && node.body_template) {
                  fetchOptions.body = node.body_template
                    .replace('{term}', input)
                    .replace('{input}', input)
                    .replace('{mobile}', input)
                    .replace('{query}', input);
                }

                console.log(`[LOCAL_PROXY] Primary Handshake: ${finalUrl.split('?')[0]}`);
                const startTime = Date.now();
                let finalData: any = null;
                let primaryFailed = false;
                let shouldChargeCredits = true;
                let latency = 0;
                const keywords = node.no_data_keywords || ['not found', 'no data', 'invalid', 'no result', '[]', '{}'];

                const primaryRes = await fetch(finalUrl, fetchOptions);
                const contentType = primaryRes.headers.get('content-type') || '';
                
                if (primaryRes.ok) {
                    const text = await primaryRes.text();
                    try {
                      finalData = JSON.parse(text);
                    } catch (initialParseErr) {
                      try {
                        // Attempt to extract JSON even if wrapped in HTML (common on free hosts)
                        // Using a balanced matching approach for nested structures
                        const startIdx = text.indexOf('{');
                        const endIdx = text.lastIndexOf('}');
                        const startArrIdx = text.indexOf('[');
                        const endArrIdx = text.lastIndexOf(']');
                        
                        let jsonCandidate = text;
                        if (startIdx !== -1 && endIdx !== -1 && (startArrIdx === -1 || startIdx < startArrIdx)) {
                          jsonCandidate = text.substring(startIdx, endIdx + 1);
                        } else if (startArrIdx !== -1 && endArrIdx !== -1) {
                          jsonCandidate = text.substring(startArrIdx, endArrIdx + 1);
                        }
                        
                        finalData = JSON.parse(jsonCandidate);
                      } catch (e) {
                        console.error("[LOCAL_PROXY] JSON Parse Error on Primary");
                        console.error("[LOCAL_PROXY] Body Preview:", text.substring(0, 300));
                        primaryFailed = true;
                      }
                    }
                  } else {
                    const errText = await primaryRes.text();
                    console.error(`[LOCAL_PROXY] Primary HTTP Error: ${primaryRes.status}`);
                    console.error("[LOCAL_PROXY] Error Body Preview:", errText.substring(0, 300));
                    primaryFailed = true;
                  }

                latency = Date.now() - startTime;

                if (primaryFailed || isNoData(finalData, keywords)) {
                  // Try backup if available
                  if (node.backup_key || node.backup_url) {
                    let backupFinalUrl = '';
                    const isBackupKeyMode = node.node_type === 'key' || (!node.backup_url && node.backup_key && node.backup_base_url);
                    if (isBackupKeyMode) {
                      const keyParam = node.key_param || 'key';
                      const inputParam = node.input_param || 'term';
                      const base = node.backup_base_url || node.base_url;
                      const separator = base.includes('?') ? '&' : '?';
                      backupFinalUrl = `${base}${separator}${keyParam}=${encodeURIComponent(node.backup_key || node.key)}&${inputParam}=${encodeURIComponent(input)}`;
                    } else {
                      backupFinalUrl = (node.backup_url || node.url)
                        .replace('{term}', encodeURIComponent(input))
                        .replace('{{input}}', encodeURIComponent(input))
                        .replace('{input}', encodeURIComponent(input))
                        .replace('{mobile}', encodeURIComponent(input))
                        .replace('{number}', encodeURIComponent(input))
                        .replace('{query}', encodeURIComponent(input))
                        .replace('{phone}', encodeURIComponent(input));
                    }

                    let backupHeaders: Record<string, string> = { 'Content-Type': 'application/json', ...commonHeaders };
                    if (node.auth_type === 'bearer' && (node.backup_key || node.key)) {
                      backupHeaders['Authorization'] = `Bearer ${node.backup_key || node.key}`;
                    }
                    if (node.headers && typeof node.headers === 'object') {
                      backupHeaders = { ...backupHeaders, ...node.headers };
                    }

                    console.log(`[LOCAL_PROXY] Backup Handshake: ${backupFinalUrl.split('?')[0]}`);
                    const backupRes = await fetch(backupFinalUrl, { method, headers: backupHeaders, body: fetchOptions.body });
                    const backupText = await backupRes.text();
                    try {
                      finalData = JSON.parse(backupText);
                    } catch (initialParseErr) {
                      try {
                        const startIdx = backupText.indexOf('{');
                        const endIdx = backupText.lastIndexOf('}');
                        const startArrIdx = backupText.indexOf('[');
                        const endArrIdx = backupText.lastIndexOf(']');
                        
                        let jsonCandidate = backupText;
                        if (startIdx !== -1 && endIdx !== -1 && (startArrIdx === -1 || startIdx < startArrIdx)) {
                          jsonCandidate = backupText.substring(startIdx, endIdx + 1);
                        } else if (startArrIdx !== -1 && endArrIdx !== -1) {
                          jsonCandidate = backupText.substring(startArrIdx, endArrIdx + 1);
                        }
                        finalData = JSON.parse(jsonCandidate);
                      } catch (e) {
                        console.warn("[LOCAL_PROXY] Backup non-JSON response treated as No Data");
                        finalData = null;
                      }
                    }
                    latency = Date.now() - startTime;

                    if (isNoData(finalData, keywords)) {
                      shouldChargeCredits = false;
                      await supabase.from('search_history').insert({
                        user_id: userId, module: node.module, action: node.action, query: input,
                        case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId, latency: latency,
                        result_summary: { preview: 'No data found (Both primary & backup)', fields: 0 }
                      });
                      res.statusCode = 200;
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify({ noData: true, message: 'No intelligence found for this target.', creditsCharged: 0 }));
                      return;
                    }
                  } else {
                    shouldChargeCredits = false;
                    await supabase.from('search_history').insert({
                      user_id: userId, module: node.module, action: node.action, query: input,
                      case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId, latency: latency,
                      result_summary: { preview: 'No data found', fields: 0 }
                    });
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ noData: true, message: 'No intelligence found for this target.', creditsCharged: 0 }));
                    return;
                  }
                }

                // If it reached here, it's not "No Data", but it might still be an API Error
                const apiError = finalData?.error || finalData?.data?.error || (finalData?.success === false ? (finalData?.message || "API Error") : null);
                if (apiError) {
                  await supabase.from('search_history').insert({
                    user_id: userId, module: node.module, action: node.action, query: input,
                    case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId, latency: latency,
                    result_summary: { preview: `API Error: ${apiError}`, fields: 0 }
                  });
                  res.statusCode = 400;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: apiError }));
                  return;
                }

                let creditWarning: string | null = null;
                if (shouldChargeCredits && userId && node.credit_cost > 0) {
                  try {
                    const { error: deductError } = await supabase.rpc('deduct_credits', { p_user_id: userId, p_amount: node.credit_cost });
                    if (deductError) throw deductError;
                  } catch (e) {
                    console.error("[LOCAL_PROXY] Credit deduction failed", e);
                    creditWarning = "Credit deduction failed. Please check balance.";
                  }
                }

                await supabase.from('search_history').insert({
                  user_id: userId, module: node.module, action: node.action, query: input,
                  case_id: caseId || null, cost: shouldChargeCredits ? (node.credit_cost || 0) : 0, status: 'success', 
                  node_id: nodeId, latency: latency,
                  result_summary: { preview: JSON.stringify(finalData).substring(0, 300), fields: Object.keys(finalData?.data?.[0] || finalData || {}).length }
                });

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ 
                  data: finalData, 
                  nodeName: node.name, 
                  creditsCharged: shouldChargeCredits ? node.credit_cost : 0,
                  warning: creditWarning
                }));
              } catch (innerErr: any) {
                console.error("[PROXY_INNER_FAULT]", innerErr.message);
                await supabase.from('search_history').insert({
                  user_id: userId || null, module: 'UNKNOWN', action: 'UNKNOWN', query: input || 'UNKNOWN',
                  case_id: caseId || null, cost: 0, status: 'failed', 
                  result_summary: { preview: `Error: ${innerErr.message}`, fields: 0 }
                });
                res.statusCode = 500;
                res.end(JSON.stringify({ error: innerErr.message }));
              }
            });
          } catch (err: any) {
            console.error("[PROXY_FAULT]", err.message);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        });







        // ─── ADMIN PROTOCOL: CREATE USER ──────────────────────────────────
        server.middlewares.use('/api/admin/create-user', async (req: any, res: any) => {
          if (req.method !== 'POST') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { email, password, full_name, phone, role, ncs_id, id_proof_url, id_proof_drive_id, level } = JSON.parse(body);
                if (!email || !password) {
                   res.statusCode = 400; res.end(JSON.stringify({ error: 'Missing email or password' })); return;
                }

                if (role === 'digital_forensic') {
                   // ─── DIRECT ACTIVATION FOR ADMINS ───
                   console.log(`[DIRECT_ACTIVATE] Identity: ${email} | Level: ${level || 3}`);
                   
                   // 1. Auth Handshake
                   const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
                      email,
                      password,
                      email_confirm: true,
                      user_metadata: { full_name, role }
                   });
                   if (authErr && !authErr.message.includes('already')) throw authErr;
                   let userId = authData?.user?.id;

                   if (!userId) {
                        // Maybe user already exists in Auth but not in Profiles/Admins
                        const { data: userData } = await supabase.auth.admin.getUserByEmail(email);
                        if (!userData?.user) throw new Error("Could not create or find Auth user.");
                        userId = userData.user.id;
                     }
                    const targetId = userId;

                   // 2. Profile Handshake
                   const { error: profErr } = await supabase.from('profiles').upsert({
                      id: targetId,
                      full_name,
                      email,
                      phone: phone || '',
                      role: role || 'digital_forensic',
                      level: level || 3,
                      status: 'active',
                      credits: 1000000,
                      ncs_id: ncs_id || null,
                      id_proof_url: id_proof_url || null,
                      id_proof_drive_id: id_proof_drive_id || null
                   }, { onConflict: 'id' });
                   if (profErr) throw profErr;

                   // 3. Authority table link
                   const { error: adminErr } = await supabase.from('admins').upsert({
                      id: targetId,
                      full_name,
                      email,
                      phone: phone || null
                   }, { onConflict: 'id' });
                   if (adminErr) throw adminErr;

                   res.statusCode = 200;
                   res.setHeader('Content-Type', 'application/json');
                   res.end(JSON.stringify({ success: true, user: { id: targetId, email } }));
                   return;
                }

                // ─── PENDING REGISTRATION FOR SUBJECTS ───
                const { data: pData, error: pError } = await supabase
                  .from('pending_registrations')
                  .insert({
                    email, 
                    password, 
                    full_name, 
                    phone,
                    role: role || 'student',
                     level: level || 1,
                     ncs_id: ncs_id || null,
                     id_proof_url: id_proof_url || null,
                     id_proof_drive_id: id_proof_drive_id || null
                  })
                  .select()
                  .single();

                if (pError) {
                   // Graceful fallback if 'level' column is missing in DB
                   if (pError.message?.includes('column "level"')) {
                      const { data: fallbackData, error: fallbackErr } = await supabase
                        .from('pending_registrations')
                        .insert({
                          email, password, full_name, phone,
                          role: role || 'student',
                           ncs_id: ncs_id || null,
                           id_proof_url: id_proof_url || null,
                           id_proof_drive_id: id_proof_drive_id || null
                        })
                        .select()
                        .single();
                      if (fallbackErr) throw fallbackErr;
                      res.statusCode = 200;
                      res.end(JSON.stringify({ success: true, user: { id: fallbackData?.id, email } }));
                      return;
                   }
                   throw pError;
                }

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: true, user: { id: pData?.id, email } }));
             } catch (err: any) {
                console.error("[CREATE_USER_FAULT]", err.message);
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        // ─── ADMIN PROTOCOL: PENDING USERS ─────────────────────────────────
        server.middlewares.use('/api/admin/pending-users', async (req: any, res: any) => {
          if (req.method !== 'GET') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          try {
            const { data, error } = await supabase
              .from('pending_registrations')
              .select('*')
              .order('created_at', { ascending: false });

            if (error) throw error;

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ data }));
          } catch (err: any) {
            console.error("[PENDING_USERS_FAULT]", err.message);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        });

        // ─── ADMIN PROTOCOL: APPROVE USER ──────────────────────────────────
        server.middlewares.use('/api/admin/approve-user', async (req: any, res: any) => {
          if (req.method !== 'POST') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { pendingId } = JSON.parse(body);
                if (!pendingId) {
                   res.statusCode = 400; res.end(JSON.stringify({ error: 'Missing pendingId' })); return;
                }

                // 1. Fetch pending
                const { data: pendingData, error: pendErr } = await supabase
                  .from('pending_registrations')
                  .select('*')
                  .eq('id', pendingId)
                  .single();

                if (pendErr || !pendingData) throw new Error('Pending identity not found.');

                // 2. Create Auth User
                const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
                  email: pendingData.email,
                  password: pendingData.password,
                  email_confirm: true,
                  user_metadata: { full_name: pendingData.full_name, role: pendingData.role }
                });

                if (authErr && !authErr.message.includes('already')) throw authErr;

                const userId = authData?.user?.id || pendingId;

                // 3. Upsert Profile
                const { error: profErr } = await supabase.from('profiles').upsert({
                  id: userId,
                  full_name: pendingData.full_name,
                  email: pendingData.email,
                  phone: pendingData.phone || '',
                  role: pendingData.role || 'student',
                  level: pendingData.level || 1, // Respect pre-selected level
                  status: 'active',
                  credits: 1000000,
                  ncs_id: pendingData.ncs_id || null,
                  id_proof_url: pendingData.id_proof_url || null,
                  id_proof_drive_id: pendingData.id_proof_drive_id || null
                }, { onConflict: 'id' });

                if (profErr) throw profErr;

                // 4. Cleanup
                await supabase.from('pending_registrations').delete().eq('id', pendingId);

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: true, userId }));
             } catch (err: any) {
                console.error("[APPROVE_USER_FAULT]", err.message);
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        // ─── ADMIN PROTOCOL: REJECT USER ───────────────────────────────────
        server.middlewares.use('/api/admin/reject-user', async (req: any, res: any) => {
          if (req.method !== 'POST') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { pendingId } = JSON.parse(body);
                if (!pendingId) {
                   res.statusCode = 400; res.end(JSON.stringify({ error: 'Missing pendingId' })); return;
                }

                const { error } = await supabase.from('pending_registrations').delete().eq('id', pendingId);
                if (error) throw error;

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: true }));
             } catch (err: any) {
                console.error("[REJECT_USER_FAULT]", err.message);
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        // ─── ADMIN PROTOCOL: LIST SUBJECTS (RLS BYPASS) ─────────────────────
        server.middlewares.use('/api/admin/list-subjects', async (req: any, res: any) => {
          if (req.method !== 'GET') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          try {
            const url = new URL(req.url, `http://${req.headers.host}`);
            const level = url.searchParams.get('level');
            
            let query = supabase.from('profiles').select('*').order('created_at', { ascending: false });
            if (level && level !== 'all') {
               query = query.eq('level', parseInt(level));
            }

            const { data, error } = await query;
            if (error) throw error;

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data || []));
          } catch (err: any) {
            console.error("[LIST_SUBJECTS_FAULT]", err.message);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        });

        // ─── ADMIN PROTOCOL: LIST ADMINS (SYSTEM NODES) ─────────────────────
        server.middlewares.use('/api/admin/list-admins', async (req: any, res: any) => {
          if (req.method !== 'GET') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          try {
            const { data, error } = await supabase.from('admins').select('*').order('created_at', { ascending: false });
            if (error) throw error;

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data || []));
          } catch (err: any) {
            console.error("[LIST_ADMINS_FAULT]", err.message);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        });

        // ─── ADMIN PROTOCOL: UPLOAD VERIFICATION (GOOGLE DRIVE) ──────
        server.middlewares.use('/api/admin/upload-verification', async (req: any, res: any) => {
          if (req.method !== 'POST') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          let body = '';
          req.on('data', (chunk: any) => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { file, fileName, email, docType } = JSON.parse(body);
                if (!file || !email) {
                   res.statusCode = 400; res.end(JSON.stringify({ error: 'Missing file or email' })); return;
                }

                // 1. Setup Google Auth (OAuth2 Priority, Service Account Fallback)
                let auth;
                const clientId = process.env.GOOGLE_CLIENT_ID;
                const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
                const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

                if (clientId && clientSecret && refreshToken) {
                   console.log("[DRIVE_AUTH] Initializing OAuth 2.0 (User Quota Mode)");
                   const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
                   oauth2Client.setCredentials({ refresh_token: refreshToken });
                   auth = oauth2Client;
                } else {
                   console.log("[DRIVE_AUTH] Initializing Service Account (Workspace Mode)");
                   let creds = null;
                   const credPath = path.resolve(process.cwd(), 'google-credentials.json');
                   if (fs.existsSync(credPath)) {
                      creds = JSON.parse(fs.readFileSync(credPath, 'utf8'));
                   } else if (process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
                      try {
                        const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY.trim().replace(/^['"]|['"]$/g, '');
                        creds = JSON.parse(raw);
                      } catch (e) {
                        creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
                      }
                   }

                   if (!creds || !creds.client_email || !creds.private_key) {
                      throw new Error("CRITICAL DRIVE AUTH FAULT: Credentials incomplete. Please set GOOGLE_REFRESH_TOKEN for personal accounts.");
                   }

                   auth = new google.auth.JWT({
                      email: creds.client_email,
                      key: creds.private_key.replace(/\\n/g, '\n'),
                      scopes: ['https://www.googleapis.com/auth/drive.file']
                   });
                   await auth.authorize();
                }
                const drive = google.drive({ version: 'v3', auth });

                // 2. Decode base64 file
                const base64Data = file.split(';base64,').pop();
                const buffer = Buffer.from(base64Data, 'base64');
                const bufferStream = new Readable();
                bufferStream.push(buffer);
                bufferStream.push(null);

                // 3. Build filename & upload
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                const username = email.split('@')[0];
                const driveFileName = `${username}-${docType || 'ID'}-${timestamp}`;

                const driveRes = await drive.files.create({
                  requestBody: {
                    name: driveFileName,
                    parents: [process.env.GOOGLE_DRIVE_FOLDER_ID || ''],
                  },
                  media: {
                    mimeType: 'application/octet-stream',
                    body: bufferStream,
                  },
                  fields: 'id, webViewLink',
                  supportsAllDrives: true,
                });

                const fileId = driveRes.data.id;
                const webViewLink = driveRes.data.webViewLink;

                // 4. Set permissions
                await drive.permissions.create({
                  fileId: fileId || '',
                  requestBody: { role: 'reader', type: 'anyone' },
                  supportsAllDrives: true,
                });

                // 5. Update pending_registrations
                const { error: dbError } = await supabase
                  .from('pending_registrations')
                  .update({ 
                    id_proof_url: webViewLink,
                    id_proof_drive_id: fileId 
                  })
                  .eq('email', email);

                if (dbError) console.warn("[DB_WARN] Could not update pending_registrations:", dbError.message);

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: true, fileId, link: webViewLink }));
             } catch (err: any) {
                console.error("[UPLOAD_FAULT]", err.message);
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        // ─── ADMIN PROTOCOL: SYSTEM AUDIT LOGS ─────────────────────────────
        server.middlewares.use('/api/admin/system-logs', async (req: any, res: any) => {
          if (req.method !== 'GET') {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }

          try {
            const { data: logs, error: logsError } = await supabase
              .from('search_history')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(50);
              
            if (logsError) throw logsError;

            // Extract unique user_ids
            const userIds = [...new Set(logs.map((l: any) => l.user_id).filter(Boolean))];
            
            // Fetch associated profiles
            let profilesDict: Record<string, any> = {};
            if (userIds.length > 0) {
              const { data: profiles, error: pError } = await supabase
                .from('profiles')
                .select('id, full_name, role')
                .in('id', userIds);
                
              if (!pError && profiles) {
                profiles.forEach((p: any) => { 
                  profilesDict[p.id] = { full_name: p.full_name, role: p.role }; 
                });
              }
            }

            // Stitch profiles into log objects
            const data = logs.map((log: any) => ({
              ...log,
              profiles: log.user_id && profilesDict[log.user_id] ? profilesDict[log.user_id] : null
            }));
            
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ data }));
          } catch (err: any) {
             console.error("[ADMIN_LOG_FAULT]", err.message);
             res.statusCode = 500;
             res.end(JSON.stringify({ error: err.message }));
          }
        });
        
        // ─── AUTH PROTOCOL: PRE-LOGIN HARDWARE CHECK ──────────────────────
        server.middlewares.use('/api/auth/pre-login-check', async (req: any, res: any) => {
          if (req.method !== 'POST') { res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return; }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
            try {
              const { email, deviceId } = JSON.parse(body);
              const supabaseAdmin = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
              
              // 1. Check if they are a Master Admin (Table: admins)
              // If columns are missing (e.g. email), this catch block will handle it
              const { data: adminRecord, error: adminErr } = await supabaseAdmin.from('admins').select('id').eq('email', email).maybeSingle();
              
              if (adminRecord) {
                 res.statusCode = 200;
                 res.end(JSON.stringify({ success: true, message: 'Admin Handshake Authorized' }));
                 return;
              }

              // 2. Check generic profiles (Table: profiles)
              const { data: profile, error: pError } = await supabaseAdmin.from('profiles').select('id, status').eq('email', email).maybeSingle();
              
              if (pError) throw new Error(`PROTOCOL_FAULT: ${pError.message}`);
              if (!profile) throw new Error("IDENT_NOT_FOUND");
              if (profile.status === 'blocked') throw new Error("IDENTITY_SUSPENDED");

              // 3. Hardware Fingerprint Validation
              const { data: deviceRecord } = await supabaseAdmin.from('devices').select('*').eq('user_id', profile.id).maybeSingle();
              
              if (!deviceRecord) {
                 // First-time binding
                 await supabaseAdmin.from('devices').insert({
                    user_id: profile.id,
                    mac_address: deviceId,
                    device_name: 'Primary Node',
                    status: 'active'
                 });
                 res.statusCode = 200;
                 res.end(JSON.stringify({ success: true, message: 'Hardware Verified (New Node Bound)' }));
              } else if (deviceRecord.status === 'blocked') {
                 throw new Error("HARDWARE_BLOCKED");
              } else if (deviceRecord.mac_address !== deviceId) {
                 throw new Error("NODE_MISMATCH");
              } else {
                 res.statusCode = 200;
                 res.end(JSON.stringify({ success: true, message: 'Hardware Verified' }));
              }
            } catch (err: any) {
              console.error('[AUTH CHECK] Failure:', err.message);
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err.message }));
            }
          });
        });

        // ─── AUTH PROTOCOL: OTP DISPATCH (ADMIN POWER BYPASS) ──────────────
        server.middlewares.use('/api/auth/otp/send', async (req: any, res: any) => {
          if (req.method !== 'POST') { res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return; }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { email } = JSON.parse(body);
                // Initialize dedicated Admin client with Service Role Key
                const supabaseAdmin = createClient(
                  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '', 
                  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
                );
                
                const { error } = await supabaseAdmin.auth.signInWithOtp({ 
                   email,
                   options: { 
                      shouldCreateUser: false,
                      data: {} 
                   }
                });
                if (error) throw error;
                res.statusCode = 200;
                res.end(JSON.stringify({ success: true }));
             } catch (err: any) {
                console.error("[PROXY_OTP_POWER_FAULT]", err.message);
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        // ─── ADMIN PROTOCOL: SYSTEM REPORTS STATS ──────────────────────────
        server.middlewares.use('/api/admin/reports-stats', async (req: any, res: any) => {
          if (req.method !== 'GET') {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }

          try {
            // 1. Fetch search history for the last 24h (or all for now if data is sparse)
            const { data: history, error: hError } = await supabase
              .from('search_history')
              .select('*')
              .order('created_at', { ascending: true });

            if (hError) throw hError;

            // 2. Fetch all nodes to count active ones
            const { data: nodes, error: nError } = await supabase
              .from('api_nodes')
              .select('id');
            
            if (nError) throw nError;

            const totalQueries = history.length;
            const creditsUsed = history.reduce((acc, h) => acc + (h.cost || 0), 0);
            const securityFlags = history.filter(h => h.status === 'failed').length;
            const activeNodes = nodes.length;

            // Group by hour for charts
            const hours: Record<string, { active: number, error: number, latencySum: number, count: number }> = {};
            const modules: Record<string, number> = {};
            const roles: Record<string, number> = { 'Subject': 0, 'Officer': 0, 'Forensic': 0 };

            // In real app, we would fetch roles from profiles, but let's simulate role-based aggregation
            // Since we already did stitching in audit logs, we can do it here or just mock roles for now.
            
            // To be accurate, let's fetch profiles for the history
            const userIds = [...new Set(history.map(h => h.user_id).filter(Boolean))];
            let roleMap: Record<string, string> = {};
            if (userIds.length > 0) {
              const { data: profiles } = await supabase
                .from('profiles')
                .select('id, role')
                .in('id', userIds);
              if (profiles) {
                profiles.forEach(p => { roleMap[p.id] = p.role; });
              }
            }

            history.forEach(h => {
              const date = new Date(h.created_at);
              const hour = `${date.getHours().toString().padStart(2, '0')}:00`;
              
              if (!hours[hour]) hours[hour] = { active: 0, error: 0, latencySum: 0, count: 0 };
              if (h.status === 'success') hours[hour].active += 1;
              else hours[hour].error += 1;
              
              if (h.latency) {
                hours[hour].latencySum += h.latency;
                hours[hour].count += 1;
              }

              if (h.module) {
                modules[h.module] = (modules[h.module] || 0) + (h.cost || 0);
              }

              const role = roleMap[h.user_id] || 'Subject';
              if (role.toLowerCase().includes('forensic')) roles['Forensic'] += 1;
              else if (role.toLowerCase().includes('admin')) roles['Officer'] += 1;
              else roles['Subject'] += 1;
            });

            const queryData = Object.keys(hours).map(h => ({
              time: h,
              active: hours[h].active,
              error: hours[h].error
            })).slice(-7);

            const latencyData = Object.keys(hours).map(h => ({
              time: h,
              ms: hours[h].count > 0 ? Math.round(hours[h].latencySum / hours[h].count) : 0
            })).slice(-7);

            const allocationData = Object.keys(modules).map((m, i) => ({
              module: m,
              credits: modules[m],
              color: i % 2 === 0 ? '#B0E4CC' : '#6c63ff'
            }));

            const relData = [
              { subject: 'Uptime', value: totalQueries > 0 ? Math.round((totalQueries - securityFlags) / totalQueries * 100) : 100, color: '#B0E4CC' },
              { subject: 'Accuracy', value: 92, color: '#6c63ff' }, // Placeholder for now
              { subject: 'Speed', value: 85, color: '#B0E4CC' }, // Placeholder for now
              { subject: 'Security', value: 99, color: '#6c63ff' },
              { subject: 'Stability', value: 90, color: '#B0E4CC' },
            ];

            const agentData = [
              { name: 'Subject', value: roles['Subject'], color: '#ffffff30' },
              { name: 'Officer', value: roles['Officer'], color: '#B0E4CC' },
              { name: 'Forensic', value: roles['Forensic'], color: '#6c63ff' },
            ];

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
              summary: { totalQueries, activeNodes, securityFlags, creditsUsed },
              queryData,
              latencyData,
              allocationData,
              reliabilityData: relData,
              agentData
            }));
          } catch (err: any) {
             console.error("[REPORTS_STATS_FAULT]", err.message);
             res.statusCode = 500;
             res.end(JSON.stringify({ error: err.message }));
          }
        });

        // ─── ADMIN PROTOCOL: UNBINDING REQUESTS ────────────────────────────
        server.middlewares.use('/api/admin/unbinding/request', async (req: any, res: any) => {
          if (req.method !== 'POST') {
             res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { email } = JSON.parse(body);
                // 1. Get user id
                const { data: profile } = await supabase.from('profiles').select('id').eq('email', email).single();
                if (!profile) throw new Error("IDENT_NOT_FOUND");

                // 2. Create request
                const { error } = await supabase.from('unbinding_requests').insert({
                   user_id: profile.id,
                   status: 'pending'
                });
                if (error) throw error;

                res.statusCode = 200;
                res.end(JSON.stringify({ success: true }));
             } catch (err: any) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        server.middlewares.use('/api/admin/unbinding/approved', async (req: any, res: any) => {
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { requestId, userId } = JSON.parse(body);
                // 1. Update profile (clear hardware_uid)
                const { error: pError } = await supabase.from('profiles').update({ hardware_uid: null }).eq('id', userId);
                if (pError) throw pError;

                // 2. Update request
                const { error: rError } = await supabase.from('unbinding_requests').update({ 
                   status: 'approved',
                   resolved_at: new Date().toISOString()
                }).eq('id', requestId);
                if (rError) throw rError;

                res.statusCode = 200;
                res.end(JSON.stringify({ success: true }));
             } catch (err: any) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        server.middlewares.use('/api/admin/unbinding/rejected', async (req: any, res: any) => {
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
             try {
                const { requestId } = JSON.parse(body);
                const { error } = await supabase.from('unbinding_requests').update({ 
                   status: 'rejected',
                   resolved_at: new Date().toISOString()
                }).eq('id', requestId);
                if (error) throw error;
                res.statusCode = 200;
                res.end(JSON.stringify({ success: true }));
             } catch (err: any) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: err.message }));
             }
          });
        });

        // ─── ADMIN PROTOCOL: DELETE USER ──────────────────────────────
        server.middlewares.use('/api/admin/delete-user', async (req: any, res: any) => {
          if (req.method !== 'POST') {
            res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return;
          }
          let body = '';
          req.on('data', chunk => body += chunk.toString());
          req.on('end', async () => {
            try {
              const { userId } = JSON.parse(body);
              const supabaseAdmin = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
              
              // 0. Clean up dependencies first (handle FK constraints)
              const potentialTables = [
                { name: 'search_history', col: 'user_id' },
                { name: 'devices', col: 'user_id' },
                { name: 'mac_bindings', col: 'user_id' },
                { name: 'audit_logs', col: 'user_id' },
                { name: 'search_logs', col: 'user_id' },
                { name: 'admin_notifications', col: 'user_id' },
                { name: 'admins', col: 'id' }
              ];
              
              for (const table of potentialTables) {
                try {
                  await supabaseAdmin.from(table.name).delete().eq(table.col, userId);
                } catch (e) {
                  console.warn(`[PURGE_CLEANUP] Skip ${table.name}:`, e);
                }
              }
              
              // 1. Delete from profiles
              const { error: profErr } = await supabaseAdmin.from('profiles').delete().eq('id', userId);
              if (profErr) throw profErr;

              // 2. Delete from Supabase Auth
              const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
              if (authErr && !authErr.message.includes('found')) throw authErr;

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: true }));
            } catch (err: any) {
              console.error("[DELETE_USER_FAULT]", err);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message || 'Database Fault', details: err }));
            }
          });

          // ─── RAZORPAY INTEGRATION ──────────────────────────────────────────
          server.middlewares.use('/api/payments/create-order', async (req: any, res: any) => {
            if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
            
            try {
              const chunks: Uint8Array[] = [];
              req.on('data', chunk => { chunks.push(chunk); });
              req.on('end', async () => {
                try {
                  const { amount, currency = 'INR', receipt } = JSON.parse(Buffer.concat(chunks).toString());
                  
                  // Initialize Razorpay locally
                  const Razorpay = (await import('razorpay')).default;
                  const instance = new Razorpay({
                    key_id: process.env.RAZORPAY_KEY_ID || '',
                    key_secret: process.env.RAZORPAY_KEY_SECRET || '',
                  });

                  const order = await instance.orders.create({
                    amount: Math.round(amount * 100),
                    currency,
                    receipt: receipt || `rcpt_${Date.now()}`
                  });

                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(order));
                } catch (e: any) {
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: e.message }));
                }
              });
            } catch (err: any) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message }));
            }
          });

          server.middlewares.use('/api/payments/verify-payment', async (req: any, res: any) => {
            if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
            
            try {
              const chunks: Uint8Array[] = [];
              req.on('data', chunk => { chunks.push(chunk); });
              req.on('end', async () => {
                try {
                  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, userId, plan } = JSON.parse(Buffer.concat(chunks).toString());
                  
                  const crypto = await import('crypto');
                  const secret = process.env.RAZORPAY_KEY_SECRET || '';
                  const generated_signature = crypto
                    .createHmac('sha256', secret)
                    .update(razorpay_order_id + '|' + razorpay_payment_id)
                    .digest('hex');

                  if (generated_signature !== razorpay_signature) {
                    res.statusCode = 400;
                    res.end(JSON.stringify({ error: 'Invalid signature' }));
                    return;
                  }

                  // Add credits via RPC
                  if (plan.credits) {
                    await supabase.rpc('add_credits', { p_user_id: userId, p_amount: plan.credits });
                  } else if (plan.monthlyCredits) {
                    await supabase.rpc('activate_subscription', { p_user_id: userId, p_level: plan.level, p_bonus_credits: plan.monthlyCredits });
                  }

                  // Log payment
                  await supabase.from('payments').insert({
                    user_id: userId,
                    amount: plan.price,
                    credits_added: plan.credits || plan.monthlyCredits,
                    plan_name: plan.tag || plan.label,
                    status: 'completed',
                    razorpay_payment_id,
                    razorpay_order_id
                  });

                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ success: true }));
                } catch (e: any) {
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: e.message }));
                }
              });
            } catch (err: any) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message }));
            }
          });
        });
      }
    }
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom', 'framer-motion'],
          lucide: ['lucide-react'],
          supabase: ['@supabase/supabase-js'],
          charts: ['recharts'],
          google: ['googleapis']
        }
      }
    }
  },
  server: {
    host: true,
    port: 5173,
    hmr: {
      overlay: false,
    },
    headers: {
      'Content-Security-Policy': process.env.NODE_ENV === 'production' 
        ? "default-src 'self'; connect-src 'self' https://* wss://*; script-src 'self' 'unsafe-inline' https://*; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*; font-src 'self' data: https://fonts.gstatic.com; frame-src 'self' https://docs.google.com"
        : "default-src 'self'; connect-src 'self' https://* wss://* http://* ws://*; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://* https://placehold.co https://images.unsplash.com; font-src 'self' data: https://fonts.gstatic.com; frame-src 'self' https://docs.google.com"
    }
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
