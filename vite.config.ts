import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'api-proxy-middleware',
      configureServer(server) {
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
