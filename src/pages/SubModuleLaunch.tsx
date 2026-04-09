import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Search, ArrowLeft, Loader2 } from "lucide-react";
import { moduleEndpoints } from "@/config/api-registry";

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

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // 1. Load active nodes
      const savedNodes = localStorage.getItem(STORAGE_KEY);
      const nodes = savedNodes ? JSON.parse(savedNodes) : [];
      
      // 2. Find matching node for this module action
      // Normalize everything for comparison
      const allActionNames = Object.values(moduleEndpoints).flat();
      const resolvedAction = allActionNames.find(name => 
        name.toLowerCase().replace(/\s/g, '-').includes(moduleId?.toLowerCase() || "") ||
        moduleId?.toLowerCase().replace(/-/g, ' ').includes(name.toLowerCase())
      );

      const searchAction = String(resolvedAction ?? moduleId ?? '').replace(/-/g, ' ').toUpperCase().trim();

      const node = nodes.find((n: any) => 
        String(n.action ?? '').toUpperCase().trim() === searchAction
      );

      if (!node) {
        throw new Error(`NO ACTIVE VECTOR FOUND FOR ${searchAction}. AVAILABLE: ${nodes.map((n:any)=>n.action).join(', ')}`);
      }

      // 3. Execute via Backend Proxy
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
      const response = await fetch(`${API_BASE_URL}/api/execute`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${import.meta.env.VITE_ADMIN_API_KEY || 'ADMIN_DEV_KEY'}`
        },
        body: JSON.stringify({
          config: node,
          input: query
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(errorText);
        } catch (e) {
          errorData = { error: `HTTP ${response.status}: ${response.statusText}` };
        }
        throw new Error(errorData.error || errorData.details || "Neural Handshake Failed");
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || "Neural Handshake Failed");
      }

      setResult({
        status: "success",
        query,
        module: moduleId,
        caseId: caseId || null,
        data: data.intel || {}, // FIXED: Proxy returns normalized 'intel'
        creditsUsed: 5,
        latency: data.latency ?? null,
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
