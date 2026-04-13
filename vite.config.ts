import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

// Load env variables for the middleware
dotenv.config({ path: '.env.local' });
dotenv.config();

const supabase = createClient(
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'api-proxy-middleware',
      configureServer(server) {
        server.middlewares.use('/api-proxy', async (req, res) => {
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
                  // Remove host to avoid conflicts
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
              try {
                const body = Buffer.concat(chunks).toString();
                const { nodeId, input } = JSON.parse(body);
                
                if (!nodeId || !input) {
                  res.statusCode = 400;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Missing nodeId or input' }));
                  return;
                }

                // Fetch node details from Supabase
                const { data: node, error } = await supabase
                  .from('api_nodes')
                  .select(`
                    url, key, method, name,
                    node_type, base_url, key_param, input_param,
                    headers, body_template, auth_type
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

                  finalUrl = node.url
                    .replace('{term}', encodeURIComponent(input))
                    .replace('{{input}}', encodeURIComponent(input))
                    .replace('{input}', encodeURIComponent(input))
                    .replace('{mobile}', encodeURIComponent(input))
                    .replace('{number}', encodeURIComponent(input))
                    .replace('{query}', encodeURIComponent(input))
                    .replace('{phone}', encodeURIComponent(input));
                }

                // Headers
                let fetchHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
                if (node.auth_type === 'bearer' && node.key) {
                  fetchHeaders['Authorization'] = `Bearer ${node.key}`;
                }
                if (node.headers && typeof node.headers === 'object') {
                  fetchHeaders = { ...fetchHeaders, ...node.headers };
                }

                const fetchOptions: any = { method, headers: fetchHeaders };
                if (method === 'POST' && node.body_template) {
                  fetchOptions.body = node.body_template
                    .replace('{term}', input)
                    .replace('{input}', input)
                    .replace('{mobile}', input)
                    .replace('{query}', input);
                }

                console.log(`[LOCAL_PROXY] Handshake: ${finalUrl.split('?')[0]}`);
                
                const response = await fetch(finalUrl, fetchOptions);
                const data = await response.json();
                
                res.statusCode = response.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ data, nodeName: node.name }));
              } catch (innerErr: any) {
                res.statusCode = 500;
                res.end(JSON.stringify({ error: innerErr.message }));
              }
            });
          } catch (err: any) {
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
