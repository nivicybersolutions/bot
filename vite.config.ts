import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }: { mode: string }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    }
  },

  plugins: [
    react(),
    {
      name: 'intelligent-proxy',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url && req.url.startsWith('/api-proxy')) {
            try {
              const url = new URL(req.url, `http://${req.headers.host}`);
              const target = url.searchParams.get('target');
              
              if (!target) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Missing target' }));
                return;
              }

              console.log(`[Neural Bridge] Local Proxy Handshake: ${target.split('?')[0]}`);

              const response = await fetch(target, {
                method: req.method,
                headers: {
                  'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0',
                  'Accept': 'application/json',
                }
              });

              const data = await response.text();
              res.setHeader('Content-Type', 'application/json');
              res.statusCode = response.status;
              res.end(data);
              return;
            } catch (err: any) {
              console.error("[Proxy Error]", err.message);
              res.statusCode = 502;
              res.end(JSON.stringify({ error: err.message }));
              return;
            }
          }
          next();
        });
      }
    }
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));
