import { defineConfig, ViteDevServer } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
// @ts-ignore
import expressApp from "./server/index.js";

// https://vitejs.dev/config/
export default defineConfig(({ mode }: { mode: string }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    // Proxy is now handled dynamically by Express middleware in server/index.js
    // See the /api-proxy route there
  },

  plugins: [
    react(), 
    {
      name: 'express-plugin',
      configureServer(server: ViteDevServer) {
        server.middlewares.use(expressApp);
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
