import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

// Load environment variables for the middleware
dotenv.config({ path: path.resolve(__dirname, ".env.local") });

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'api-proxy-middleware',
      configureServer(server) {
        // ─── INTELLIGENCE PROXY ───────────────────────────────────────────
        server.middlewares.use('/api-proxy', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          
          try {
            const chunks: Uint8Array[] = [];
            req.on('data', chunk => { chunks.push(chunk); });
            req.on('end', async () => {
              try {
                const body = Buffer.concat(chunks).toString();
                const { nodeUrl, input } = JSON.parse(body);
                
                if (!nodeUrl || !input) {
                  res.statusCode = 400;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Missing nodeUrl or input' }));
                  return;
                }
                
                const finalUrl = nodeUrl
                  .replace('{term}', encodeURIComponent(input))
                  .replace('{{input}}', encodeURIComponent(input))
                  .replace('{input}', encodeURIComponent(input));
                
                const response = await fetch(finalUrl);
                const data = await response.json();
                
                res.statusCode = response.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
              } catch (innerErr: any) {
                console.error("[PROXY_INNER_FAULT]", innerErr.message);
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: innerErr.message }));
              }
            });
          } catch (err: any) {
            console.error("[PROXY_FAULT]", err.message);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
          }
        });

        // ─── ADMIN API MIDDLEWARE ──────────────────────────────────────────
        server.middlewares.use('/api/admin/create-user', async (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }

          try {
            const chunks: Uint8Array[] = [];
            req.on('data', chunk => { chunks.push(chunk); });
            req.on('end', async () => {
              try {
                const body = Buffer.concat(chunks).toString();
                const { email, password, full_name, phone, role, level, department } = JSON.parse(body);

                const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
                const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

                if (!supabaseUrl || !serviceRoleKey) {
                  throw new Error("Missing Supabase configuration in .env.local");
                }

                const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

                console.log(`[LOCAL_DEBUG] Registration handshake: ${email}`);

                // 1. Create/Retrieve Auth User
                let userId;
                const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
                  email,
                  password: password || 'TempPass123!',
                  email_confirm: true,
                  user_metadata: { full_name, role }
                });

                if (authError) {
                  if (authError.message.includes('already') || authError.status === 422) {
                     // 🛡️ Super-handshake fallback: get UID even if Auth directory is unresponsive
                     const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
                       type: 'magiclink',
                       email: email
                     });
                     
                     if (linkError) {
                        console.error("[LOCAL_DEBUG] Fallback failed:", linkError.message);
                        throw authError; // throw original
                     }
                     userId = linkData.user.id;
                     console.log(`[LOCAL_DEBUG] ID Recovered via Super-Handshake: ${userId}`);
                  } else throw authError;
                } else userId = authData.user.id;

                // 2. Sync Profiles
                const initialStatus = role === 'digital_forensic' ? 'active' : 'pending';
                const { error: pError } = await supabaseAdmin.from('profiles').upsert({
                  id: userId, full_name, email, phone, role: role || 'STUDENT', level: level || 1, status: initialStatus, credits: 1000000
                }, { onConflict: 'id' });
                if (pError) console.error("[LOCAL_DEBUG] Profile Error:", pError.message);

                // 3. Sync Admins
                if (role === 'digital_forensic' || department?.startsWith('L')) {
                  const { error: aError } = await supabaseAdmin.from('admins').upsert({
                    id: userId, full_name, email, phone, department: department || 'ADMIN'
                  }, { onConflict: 'id' });
                  if (aError) console.error("[LOCAL_DEBUG] Admin Error:", aError.message);
                }

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: true, user: { id: userId, email } }));

              } catch (innerErr: any) {
                console.error("[ADMIN_API_FAULT]", innerErr.message);
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: innerErr.message }));
              }
            });
          } catch (err: any) {
            console.error("[ADMIN_API_CRITICAL]", err.message);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      }
    }
  ],
  server: {
    host: true,
    port: 8080,
    hmr: {
      overlay: false,
    },
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.supabase.co; font-src 'self' data: https://fonts.gstatic.com"
    }
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
