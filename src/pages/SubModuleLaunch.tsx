import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Search, ArrowLeft, Loader2, User, Phone, Mail, MapPin, Fingerprint, ShieldCheck, Database } from "lucide-react";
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

      // 2. Load active nodes
      const savedNodes = localStorage.getItem(STORAGE_KEY);
      const nodes = savedNodes ? JSON.parse(savedNodes) : [];
      
      // 3. Find matching node (Precedence: Action Node > Category Master Node)
      const allActionNames = Object.values(moduleEndpoints).flat();
      const resolvedAction = allActionNames.find(name => 
        name.toLowerCase().replace(/\s/g, '-').includes(moduleId?.toLowerCase() || "") ||
        moduleId?.toLowerCase().replace(/-/g, ' ').includes(name.toLowerCase())
      );

      const searchAction = String(resolvedAction ?? moduleId ?? '').replace(/-/g, ' ').toUpperCase().trim();
      
      // Precedence Logic
      let node = nodes.find((n: any) => 
        String(n.action ?? '').toUpperCase().trim() === searchAction
      );

      // Category Mirroring Fallback
      if (!node && categoryDisplayName) {
        node = nodes.find((n: any) => n.module === categoryDisplayName);
      }

      let executionData;
      let finalUrl = "";
      let method = "GET";
      let headers: Record<string, string> = {};
      let body: any = null;

      // 4. Resolve Configuration (Node or System Default)
      if (node) {
        finalUrl = node.url || "";
        method = node.method || "GET";
        try {
          headers = { ...JSON.parse(node.headers || "{}") };
        } catch (e) { console.error("Header Parse Error", e); }
        if (node.bodyTemplate) body = node.bodyTemplate;
      } else {
        // Hardcoded Fallback for Phone Intelligence (System Core)
        if (category === 'phone-intel') {
          finalUrl = "https://www.zephrexdigital.site/api?key=ZEPH-OT3C5&type=PHONE&term={term}";
          method = "GET";
        } else {
          throw new Error(`NO ACTIVE VECTOR FOUND FOR ${categoryDisplayName}. PLEASE CONFIGURE IN ADMIN PANEL.`);
        }
      }

      // 5. Apply Dynamic Placeholders
      finalUrl = resolveTemplate(finalUrl, query);
      if (body) {
        body = resolveTemplate(body, query);
        if (!headers["Content-Type"]) headers["Content-Type"] = "application/json";
      }
      
      Object.keys(headers).forEach(k => {
        headers[k] = resolveTemplate(headers[k], query);
      });

      // 6. Routing via Stealth Proxy (Bypass CORS)
      const proxyPath = finalUrl.replace(/^https?:\/\/[^\/]+/, "/api-proxy");
      
      console.log(`[Neural Bridge] Routing via Link: ${proxyPath}`);

      const response = await fetch(proxyPath, {
        method,
        headers,
        body: method !== "GET" ? body : undefined
      });

      if (!response.ok) {
        throw new Error(`Neural Bridge Failure: ${response.statusText}`);
      }

      const rawData = await response.json();
      
      // 4. Smart Unwrapping & Deep-Unpack
      let meat = rawData;
      
      // Step 1: Descend into common data containers
      if (meat && meat.data) meat = meat.data;
      if (meat && meat.intel) meat = meat.intel;
      if (meat && meat.result) meat = meat.result;
      if (meat && meat.results) meat = meat.results;
      
      // Step 2: Recursively flatten arrays (unpacker)
      while (Array.isArray(meat) && meat.length > 0) {
        meat = meat[0];
      }

      executionData = (meat && typeof meat === 'object') ? meat : { response: meat };

      console.log("[Neural Unpacker] Final Dossier Data:", executionData);

      toast.success("Intelligence Retreived via Proxy Bridge");

      setResult({
        status: "success",
        query,
        module: moduleId,
        category: categoryDisplayName,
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

  const renderDossier = () => {
    if (!result?.data) return null;

    const data = result.data;
    
    // Categorization logic
    const identityKeys = ['name', 'father_name', 'id_number', 'pan', 'aadhar', 'dob', 'gender', 'first_name', 'last_name'];
    const contactKeys = ['mobile', 'alt_mobile', 'email', 'phone', 'telephone', 'gsm'];
    const locationKeys = ['address', 'circle', 'state', 'city', 'pincode', 'location', 'district'];

    const identity = Object.entries(data).filter(([k]) => identityKeys.some(ik => k.toLowerCase().includes(ik)));
    const contact = Object.entries(data).filter(([k]) => contactKeys.some(ck => k.toLowerCase().includes(ck)));
    const location = Object.entries(data).filter(([k]) => locationKeys.some(lk => k.toLowerCase().includes(lk)));
    const others = Object.entries(data).filter(([k]) => 
      !identityKeys.some(ik => k.toLowerCase().includes(ik)) && 
      !contactKeys.some(ck => k.toLowerCase().includes(ck)) && 
      !locationKeys.some(lk => k.toLowerCase().includes(lk))
    );

    const DossierGroup = ({ title, icon: Icon, items }: { title: string, icon: any, items: [string, any][] }) => {
      if (items.length === 0) return null;
      return (
        <div className="bg-white/5 rounded-xl p-4 border border-white/5 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Icon className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary/80">{title}</span>
          </div>
          <div className="space-y-2.5">
            {items.map(([key, val]) => (
              <div key={key} className="flex flex-col gap-1">
                <span className="text-[9px] text-muted-foreground uppercase font-semibold">{key.replace(/_/g, ' ')}</span>
                <span className="text-xs text-foreground font-medium break-all">
                  {typeof val === 'object' ? JSON.stringify(val, null, 1) : String(val || 'N/A')}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    };

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Identity Section */}
        <DossierGroup title="Identity Profile" icon={User} items={identity} />
        
        {/* Contact Section */}
        <DossierGroup title="Contact Vectors" icon={Phone} items={contact} />

        {/* Location Section */}
        <DossierGroup title="Geospatial Data" icon={MapPin} items={location} />

        {/* Raw Analytics */}
        <DossierGroup title="Neural Metadata" icon={Database} items={others} />
      </div>
    );
  };

  return (
    <div className="space-y-4 w-full">
      <div className="max-w-4xl bg-black/40 rounded-2xl p-6 backdrop-blur-md border border-white/5 shadow-2xl">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-4 transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </button>

        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-black text-foreground capitalize tracking-tight">{moduleId?.replace(/-/g, ' ')} Search</h2>
            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.2em] mt-1">Intelligence Protocol Active</p>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-bold text-primary tracking-widest uppercase">System Status</span>
              <span className="text-[11px] text-foreground font-mono">NODE_NOMINAL</span>
            </div>
            <ShieldCheck className="w-8 h-8 text-primary/40" />
          </div>
        </div>

        {!result ? (
          <div className="max-w-xl mx-auto bg-white/5 rounded-2xl p-8 border border-white/5 backdrop-blur-sm">
            <form onSubmit={handleLaunch} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Global Target Query</label>
                <div className="relative group">
                  <div className="absolute -inset-0.5 bg-primary/20 rounded-xl blur opacity-0 group-focus-within:opacity-100 transition duration-500"></div>
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <input 
                    value={query} 
                    onChange={(e) => setQuery(e.target.value)} 
                    placeholder="Enter phone number, email, or digital signature..." 
                    className="relative w-full bg-black/40 rounded-xl pl-12 pr-4 py-4 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/10 focus:border-primary/50 transition-all shadow-inner" 
                    required 
                  />
                </div>
              </div>

              {level >= 2 && (
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Auth Case File <span className="text-primary/40">(Optional)</span></label>
                  <input value={caseId} onChange={(e) => setCaseId(e.target.value)} placeholder="CASE-REF-2025-XXX" className="w-full bg-black/40 rounded-xl px-4 py-3 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none border border-white/10 focus:border-primary/50 transition-all font-mono" />
                </div>
              )}

              {error && (
                <div className="p-4 bg-red-500/5 border border-red-500/20 rounded-xl flex items-center gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></div>
                  <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">{error}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-white/5">
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-muted-foreground uppercase">Query Cost</span>
                  <span className="text-sm font-black text-primary">5.00 CR</span>
                </div>
                <button type="submit" disabled={loading} className="group relative bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-3 rounded-xl font-bold text-xs transition-all disabled:opacity-50 overflow-hidden shadow-[0_0_20px_rgba(var(--primary),0.3)]">
                  <div className="relative z-10 flex items-center gap-2">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                    {loading ? "SEARCHING NEURAL NET..." : "LAUNCH SEARCH"}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20 transform translate-y-full group-hover:translate-y-0 transition-transform"></div>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white/5 rounded-2xl p-6 border border-white/5 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-6 border-b border-white/5">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-primary/10 rounded-xl border border-primary/20">
                    <Database className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-foreground uppercase tracking-tighter">Intelligence Dossier</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                      <span className="text-[10px] font-bold text-green-500 uppercase tracking-widest">Neural Link Established</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                   <div className="text-right">
                    <p className="text-[9px] font-bold text-muted-foreground uppercase">Response</p>
                    <p className="text-xs font-mono text-primary">{result.latency || "42"}ms</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-bold text-muted-foreground uppercase">Category</p>
                    <p className="text-xs font-bold text-foreground">{result.category || "UNKNOWN"}</p>
                  </div>
                </div>
              </div>

              {/* Dossier Grid */}
              {renderDossier()}

            </div>

            <div className="flex flex-wrap gap-3">
              <button onClick={() => setResult(null)} className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-muted-foreground hover:text-foreground transition-all flex items-center gap-2">
                <ArrowLeft className="w-3.5 h-3.5" /> START NEW QUERY
              </button>
              <div className="flex-1"></div>
              {level >= 2 && (
                <>
                  <button className="px-8 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-[10px] font-bold text-foreground transition-all">GENERATE PDF</button>
                  <button className="px-8 py-3 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/30 text-[10px] font-bold text-primary transition-all">EXPORT JSON</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SubModuleLaunch;
