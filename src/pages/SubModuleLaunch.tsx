import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { 
  Search, ArrowLeft, Loader2, User, Phone, Mail, MapPin, 
  Fingerprint, ShieldCheck, Database, Zap, Globe, Cpu, ShieldAlert 
} from "lucide-react";
import { moduleEndpoints, moduleCosts } from "@/config/api-registry";
import { toast } from "sonner";
import logo from "@/assets/logo.png";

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

  const exportToPDF = () => {
    if (!result?.data) return;
    const resultData = result.data;
    const agentName = profile?.full_name || "CLASSIFIED AGENT";
    const agentId = profile?.id?.slice(0, 8).toUpperCase() || "NODE-ALPHA";
    const timestamp = new Date().toLocaleString();
    
    toast.info("Generating Neural Dossier Export...");

    const fields = Object.entries(resultData)
      .map(([key, value]) => `
        <div style="margin-bottom: 12px; padding: 15px 20px; border: 1px solid #e0e0e0; border-radius: 10px; background: #fff; page-break-inside: avoid;">
          <div style="color: #666; font-size: 9px; letter-spacing: 1.5px; font-weight: 800; margin-bottom: 6px; text-transform: uppercase;">${key.replace(/_/g, ' ').toUpperCase()}</div>
          <div style="color: #000; font-size: 14px; font-weight: 700; line-height: 1.4;">${typeof value === 'object' ? JSON.stringify(value, null, 2) : (String(value) || 'N/A')}</div>
        </div>
      `).join('')

    const content = `
      <div style="padding: 50px; font-family: 'Courier New', Courier, monospace; position: relative; background: #fff; color: #000; min-height: 1000px;">
        <img src="${logo}" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); width: 80%; opacity: 0.05; pointer-events: none; z-index: 0;" />
        
        <div style="position: relative; z-index: 1;">
          <div style="border-bottom: 3px solid #000; padding-bottom: 25px; margin-bottom: 40px; display: flex; justify-content: space-between; align-items: flex-end;">
            <div style="flex: 1">
              <p style="font-size: 28px; font-weight: 800; letter-spacing: -1px; margin: 0; text-transform: uppercase;">Intelligence Dossier</p>
              <p style="font-size: 11px; font-weight: 700; color: #666; letter-spacing: 2px; margin-top: 5px; text-transform: uppercase;">Cyber Chitragupta // Neural Handshake Extract</p>
            </div>
            <div style="text-align: right">
              <div style="font-size: 9px; font-weight: 800; color: #999; text-transform: uppercase;">Node Origin</div>
              <div style="font-size: 12px; font-weight: 700; color: #222;">${moduleId?.toUpperCase()}</div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 40px; background: #f8f8f8; padding: 20px; border-radius: 12px; border: 1px solid #eee;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <span style="font-size: 9px; font-weight: 800; color: #999; text-transform: uppercase;">Authorized Agent</span>
              <span style="font-size: 12px; font-weight: 700;">${agentName} (${agentId})</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <span style="font-size: 9px; font-weight: 800; color: #999; text-transform: uppercase;">Generation Time</span>
              <span style="font-size: 12px; font-weight: 700;">${timestamp}</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <span style="font-size: 9px; font-weight: 800; color: #999; text-transform: uppercase;">Reference Target</span>
              <span style="font-size: 12px; font-weight: 700;">${query}</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <span style="font-size: 9px; font-weight: 800; color: #999; text-transform: uppercase;">Handshake Status</span>
              <span style="font-size: 12px; font-weight: 700; color: #00aa00">VERIFIED_SECURE</span>
            </div>
          </div>
          
          <div>
            ${fields}
          </div>

          <div style="margin-top: 100px; text-align: center; border-top: 1px solid #eee; padding-top: 20px;">
            <p style="font-size: 10px; font-weight: 800; color: #ccc; letter-spacing: 3px; text-transform: uppercase;">Intel Verified • Internal Use Only • Digital Signature Attached</p>
          </div>

          <div style="position: absolute; bottom: 150px; right: 50px; border: 3px solid #ff4444; color: #ff4444; padding: 10px 20px; font-size: 18px; font-weight: 800; transform: rotate(-15deg); opacity: 0.4; text-transform: uppercase; border-radius: 4px;">
            CLASSIFIED
          </div>
        </div>
      </div>
    `;

    const element = document.createElement('div');
    element.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 800px;
      padding: 0;
      margin: 0;
      background: white;
      color: black;
      z-index: -9999;
      opacity: 0.01;
      pointer-events: none;
    `;
    element.innerHTML = content;
    document.body.appendChild(element);
    
    const opt = {
      margin: 0.5,
      filename: `DOSSIER_${moduleId?.toUpperCase()}_${query.replace(/\s+/g, '_')}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { 
        scale: 2, 
        useCORS: true, 
        allowTaint: true,
        letterRendering: true,
        backgroundColor: '#ffffff'
      },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    // @ts-ignore
    window.html2pdf().from(element).set(opt).toContainer().toCanvas().toImg().toPdf().save().then(() => {
      document.body.removeChild(element);
      toast.success("Dossier Transmission Complete (PDF Saved)");
    }).catch((err: any) => {
      console.error("PDF Export Fault:", err);
      if (document.body.contains(element)) document.body.removeChild(element);
      toast.error("Handshake Export Failed: System Mismatch");
    });
  };

  const [dbSubModule, setDbSubModule] = useState<any>(null);
  const [fetchingConfig, setFetchingConfig] = useState(true);

  // PRE-FETCH CONFIGURATION FROM SUPABASE
  useMemo(() => {
    const fetchConfig = async () => {
      if (!moduleId) return;
      setFetchingConfig(true);
      try {
        const { data, error } = await supabase
          .from('sub_modules')
          .select('*')
          .eq('id', moduleId)
          .maybeSingle();
        
        if (data) setDbSubModule(data);
        else {
          // Fallback check for legacy underscores if needed
          const altId = moduleId.replace(/_/g, '-');
          const { data: altData } = await supabase
            .from('sub_modules')
            .select('*')
            .eq('id', altId)
            .maybeSingle();
          if (altData) setDbSubModule(altData);
        }
      } catch (e) {} finally {
        setFetchingConfig(false);
      }
    };
    fetchConfig();
  }, [moduleId]);

  // Pre-calculate action and cost from registry
  const resolvedAction = useMemo(() => {
    if (dbSubModule) return dbSubModule.name;

    const allActionNames = Object.values(moduleEndpoints).flat();
    return allActionNames.find(name => 
      name.toLowerCase().replace(/\s/g, '-').includes(moduleId?.toLowerCase() || "") ||
      moduleId?.toLowerCase().replace(/-/g, ' ').includes(name.toLowerCase())
    ) || moduleId || 'Unknown Action';
  }, [moduleId, dbSubModule]);

  const actionCost = dbSubModule?.cost || moduleCosts[resolvedAction] || 5;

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
    const searchAction = String(resolvedAction).trim(); // Use EXACT case as in Supabase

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

      // 2. Resolve Secure Node configuration from Supabase
      const { data: node, error: nodeErr } = await supabase
        .from('api_nodes')
        .select('id, name')
        .eq('status', 'CONNECTED')
        .eq('module', categoryDisplayName)
        .eq('action', searchAction)
        .maybeSingle();

      if (nodeErr || !node?.id) {
        const errorMsg = nodeErr ? `Node Resolution Error: ${nodeErr.message}` : `Neural pathway disrupted. No active node found for ${searchAction}.`;
        throw new Error(errorMsg);
      }

      // 3. Execution Handshake via Secure Proxy
      const startTime = Date.now();
      const response = await fetch('/api-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          nodeId: node.id, 
          input: query.trim(),
          userId: profile?.id,
          caseId: caseId || null
        })
      });

      let proxyData: any;
      const responseText = await response.text();
      
      try {
        proxyData = JSON.parse(responseText);
      } catch (e) {
        console.error("Proxy Parse Error:", responseText);
        throw new Error(`Neural Bridge returned an invalid response (Format Mismatch). Status: ${response.status}`);
      }

      const latency = Date.now() - startTime;

      if (proxyData.noData) {
        setErrorDisplay({ title: "🔍 NO DATA FOUND", msg: "No intelligence found for this target. Credits not charged." });
        setLoading(false);
        return;
      }

      if (!response.ok) {
        throw new Error(proxyData.error || proxyData.details || `Intelligence Node returned HTTP ${response.status}`);
      }

      const executionDataRaw = proxyData.data;

      // 4. Data Extraction & Intelligence Unpacking (Recursive)
      let executionData = executionDataRaw;
      const WRAPPERS = ['intel', 'data', 'result', 'records', 'details', 'item', 'info'];
      const META_KEYS = [
        'success', 'message', 'code', 'status', 'Powered_by', 'PoweredBy', 'service', 
        'owner', 'support', 'credits', 'timestamp', 'latency', 'api_status', 'powered'
      ];
      
      // NEW: Explicit Failure Detection for Node-Level Errors
      if (executionData && (executionData.status === 'failed' || executionData.status === 'error' || executionData.success === false)) {
        throw new Error(executionData.message || "Intelligence vector reported a handshake failure.");
      }

      // Multi-layer unpacking loop - Hoist the actual payload
      let unpacking = true;
      let depth = 0;
      while (unpacking && depth < 5) {
        depth++;
        unpacking = false;
        if (typeof executionData === 'object' && executionData !== null) {
          // Check if we have one of our known wrappers
          for (const wrapper of WRAPPERS) {
            if (executionData[wrapper] && typeof executionData[wrapper] === 'object') {
              // Before diving in, check if this object is just a shell for the wrapper
              const otherKeys = Object.keys(executionData).filter(k => k !== wrapper && !META_KEYS.includes(k));
              if (otherKeys.length === 0 || wrapper === 'data') {
                 executionData = executionData[wrapper];
                 unpacking = true;
                 break;
              }
            }
          }
          // Handle arrays (take first record if it's the only one, or leave as is for list rendering)
          if (Array.isArray(executionData) && executionData.length === 1) {
            executionData = executionData[0];
            unpacking = true;
          }
        }
      }

      // Ensure every response is treated as an object for the Dossier Renderer
      let finalDossier = executionData;
      if (typeof executionData !== 'object' || executionData === null) {
        finalDossier = { 
          "Extracted Intelligence": executionData || "No readable data found in this vector."
        };
      } else {
        // Final scrub of any remaining meta fields at the current level
        const meat: any = {};
        Object.entries(executionData).forEach(([k, v]) => {
          const isMeta = META_KEYS.some(mk => k.toLowerCase() === mk.toLowerCase() || k.toLowerCase().includes('powered_by') || k.toLowerCase().includes('support'));
          if (!isMeta) meat[k] = v;
        });
        
        // If we ONLY have meta keys after scrubbing, it means there's no real data
        if (Object.keys(meat).length === 0) {
           throw new Error("No intelligence found in this vector. Node returned metadata only.");
        }
        
        finalDossier = meat;
      }

      toast.success("Intelligence Retreived via Direct Vector");

      setResult({
        status: "success",
        query: query.trim(),
        module: moduleId,
        category: categoryDisplayName,
        caseId: caseId || null,
        data: finalDossier,
        creditsUsed: proxyData.creditsCharged ?? actionCost,
        latency: latency,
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
    
    const identityKeys = ['name', 'father_name', 'id_number', 'pan', 'aadhar', 'dob', 'gender', 'first_name', 'last_name', 'age', 'id', 'id_type', 'uid', 'identification', 'profile_name', 'mother_name', 'marital_status', 'religion', 'category', 'blood_group', 'epic', 'voter'];
    const contactKeys = ['mobile', 'alt_mobile', 'email', 'phone', 'telephone', 'gsm', 'contact', 'whatsapp', 'phone_number', 'contact_number', 'secondary_contact', 'fax', 'social', 'telegram', 'signal'];
    const locationKeys = ['address', 'circle', 'state', 'city', 'pincode', 'location', 'district', 'area', 'town', 'coordinates', 'lat', 'lng', 'geo', 'village', 'address_line', 'landmark', 'country', 'region', 'zone', 'sub_district'];
    
    // Improved Classification Heuristic
    const identity = Object.entries(data).filter(([k]) => identityKeys.some(ik => k.toLowerCase() === ik || k.toLowerCase().includes(ik)));
    const contact = Object.entries(data).filter(([k]) => contactKeys.some(ck => k.toLowerCase() === ck || k.toLowerCase().includes(ck)));
    const location = Object.entries(data).filter(([k]) => locationKeys.some(lk => lk.toLowerCase() === lk || k.toLowerCase().includes(lk)));
    const others = Object.entries(data).filter(([k]) => 
      !identityKeys.some(ik => k.toLowerCase().includes(ik)) && 
      !contactKeys.some(ck => k.toLowerCase().includes(ck)) && 
      !locationKeys.some(lk => k.toLowerCase().includes(lk))
    );

    const RecursiveRenderer = ({ data }: { data: any }): JSX.Element => {
      if (data === null || data === undefined) return <span className="text-muted-foreground/40 italic text-[11px] uppercase tracking-widest">Not Indexed</span>;
      
      if (typeof data !== 'object') {
         const valStr = String(data);
         const isTechnical = /^[A-Z0-9-+\s]{5,}$/.test(valStr.toUpperCase()) || valStr.includes('@');
         return (
           <span className={`text-[14px] md:text-[15px] font-bold leading-tight block ${isTechnical ? 'font-mono text-primary animate-pulse-slow' : 'text-primary'}`}>
             {valStr}
           </span>
         );
      }
      
      if (Array.isArray(data)) {
        // Detect if it's an array of short strings/chars and join them
        const isShortArray = data.every(i => typeof i === 'string' && i.length <= 3);
        if (isShortArray && data.length > 0) {
           return <span className="text-[14px] md:text-[15px] font-bold text-primary tracking-wide">{data.join('')}</span>;
        }

        return (
          <div className="flex flex-col gap-4 w-full mt-2 border-l-2 border-primary/20 pl-4 py-1">
            {data.map((item, idx) => (
              <div key={idx} className="relative">
                <RecursiveRenderer data={item} />
              </div>
            ))}
          </div>
        );
      }
      
      return (
        <div className="grid grid-cols-1 gap-y-6 w-full mt-2">
          {Object.entries(data).map(([k, v]) => (
             <div key={k} className="flex flex-col gap-1.5 min-w-0">
               <span className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.2em]">{k.replace(/_/g, ' ')}</span>
               <div className="w-full">
                 <RecursiveRenderer data={v} />
               </div>
             </div>
          ))}
        </div>
      );
    };
    const DossierGroup = ({ title, icon: Icon, items, delay }: { title: string, icon: any, items: [string, any][], delay: string }) => {
      if (items.length === 0) return null;

      // Clean, Unified Pillar Layout matching the User's Sketch
      return (
        <div 
          className="bg-[#0a0a0a]/60 rounded-xl p-8 md:p-10 space-y-8 shadow-2xl relative border border-white/5 h-full"
          style={{ animationDelay: delay }}
        >
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-white/5 opacity-80">
            <div className="p-2 rounded-lg bg-primary/10">
                <Icon className="w-4 h-4 text-primary" />
            </div>
            <span className="text-[11px] font-black uppercase tracking-[0.3em] text-white/90">{title}</span>
          </div>

          <div className="grid grid-cols-1 gap-y-10">
            {items.map(([key, val]) => (
              <div key={key} className="flex flex-col gap-2 min-w-0">
                <span className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.2em]">{key.replace(/_/g, ' ')}</span>
                <div className="w-full">
                   {typeof val === 'object' ? <RecursiveRenderer data={val} /> : <span className={`text-[14px] md:text-[15px] font-bold leading-tight break-words inline-block text-primary`}>{String(val || 'Not Available')}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    };

    return (
      <div className="relative p-1 md:p-2">
        <div className="absolute inset-0 scanline-active opacity-10 pointer-events-none" />
        
        {/* TWIN PILLAR LAYOUT (Left: Identity/Location, Right: Contact/Intelligence) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">
            {/* Left Pillar */}
            <div className="space-y-6 md:space-y-8">
              <DossierGroup title="Identity Profile" icon={Fingerprint} items={identity} delay="0ms" />
              <DossierGroup title="Geospatial Data" icon={MapPin} items={location} delay="100ms" />
            </div>

            {/* Right Pillar */}
            <div className="space-y-6 md:space-y-8">
              <DossierGroup title="Contact Vectors" icon={Phone} items={contact} delay="200ms" />
              <DossierGroup title="Extracted Intelligence" icon={Database} items={others} delay="300ms" />
            </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 md:space-y-6 w-full max-w-6xl mx-auto px-2 md:px-4 py-4 md:py-8">
      {/* Friend's sleek shell header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 w-full md:w-auto">
          <button onClick={() => navigate(-1)} className="flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-[9px] md:text-[10px] font-bold text-muted-foreground hover:text-primary transition-all uppercase tracking-widest mb-4 group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1" /> Back to Intelligence Hub
          </button>
          <h1 className="text-xl md:text-3xl font-black text-white tracking-tight leading-none uppercase">{resolvedAction}</h1>
          <p className="text-[9px] md:text-[10px] text-muted-foreground font-bold tracking-[0.3em] uppercase opacity-60">Handshake Terminal // {moduleId?.toUpperCase()}</p>
        </div>
        <div className="flex items-center gap-2 md:gap-3 bg-black/40 border border-white/5 p-2 rounded-2xl backdrop-blur-md shadow-xl w-full md:w-auto justify-around md:justify-start">
           <div className="px-2 md:px-3 border-r border-white/10">
              <span className="block text-[7px] md:text-[8px] font-black text-muted-foreground uppercase opacity-50">Authorized Credits</span>
              <span className="text-xs md:text-sm font-black text-primary">{userBalance}</span>
           </div>
           <div className="px-2 md:px-3">
              <span className="block text-[7px] md:text-[8px] font-black text-muted-foreground uppercase opacity-50">Query Cost</span>
              <span className="text-xs md:text-sm font-black text-amber-500">{actionCost}</span>
           </div>
        </div>
      </div>

      {!result ? (
        <div className="bg-[#0a0a0f] rounded-3xl p-5 md:p-8 border border-white/5 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-primary/20 group-focus-within:bg-primary transition-all" />
          <form onSubmit={handleLaunch} className="space-y-4 md:space-y-6">
            <div className="space-y-2">
              <label htmlFor="target-input" className="text-[9px] md:text-[10px] font-black text-white uppercase tracking-widest flex items-center gap-2">
                <ShieldCheck className="w-3 h-3 text-primary" /> Target Verification Signature
              </label>
              <div className="relative group/input">
                <Search className="absolute left-4 md:left-5 top-1/2 -translate-y-1/2 w-4 md:w-5 h-4 md:h-5 text-muted-foreground group-focus-within/input:text-primary transition-colors" />
                <input 
                  id="target-input"
                  name="target"
                  value={query} 
                  onChange={(e) => setQuery(e.target.value)} 
                  placeholder="Insert Phone, ID, Email or Vehicle ID..." 
                  className="w-full bg-black/60 rounded-2xl pl-12 md:pl-14 pr-5 md:pr-6 py-4 md:py-5 text-base font-medium text-white outline-none border border-white/5 focus:border-primary/40 focus:ring-1 focus:ring-primary/10 transition-all placeholder:text-xs md:placeholder:text-sm" 
                  autoFocus
                  required 
                />
              </div>
            </div>

            {level >= 2 && (
               <div className="space-y-2">
                 <label htmlFor="case-ref" className="text-[9px] md:text-[10px] font-black text-muted-foreground uppercase tracking-widest">Auth Case File <span className="text-primary/40">(Optional)</span></label>
                 <input 
                   id="case-ref"
                   name="case_ref"
                   value={caseId} 
                   onChange={(e) => setCaseId(e.target.value)} 
                   placeholder="CASE-REF-2025-XXX" 
                   className="w-full bg-black/40 rounded-2xl px-4 md:px-5 py-3 md:py-4 text-base md:text-xs text-white outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" 
                 />
               </div>
            )}

            {errorDisplay && (
              <div className="space-y-3 md:space-y-4">
                <div className="p-4 md:p-5 bg-red-500/10 border border-red-500/20 rounded-2xl flex flex-col gap-1">
                  <h5 className="text-[9px] md:text-[10px] font-black text-red-500 uppercase tracking-widest">{errorDisplay.title}</h5>
                  <p className="text-[10px] md:text-xs text-red-200/70 font-bold leading-relaxed">{errorDisplay.msg}</p>
                </div>
                <button 
                  type="button"
                  onClick={() => navigate(-1)}
                  className="w-full py-3 md:py-4 rounded-2xl bg-white/[0.02] border border-white/5 text-[9px] md:text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-white transition-all flex items-center justify-center gap-2"
                >
                  <ArrowLeft size={14} /> Return to Intelligence Hub
                </button>
              </div>
            )}

            <button 
              type="submit" 
              disabled={loading} 
              className="w-full bg-primary hover:bg-primary/90 text-black px-6 md:px-8 py-4 md:py-5 rounded-2xl font-black text-[10px] md:text-xs tracking-[0.2em] uppercase transition-all shadow-lg flex items-center justify-center gap-3 md:gap-4 active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                 <><Loader2 className="w-4 md:w-5 h-4 md:h-5 animate-spin" /><span>Intercepting...</span></>
              ) : (
                <><Zap size={16} /><span>Execute Handshake</span></>
              )}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-4 md:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-[#050505] rounded-3xl border border-white/5 shadow-2xl overflow-hidden p-8 md:p-10">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-10">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-primary" />
                  <span className="text-lg md:text-xl font-bold text-white tracking-widest uppercase">Intelligence Dossier Extracted</span>
                </div>
                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-[0.3em]">Reference Target: {query}</p>
              </div>
              <div className="px-4 py-1.5 rounded-full bg-green-500/10 border border-green-500/20 flex items-center gap-2">
                 <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                 <span className="text-[10px] text-green-400 font-bold uppercase tracking-widest">NEURAL_LINK_NOMINAL</span>
              </div>
            </div>

            <div className="pb-10">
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

          <div className="flex flex-col md:flex-row gap-4">
            <button onClick={() => setResult(null)} className="w-full md:flex-1 bg-white/[0.03] border border-white/5 py-4 md:py-5 rounded-2xl text-[10px] font-black text-muted-foreground hover:text-white transition-all uppercase tracking-widest min-h-[48px]">
              Start New Query
            </button>
            {level >= 2 && (
              <button 
                onClick={exportToPDF}
                className="w-full md:flex-1 bg-primary text-black py-4 md:py-5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-primary/80 transition-all shadow-[0_0_20px_rgba(var(--primary),0.3)] active:scale-[0.98] min-h-[48px]"
              >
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
