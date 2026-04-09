import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { 
  Search, ArrowLeft, Loader2, ShieldCheck, Zap,
  Globe, Database, Cpu, ShieldAlert
} from "lucide-react";
import { moduleEndpoints, moduleCosts, initialApis } from "@/config/api-registry";
import { toast } from "sonner";

const SubModuleLaunch = () => {
  const { category, moduleId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const userBalance = profile?.credits ?? 100;
  
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [errorDisplay, setErrorDisplay] = useState<{title: string, msg: string, code?: number} | null>(null);

  const resolvedAction = useMemo(() => {
    const allActionNames = Object.values(moduleEndpoints).flat();
    return allActionNames.find(name => 
      name.toLowerCase().replace(/\s/g, '-').includes(moduleId?.toLowerCase() || "") ||
      moduleId?.toLowerCase().replace(/-/g, ' ').includes(name.toLowerCase())
    ) || moduleId || 'Unknown Action';
  }, [moduleId]);

  const actionCost = moduleCosts[resolvedAction] || 5;

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorDisplay(null);
    setResult(null);

    if (userBalance < actionCost) {
      setErrorDisplay({ title: "💳 INSUFFICIENT CREDITS", msg: `This query costs ${actionCost} credits. Please top up.` });
      setLoading(false);
      return;
    }

    try {
      const STORAGE_KEY = "cyberchitragupta_api_nodes";
      const savedNodes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const searchAction = String(resolvedAction).toUpperCase().trim();
      const dynamicNode = savedNodes.find((n: any) => 
        String(n.action || n.mode || '').toUpperCase().trim() === searchAction
      );

      const primaryNode = dynamicNode || initialApis.find(a => 
        (a.mode === resolvedAction || a.name === resolvedAction) && a.status === 'active'
      );
      
      const response = await fetch('/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: primaryNode || { mode: resolvedAction, cost: actionCost },
          input: query,
          userBalance
        })
      });

      const data = await response.json();
      
      // UNIVERSAL API RESPONSE ENGINE — STEP 1 & 2: PARSE & VALIDATE
      const raw = data.intel || (data.error ? { success: false, message: data.error, code: response.status } : null);
      
      if (!raw || (typeof raw === 'object' && Object.keys(raw).length === 0)) {
        throw { type: 'EMPTY', code: 204 };
      }

      // STEP 2: SUCCESS / FAILURE CHECK
      let isSuccess = false;
      const successKeys = [raw.status, raw.success, raw.code, raw.found];
      if (successKeys.some(v => v === true || v === "success" || v === "ok" || v === 200 || v === 201 || v === 1)) {
        isSuccess = true;
      }
      
      // Secondary success detection if no status keys found
      if (!isSuccess && (raw.data || raw.result || raw.results || raw.records || raw.response)) {
        const zone = raw.data || raw.result || raw.results || raw.records || raw.response;
        if (Array.isArray(zone) ? zone.length > 0 : (zone && typeof zone === 'object' && Object.keys(zone).length > 0)) {
           isSuccess = true;
        }
      }

      // Failure Detection
      const failMsg = String(raw.message || raw.msg || raw.error || "Neural Bridge Failure");
      if (!isSuccess || raw.success === false || raw.status === false || [400, 401, 403, 404, 429, 500].includes(raw.code)) {
        if (raw.code === 401) throw { type: 'AUTH', code: 401, message: failMsg };
        if (raw.code === 429) throw { type: 'RATE', code: 429, message: failMsg };
        if (raw.code === 404 || failMsg.toLowerCase().includes("not found") || failMsg.toLowerCase().includes("no record")) throw { type: 'NOT_FOUND', code: 404, message: failMsg };
        if (raw.code === 400 || failMsg.toLowerCase().includes("invalid")) throw { type: 'INVALID', code: 400, message: failMsg };
        if (raw.code >= 500) throw { type: 'SERVER', code: 500, message: failMsg };
        throw { type: 'SERVER', code: raw.code || 500, message: failMsg };
      }

      // STEP 3: EXTRACT EVERY FIELD (Deep Unwrapper + Flattener)
      let dataZone = raw;
      if (raw.intel) dataZone = Array.isArray(raw.intel) ? raw.intel[0] : raw.intel;
      else if (raw.data) dataZone = Array.isArray(raw.data) ? raw.data[0] : raw.data;
      else if (raw.result) dataZone = raw.result;
      else if (raw.results) dataZone = Array.isArray(raw.results) ? raw.results[0] : raw.results;
      else if (raw.records) dataZone = Array.isArray(raw.records) ? raw.records[0] : raw.records;
      else if (raw.response) dataZone = raw.response;
      else if (raw.output) dataZone = raw.output;
      else if (Array.isArray(raw)) dataZone = raw[0];

      const extractedFields: {label: string, value: string}[] = [];
      const excludePatterns = ['key', 'token', 'auth', 'secret', 'BUY_API', 'SUPPORT', 'RESELLER', '__v', '_id', 'debug', 'trace', 'internal_id'];

      const formatLabel = (key: string) => {
        return key
          .replace(/_/g, ' ')
          .replace(/([A-Z])/g, ' $1')
          .trim()
          .replace(/\b\w/g, l => l.toUpperCase());
      };

      const flatten = (obj: any, prefix = "") => {
        if (!obj || typeof obj !== 'object') return;
        Object.entries(obj).forEach(([key, val]) => {
          if (excludePatterns.some(p => key.toLowerCase().includes(p.toLowerCase()))) return;
          const label = formatLabel(prefix ? `${prefix} ${key}` : key);
          
          if (Array.isArray(val)) {
            extractedFields.push({ label, value: val.length > 0 ? val.join(", ") : "Not Available" });
          } else if (val !== null && typeof val === 'object') {
            flatten(val, key);
          } else {
            let finalVal = val === null || val === "" ? "Not Available" : String(val);
            if (typeof val === 'boolean') finalVal = val ? "Yes" : "No";
            extractedFields.push({ label, value: finalVal });
          }
        });
      };

      flatten(dataZone);
      if (extractedFields.length === 0) throw { type: 'EMPTY', code: 204 };

      setResult({
        fields: extractedFields,
        nodeUsed: data.nodeUsed,
        latency: data.latency,
        cost: actionCost,
        raw: dataZone
      });
      toast.success("Intelligence Extracted Successfully");
    } catch (err: any) {
      const type = err.type || 'SERVER';
      const code = err.code || 500;
      if (type === 'AUTH' || code === 401) setErrorDisplay({ title: "🔑 AUTHENTICATION FAILED", msg: "Node API key was rejected by the provider." });
      else if (type === 'RATE' || code === 429) setErrorDisplay({ title: "⏱️ RATE LIMIT REACHED", msg: "This node has hit its request limit." });
      else if (type === 'NOT_FOUND' || code === 404) setErrorDisplay({ title: "⚪ NO RECORDS FOUND", msg: `No data exists for ${query}.` });
      else if (type === 'INVALID' || code === 400) setErrorDisplay({ title: "⚠️ INVALID QUERY FORMAT", msg: "The input was rejected." });
      else if (type === 'EMPTY') setErrorDisplay({ title: "⚪ EMPTY RESPONSE", msg: "Query executed but returned no records." });
      else {
        setErrorDisplay({ 
          title: "🔴 SOURCE SERVER ERROR", 
          msg: err.msg || err.message || "The data provider is experiencing issues or unreadable response." 
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-4xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground hover:text-primary transition-all uppercase tracking-widest mb-2 group">
            <ArrowLeft className="w-3 h-3 group-hover:-translate-x-1" /> Intelligence Hub
          </button>
          <h1 className="text-3xl font-black text-white tracking-tight leading-none uppercase">{resolvedAction}</h1>
          <p className="text-[10px] text-muted-foreground font-bold tracking-[0.3em] uppercase opacity-60">Handshake Terminal // {moduleId?.toUpperCase()}</p>
        </div>
        <div className="flex items-center gap-3 bg-black/40 border border-white/5 p-2 rounded-2xl backdrop-blur-md">
           <div className="px-3 border-r border-white/10">
              <span className="block text-[8px] font-black text-muted-foreground uppercase opacity-50">Authorized Credits</span>
              <span className="text-sm font-black text-primary">{userBalance}</span>
           </div>
           <div className="px-3">
              <span className="block text-[8px] font-black text-muted-foreground uppercase opacity-50">Query Cost</span>
              <span className="text-sm font-black text-amber-500">{actionCost}</span>
           </div>
        </div>
      </div>

      {!result ? (
        <div className="bg-[#0a0a0f] rounded-3xl p-8 border border-white/5 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-primary/20 group-focus-within:bg-primary transition-all" />
          <form onSubmit={handleLaunch} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-white uppercase tracking-widest flex items-center gap-2">
                <ShieldCheck className="w-3 h-3 text-primary" /> Target Verification Signature
              </label>
              <div className="relative">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <input 
                  value={query} 
                  onChange={(e) => setQuery(e.target.value)} 
                  placeholder="Insert Phone, ID, Email or Vehicle ID..." 
                  className="w-full bg-black/60 rounded-2xl pl-14 pr-6 py-5 text-base font-medium text-white outline-none border border-white/5 focus:border-primary/40 focus:ring-1 focus:ring-primary/10 transition-all" 
                  autoFocus
                  required 
                />
              </div>
            </div>

            {errorDisplay && (
              <div className="p-5 bg-red-500/10 border border-red-500/20 rounded-2xl flex flex-col gap-1">
                <h5 className="text-[10px] font-black text-red-500 uppercase tracking-widest">{errorDisplay.title}</h5>
                <p className="text-xs text-red-200/70 font-bold leading-relaxed">{errorDisplay.msg}</p>
                <p className="text-[9px] text-red-500/50 mt-1 uppercase font-black">Credits: not deducted.</p>
              </div>
            )}

            <button 
              type="submit" 
              disabled={loading} 
              className="w-full bg-primary hover:bg-primary/90 text-black px-8 py-5 rounded-2xl font-black text-xs tracking-[0.2em] uppercase transition-all shadow-lg flex items-center justify-center gap-4 active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                 <><Loader2 className="w-5 h-5 animate-spin" /><span>Intercepting Neural Vectors...</span></>
              ) : (
                <><Zap size={16} /><span>Execute Handshake</span></>
              )}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-[#0a0a0f] rounded-3xl border border-white/5 shadow-2xl overflow-hidden">
            <div className="bg-primary/5 px-8 py-5 border-b border-white/10 flex items-center justify-between">
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-primary animate-pulse" />
                  <span className="text-sm font-black text-white tracking-widest uppercase">{resolvedAction}</span>
                </div>
                <span className="text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-0.5">Query: {query}</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20">
                 <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                 <span className="text-[9px] text-green-500 font-black uppercase tracking-widest">Live Connect</span>
              </div>
            </div>

            <div className="p-0">
               <div className="grid grid-cols-1 divide-y divide-white/[0.03] max-h-[500px] overflow-y-auto cyber-scroll">
                  {result.fields.map((field: any, i: number) => (
                    <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between px-8 py-5 gap-2 group hover:bg-white/[0.01] transition-colors">
                      <span className="text-[10px] text-muted-foreground font-black uppercase tracking-wider min-w-[140px]">{field.label}</span>
                      <span className="text-sm text-white font-mono break-all sm:text-right group-hover:text-primary transition-colors leading-relaxed">
                        {field.value}
                      </span>
                    </div>
                  ))}
               </div>
            </div>

            <div className="bg-black/60 px-8 py-6 border-t border-white/10 grid grid-cols-3 gap-6">
                <div>
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Node Mapping</p>
                  <p className="text-xs text-primary font-black uppercase">NODE_{result.nodeUsed}</p>
                </div>
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Response Time</p>
                  <p className="text-xs text-white font-black">{result.latency} ms</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Credits Deducted</p>
                  <p className="text-xs text-amber-500 font-black tracking-widest">{result.cost}</p>
                </div>
            </div>
          </div>

          <div className="p-6 bg-primary/5 rounded-3xl border border-primary/10 flex gap-5 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-1 h-full bg-primary/40" />
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Database className="w-6 h-6 text-primary" />
            </div>
            <div>
              <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-2 flex items-center gap-2">
                 <Cpu className="w-3 h-3" /> Intelligence Insight Briefing
              </p>
              <p className="text-xs text-white/80 leading-relaxed font-medium">
                Handshake complete via NODE_{result.nodeUsed} vector. 
                Analyzed record for target located via global dataset. 
                Latency: {result.latency} ms. No anomalies detected in the metadata signature.
              </p>
            </div>
          </div>

          <div className="flex gap-4">
            <button onClick={() => setResult(null)} className="flex-1 bg-white/[0.03] border border-white/5 py-4 rounded-2xl text-[10px] font-black text-muted-foreground hover:text-white transition-all uppercase tracking-widest">
              Start New Session
            </button>
            <button className="flex-1 bg-primary text-black py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-primary/80 transition-all">
              Full Export (.PDF)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubModuleLaunch;
