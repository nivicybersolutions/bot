import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Search, ArrowLeft, Loader2 } from "lucide-react";
import { moduleEndpoints } from "@/config/api-registry";
import { toast } from "sonner";

const SubModuleLaunch = () => {
  const { category, moduleId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const level = profile?.level ?? 1;
  const [query, setQuery] = useState("");
  const [caseId, setCaseId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const STORAGE_KEY = "cyberchitragupta_api_nodes";

  const resolveTemplate = (template: string, val: string) => {
    return template
      .replace(/{term}/g, encodeURIComponent(val))
      .replace(/{{term}}/g, encodeURIComponent(val))
      .replace(/{{input}}/g, encodeURIComponent(val));
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const savedNodes = localStorage.getItem(STORAGE_KEY);
      const nodes = savedNodes ? JSON.parse(savedNodes) : [];
      
      const allActionNames = Object.values(moduleEndpoints).flat();
      const resolvedAction = allActionNames.find(name => 
        name.toLowerCase().replace(/\s/g, '-').includes(moduleId?.toLowerCase() || "") ||
        moduleId?.toLowerCase().replace(/-/g, ' ').includes(name.toLowerCase())
      );

      const searchAction = String(resolvedAction ?? moduleId ?? '').replace(/-/g, ' ').toUpperCase().trim();
      const node = nodes.find((n: any) => 
        String(n.action ?? '').toUpperCase().trim() === searchAction
      );

      let executionData;
      let finalUrl = "";
      let method = "GET";
      let headers: Record<string, string> = { "Content-Type": "application/json" };
      let body: any = null;

      // 1. Resolve Configuration (Node or System Default)
      if (node) {
        finalUrl = node.url || "";
        method = node.method || "GET";
        try {
          headers = { ...headers, ...JSON.parse(node.headers || "{}") };
        } catch (e) { console.error("Header Parse Error", e); }
        if (node.bodyTemplate) body = node.bodyTemplate;
      } else {
        // Hardcoded Fallback for Phone Intelligence (System Core)
        finalUrl = "https://www.zephrexdigital.site/api?key=ZEPH-OT3C5&type=PHONE&term={term}";
        method = "GET";
      }

      // 2. Apply Dynamic Placeholders
      finalUrl = resolveTemplate(finalUrl, query);
      if (body) body = resolveTemplate(body, query);
      Object.keys(headers).forEach(k => {
        headers[k] = resolveTemplate(headers[k], query);
      });

      // 3. Routing via Stealth Proxy (Bypass CORS)
      // Convert external URL to local proxy path
      const proxyPath = finalUrl.replace(/^https?:\/\/[^\/]+/, "/api-proxy");

      const response = await fetch(proxyPath, {
        method,
        headers,
        body: method !== "GET" ? body : undefined
      });

      if (!response.ok) {
        throw new Error(`Neural Bridge Failure: ${response.statusText}`);
      }

      const rawData = await response.json();
      
      // 4. Smart Unwrapping (Find the meat of the response)
      // Looking for Name, ID, or the data container
      const meat = rawData.data || rawData.intel || rawData.result || rawData.results || rawData;
      
      executionData = typeof meat === 'object' ? meat : { response: meat };

      toast.success("Intelligence Retreived via Proxy Bridge");

      setResult({
        status: "success",
        query,
        module: moduleId,
        caseId: caseId || null,
        data: executionData,
        creditsUsed: 5,
        latency: null,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 w-full">
      <div className="max-w-2xl bg-black/20 rounded-2xl p-6 backdrop-blur-sm border border-white/5">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <h2 className="text-xl font-bold text-foreground capitalize mb-6">{moduleId?.replace(/-/g, ' ')} Search</h2>

        {!result ? (
          <div className="bg-card/50 rounded-xl p-6 border border-white/5">
            <form onSubmit={handleLaunch} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">Query Input</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Enter phone number, email, ID..." className="w-full bg-secondary/50 rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-white/5 focus:border-primary/50" required />
                </div>
              </div>

              {level >= 2 && (
                <div>
                  <label className="text-xs font-medium text-foreground mb-1 block">Case ID <span className="text-muted-foreground">(optional)</span></label>
                  <input value={caseId} onChange={(e) => setCaseId(e.target.value)} placeholder="CASE-2025-001" className="w-full bg-secondary/50 rounded-lg px-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-white/5 focus:border-primary/50" />
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                  <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">{error}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <span className="text-[10px] text-muted-foreground">Cost: <span className="text-primary font-medium">5 credits</span></span>
                <button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-2 rounded-lg font-semibold text-xs transition-colors disabled:opacity-50 flex items-center gap-2">
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {loading ? "ESTABLISHING HANDSHAKE..." : "Launch Query"}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-card/50 rounded-xl p-6 border border-white/5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-foreground">Results</h3>
                <div className="flex items-center gap-2">
                   <span className="text-[10px] text-primary font-bold">{result.latency ? `${result.latency}ms` : 'N/A'}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 border border-green-500/20">Active Hit</span>
                  <span className="text-[10px] text-muted-foreground">{result.creditsUsed} credits used</span>
                </div>
              </div>
              <div className="space-y-2">
                {Object.entries(result.data).map(([key, value]) => (
                  <div key={key} className="flex items-start gap-4 py-2.5 border-b border-white/5 last:border-0">
                    <span className="text-[11px] text-muted-foreground w-24 flex-shrink-0 font-medium tracking-wide capitalize">{key.replace(/([A-Z])/g, " $1")}</span>
                    <span className="text-xs text-foreground font-mono bg-black/20 px-2 py-1 rounded inline-block">
                      {typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {level >= 2 && (
              <div className="flex gap-2">
                <button className="flex-1 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 text-xs font-semibold text-foreground transition-colors">Download PDF</button>
                <button className="flex-1 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 text-xs font-semibold text-foreground transition-colors">Export CSV</button>
              </div>
            )}
            <button onClick={() => setResult(null)} className="w-full text-xs font-semibold text-muted-foreground hover:text-foreground py-2 mt-2 transition-colors">← Start New Search</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SubModuleLaunch;
