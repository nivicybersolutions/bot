import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Production: no browser sourcemaps (reduces reconstructed src/ tree in DevTools) and strips console/debugger after minify.
// Note: `vite`/localhost dev intentionally keeps sources and logs for debugging; use `vite preview` after `vite build` to mirror Vercel.
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react()
  ],
  esbuild: {
    drop: mode === "production" ? ["console", "debugger"] : [],
    legalComments: "none",
  },
  build: {
    chunkSizeWarningLimit: 1000,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-router-dom')) {
              return 'router';
            }
            if (id.includes('lucide-react')) {
              return 'lucide';
            }
            if (id.includes('framer-motion')) {
              return 'framer';
            }
            if (id.includes('@supabase/supabase-js')) {
              return 'supabase';
            }
            if (id.includes('recharts')) {
              return 'charts';
            }
            if (id.includes('jspdf') || id.includes('jspdf-autotable')) {
              return 'jspdf';
            }
            if (id.includes('react') || id.includes('react-dom')) {
              return 'react-vendor';
            }
          }
        }
      }
    }
  },
  server: {
    host: "localhost",
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        secure: false,
      }
    },
    hmr: {
      overlay: false,
    },
    headers: process.env.NODE_ENV === 'production' 
      ? {
          'Content-Security-Policy': "default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.razorpay.com https://api.razorpay.com https://challenges.cloudflare.com; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://*.razorpay.com https://cdnjs.cloudflare.com https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*; font-src 'self' data: https://fonts.gstatic.com; frame-src 'self' https://docs.google.com https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com"
        }
      : {} // No CSP in development — allows Razorpay checkout iframe and all dev tools
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
