import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { validateClientEnv } from "@/lib/env";

const { ok, missing } = validateClientEnv();
if (!ok && import.meta.env.PROD) {
  console.error("[SECURITY] Missing public env:", missing.join(", "));
}

createRoot(document.getElementById("root")!).render(<App />);
