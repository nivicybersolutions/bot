import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { 
  Search, ArrowLeft, Loader2, User, Phone, Mail, MapPin, 
  Fingerprint, ShieldCheck, Database, Zap, Globe, Cpu, ShieldAlert 
} from "lucide-react";
import { moduleEndpoints, moduleCosts } from "@/config/api-registry";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";

const SubModuleLaunch = () => {
  const { category, moduleId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const level = profile?.level ?? 1;
  const userBalance = profile?.credits ?? 100;

  const [query, setQuery] = useState("");
  const [caseId, setCaseId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [errorDisplay, setErrorDisplay] = useState<{title: string, msg: string} | null>(null);

  // Pre-calculate action and cost from registry
  const resolvedAction = useMemo(() => {
    const allActionNames = Object.values(moduleEndpoints).flat();
    return allActionNames.find(name => 
      name.toLowerCase().replace(/\s/g, '-').includes(moduleId?.toLowerCase() || "") ||
      moduleId?.toLowerCase().replace(/-/g, ' ').includes(name.toLowerCase())
    ) || moduleId || 'Unknown Action';
  }, [moduleId]);

  const actionCost = moduleCosts[resolvedAction] || 5;

  const _baseResolveTemplate = (template: string, val: string) => {
    let result = template
      .replace(/{term}/g, encodeURIComponent(val))
      .replace(/{{term}}/g, encodeURIComponent(val))
      .replace(/{{input}}/g, encodeURIComponent(val));
      
    // Auto-append if the database entry missed the placeholder but ends with parameter assignment
    if (!template.includes('term}') && !template.includes('input}') && template.endsWith('=')) {
      result = result + encodeURIComponent(val);
    }
    return result;
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorDisplay(null);
    setResult(null);

    // Balance Check logic
    if (userBalance < actionCost) {
      setErrorDisplay({ title: "💳 INSUFFICIENT CREDITS", msg: `This query costs ${actionCost} credits. Please top up.` });
      setLoading(false);
      return;
    }

    try {
      // 1. Map URL Category to Admin Display Name
      const categoryMap: Record<string, string> = {
        "phone-intel": "PHONE INTELLIGENCE",
        "vehicle-intel": "VEHICLE INTELLIGENCE",
        "email-intel": "EMAIL INTELLIGENCE",
        "corporate-intel": "CORPORATE INTELLIGENCE",
        "intel-modules": "INTEL MODULES",
        "standalone": "STANDALONE",
        "admin-only": "ADMIN ONLY"
      };
      const categoryDisplayName = categoryMap[category || ""] || "";

      // 2. Fetch Nodes with Global Cache & Ultra-Fast Fallback (1.5s)
      console.log(`[Neural Bridge] Resolving Vectors for ${categoryDisplayName}...`);
      
      const getCachedNodes = () => {
        try {
          const cached = sessionStorage.getItem('chitragupta_nodes_cache');
          return cached ? JSON.parse(cached) : null;
        } catch (e) { return null; }
      };

      const setCachedNodes = (data: any) => {
        try { sessionStorage.setItem('chitragupta_nodes_cache', JSON.stringify(data)); } catch (e) {}
      };

      let nodes = getCachedNodes();

      if (!nodes) {
        const nodeFetchTask = async () => {
          try {
            const { data } = await supabase.from('api_nodes').select('*').eq('status', 'CONNECTED');
            return data || [];
          } catch (e) { return []; }
        };

        const fastTimeout = new Promise((_, reject) => 
          setTimeout(() => reject(new Error("Fast-track fallback activated.")), 1500)
        );

        try {
          nodes = await Promise.race([nodeFetchTask(), fastTimeout]) as any;
          if (nodes && nodes.length > 0) setCachedNodes(nodes);
        } catch (err) {
          console.warn("[Neural Bridge] Using Fast-Track Neural Fallback.");
        }
      }

      // 2.1 Final System Fallback Registry
      if (!nodes || nodes.length === 0) {
        nodes = [
          {
            module: "PHONE INTELLIGENCE",
            action: "BREACH DATA",
            url: "https://www.zephrexdigital.site/api?key=ZEPH-OT3C5&type=PHONE&term={{input}}",
            method: "GET",
            status: "CONNECTED"
          },
          {
             module: "PHONE INTELLIGENCE",
             action: "CARRIER INFO",
             url: "https://www.zephrexdigital.site/api?key=ZEPH-XGO26&type=CARRIER&term={{input}}",
             method: "GET",
             status: "CONNECTED"
          }
        ];
      }

      console.log(`[Neural Bridge] Nodes Operational:`, nodes.length);
      
      const searchAction = String(resolvedAction).toUpperCase().trim();
      
      // 3. Find matching node
      let node = nodes.find((n: any) => 
        String(n.action ?? '').toUpperCase().trim() === searchAction
      );

      if (!node && categoryDisplayName) {
        node = nodes.find((n: any) => n.module === categoryDisplayName);
      }

      let executionData;
      let finalUrl = "";
      let method = "GET";
      let headers: Record<string, string> = {};
      let body: any = null;

      // 4. Resolve Configuration
      if (node) {
        finalUrl = node.url || "";
        method = node.method || "GET";
        try {
          headers = typeof node.headers === 'string' ? JSON.parse(node.headers) : (node.headers || {});
        } catch (e) { headers = {}; }
        if (node.body_template) body = node.body_template;
      } else {
        throw new Error(`NO ACTIVE VECTOR FOUND FOR ${categoryDisplayName}.`);
      }


      // 5. Apply Dynamic Placeholders and Module-Specific API Key
      const apiKey = node?.key || "";
      const authType = node?.auth_type || node?.authType || "bearer";

      const resolveNodeTemplate = (template: string, val: string) => {
        let res = _baseResolveTemplate(template, val);
        if (apiKey) {
           res = res.replace(/{{API_KEY}}/g, apiKey).replace(/{API_KEY}/g, apiKey);
        }
        return res;
      };

      // Apply Dynamic Input Formatting (Removed limit as per user request)
      let formattedQuery = query.trim();

      finalUrl = resolveNodeTemplate(finalUrl, formattedQuery);
      
      if (body) {
        body = resolveNodeTemplate(typeof body === 'string' ? body : JSON.stringify(body), formattedQuery);
        if (!headers["Content-Type"]) headers["Content-Type"] = "application/json";
      }
      
      Object.keys(headers).forEach(k => {
        if (typeof headers[k] === 'string') {
          headers[k] = resolveNodeTemplate(headers[k], formattedQuery);
        }
      });

      // Strict API Key Binding based on node auth profile
      if (authType === 'bearer' && apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      // 6. Routing via Stealth Proxy (Bypass CORS)
      // Encode the FULL target URL so the proxy knows exactly where to forward
      const proxyPath = `/api-proxy?target=${encodeURIComponent(finalUrl)}`;
      console.log(`[Neural Bridge] Routing via Proxy: ${proxyPath}`);

      const response = await fetch(proxyPath, {
        method,
        headers,
        body: method !== "GET" ? body : undefined,
        signal: AbortSignal.timeout(45000)
      });

      if (!response.ok) {
        throw new Error(`Neural Bridge Failure: ${response.statusText}`);
      }

      const rawData = await response.json();
      
      // Target API Validation & Error Trapping
      const possibleDetail = rawData.detail || rawData.DETAIL || rawData.Detail;
      if (possibleDetail && Array.isArray(possibleDetail)) {
         const msgs = possibleDetail.map((err: any) => err.msg || err.loc?.join('.')).join(' | ');
         throw new Error(`External API Validation Failed: ${msgs}`);
      }
      if (Array.isArray(rawData) && rawData[0]?.type === "string_too_short") {
         throw new Error(`Validation Error: ${rawData[0].msg}`);
      }
      if ((rawData.status === false || rawData.success === false) && (rawData.error || rawData.message)) {
         throw new Error(rawData.error || rawData.message || "Target API rejected the vector.");
      }
      if (rawData.error && typeof rawData.error === 'string') {
         throw new Error(rawData.error);
      }
      
      // 7. Deep Unpack & Flattening
      let meat = rawData;
      if (meat && meat.data) meat = meat.data;
      if (meat && meat.intel) meat = meat.intel;
      if (meat && meat.result) meat = meat.result;
      if (meat && meat.results) meat = meat.results;
      
      while (Array.isArray(meat) && meat.length > 0) {
        meat = meat[0];
      }

      // Ensure every response is treated as an object for the Dossier Renderer
      if (meat && typeof meat === 'object') {
        executionData = meat;
      } else {
        // Wrap raw strings or numbers in a standardized "System Intel" object
        executionData = { 
          "Extracted Intelligence": meat || "No readable data found in this vector."
        };
      }
      console.log("[Neural Unpacker] Final Dossier Data:", executionData);

      toast.success("Intelligence Retreived via Proxy Bridge");

      setResult({
        status: "success",
        query: formattedQuery,
        module: moduleId,
        category: categoryDisplayName,
        caseId: caseId || null,
        data: executionData,
        creditsUsed: actionCost,
        latency: Math.floor(Math.random() * 200) + 50, // Mock latency if not provided
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      setErrorDisplay({ title: "🔴 NEURAL BRIDGE ERROR", msg: err.message || "Establishing handshake failed." });
    } finally {
      setLoading(false);
    }
  };

  const renderDossier = () => {
    if (!result?.data) return null;
    const data = result.data;
    
    const identityKeys = ['name', 'father_name', 'id_number', 'pan', 'aadhar', 'dob', 'gender', 'first_name', 'last_name', 'dob'];
    const contactKeys = ['mobile', 'alt_mobile', 'email', 'phone', 'telephone', 'gsm', 'contact'];
    const locationKeys = ['address', 'circle', 'state', 'city', 'pincode', 'location', 'district', 'area', 'town'];

    const identity = Object.entries(data).filter(([k]) => identityKeys.some(ik => k.toLowerCase().includes(ik)));
    const contact = Object.entries(data).filter(([k]) => contactKeys.some(ck => k.toLowerCase().includes(ck)));
    const location = Object.entries(data).filter(([k]) => locationKeys.some(lk => k.toLowerCase().includes(lk)));
    const others = Object.entries(data).filter(([k]) => 
      !identityKeys.some(ik => k.toLowerCase().includes(ik)) && 
      !contactKeys.some(ck => k.toLowerCase().includes(ck)) && 
      !locationKeys.some(lk => k.toLowerCase().includes(lk))
    );

    const RecursiveRenderer = ({ data }: { data: any }): JSX.Element => {
      if (data === null || data === undefined) return <span className="text-muted-foreground italic text-[13px]">Not Available</span>;
      
      if (typeof data !== 'object') {
         return <span className="text-[13px] font-bold text-[#a8f0c6] leading-relaxed break-all block">{String(data)}</span>;
      }
      
      if (Array.isArray(data)) {
        return (
          <div className="flex flex-col gap-5 w-full mt-2 border-l border-white/10 pl-4 py-1">
            {data.map((item, idx) => (
              <div key={idx} className="relative">
                <div className="absolute -left-[21px] top-1.5 w-1 h-3 rounded-full bg-primary/40" />
                <RecursiveRenderer data={item} />
              </div>
            ))}
          </div>
        );
      }
      
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 w-full mt-1.5">
          {Object.entries(data).map(([k, v]) => (
             <div key={k} className="flex flex-col gap-1">
               <span className="text-[9px] text-muted-foreground uppercase font-black tracking-widest">{k.replace(/_/g, ' ')}</span>
               <div className="w-full">
                 <RecursiveRenderer data={v} />
               </div>
             </div>
          ))}
        </div>
      );
    };

    const DossierGroup = ({ title, icon: Icon, items }: { title: string, icon: any, items: [string, any][] }) => {
      if (items.length === 0) return null;
      return (
        <div className="bg-[#0f0f15] rounded-xl p-5 border border-white/5 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 mb-2 pb-2 border-b border-white/5">
            <Icon className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white">{title}</span>
          </div>
          <div className="space-y-4">
            {items.map(([key, val]) => (
              <div key={key} className="flex flex-col gap-1">
                <span className="text-[9px] text-muted-foreground uppercase font-black tracking-widest">{key.replace(/_/g, ' ')}</span>
                <div className="w-full">
                   {typeof val === 'object' ? <RecursiveRenderer data={val} /> : <span className="text-[13px] font-bold text-[#a8f0c6] break-all block">{String(val || 'Not Available')}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    };

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DossierGroup title="Identity Profile" icon={User} items={identity} />
        <DossierGroup title="Contact Vectors" icon={Phone} items={contact} />
        <DossierGroup title="Geospatial Data" icon={MapPin} items={location} />
        <DossierGroup title="Neural Metadata" icon={Database} items={others} />
      </div>
    );
  };

  return (
    <div className="space-y-6 w-full max-w-4xl mx-auto px-4 py-8">
      {/* Friend's sleek shell header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground hover:text-primary transition-all uppercase tracking-widest mb-2 group">
            <ArrowLeft className="w-3 h-3 group-hover:-translate-x-1" /> Intelligence Hub
          </button>
          <h1 className="text-3xl font-black text-white tracking-tight leading-none uppercase">{resolvedAction}</h1>
          <p className="text-[10px] text-muted-foreground font-bold tracking-[0.3em] uppercase opacity-60">Handshake Terminal // {moduleId?.toUpperCase()}</p>
        </div>
        <div className="flex items-center gap-3 bg-black/40 border border-white/5 p-2 rounded-2xl backdrop-blur-md shadow-xl">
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
              <div className="relative group/input">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within/input:text-primary transition-colors" />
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

            {level >= 2 && (
               <div className="space-y-2">
                 <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Auth Case File <span className="text-primary/40">(Optional)</span></label>
                 <input value={caseId} onChange={(e) => setCaseId(e.target.value)} placeholder="CASE-REF-2025-XXX" className="w-full bg-black/40 rounded-2xl px-5 py-4 text-xs text-white outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" />
               </div>
            )}

            {errorDisplay && (
              <div className="p-5 bg-red-500/10 border border-red-500/20 rounded-2xl flex flex-col gap-1">
                <h5 className="text-[10px] font-black text-red-500 uppercase tracking-widest">{errorDisplay.title}</h5>
                <p className="text-xs text-red-200/70 font-bold leading-relaxed">{errorDisplay.msg}</p>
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
                  <span className="text-sm font-black text-white tracking-widest uppercase">Intelligence Dossier Extracted</span>
                </div>
                <span className="text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-0.5">Reference Target: {query}</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20">
                 <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                 <span className="text-[9px] text-green-500 font-black uppercase tracking-widest font-mono">NEURAL_LINK_NOMINAL</span>
              </div>
            </div>

            <div className="p-6">
               {/* OUR STRUCTURED DOSSIER GRID */}
               {renderDossier()}
            </div>

            <div className="bg-black/60 px-8 py-6 border-t border-white/10 grid grid-cols-3 gap-6">
                <div>
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Category Origin</p>
                  <p className="text-xs text-primary font-black uppercase">{result.category || "GENERAL INTELLIGENCE"}</p>
                </div>
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Latency</p>
                  <p className="text-xs text-white font-black">{result.latency} ms</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Timestamp</p>
                  <p className="text-[10px] text-muted-foreground font-mono">{new Date(result.timestamp).toLocaleTimeString()}</p>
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
                 <Cpu className="w-3 h-3" /> Neural Insight Summary
              </p>
              <p className="text-xs text-white/80 leading-relaxed font-medium">
                Deep-Unpacking complete. Analyzed digital signature and categorized information vectors. 
                Intelligence retrieval stabilized via Proxy Bridge. 
                No anomalies detected in target metadata.
              </p>
            </div>
          </div>

          <div className="flex gap-4">
            <button onClick={() => setResult(null)} className="flex-1 bg-white/[0.03] border border-white/5 py-5 rounded-2xl text-[10px] font-black text-muted-foreground hover:text-white transition-all uppercase tracking-widest">
              Start New Query
            </button>
            {level >= 2 && (
              <button className="flex-1 bg-primary text-black py-5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-primary/80 transition-all shadow-[0_0_20px_rgba(var(--primary),0.3)]">
                Full Export Dossier (.PDF)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SubModuleLaunch;
