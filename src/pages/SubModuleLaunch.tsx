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

  const exportToPDF = () => {
    if (!result?.data) return;
    const resultData = result.data;
    
    // Create a clean printable HTML page with the result data
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    const fields = Object.entries(resultData)
      .filter(([key]) => !['BUY_API', 'SUPPORT', 'status', 'success', 'message'].includes(key.toUpperCase()))
      .map(([key, value]) => `
        <div style="
          margin-bottom: 16px;
          padding: 12px 16px;
          border: 1px solid #00ffb4;
          border-radius: 8px;
          background: #0a0f0a;
        ">
          <div style="
            color: #00ffb4;
            font-size: 10px;
            letter-spacing: 2px;
            font-weight: 600;
            margin-bottom: 4px;
            font-family: monospace;
          ">${key.toUpperCase()}</div>
          <div style="
            color: #ffffff;
            font-size: 14px;
            font-family: monospace;
          ">${typeof value === 'object' ? JSON.stringify(value, null, 2) : (String(value) || 'N/A')}</div>
        </div>
      `).join('')

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Intelligence Dossier - ${resultData.mobile || resultData.name || 'TARGET'}</title>
        <style>
          body {
            background: #050a05;
            color: #ffffff;
            font-family: 'Courier New', monospace;
            padding: 40px;
            margin: 0;
          }
          .header {
            border-bottom: 2px solid #00ffb4;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .title {
            color: #00ffb4;
            font-size: 24px;
            font-weight: 700;
            letter-spacing: 4px;
            margin: 0;
          }
          .subtitle {
            color: rgba(255,255,255,0.5);
            font-size: 11px;
            letter-spacing: 2px;
            margin-top: 6px;
          }
          .timestamp {
            color: rgba(0,255,180,0.6);
            font-size: 10px;
            margin-top: 4px;
          }
          .footer {
            margin-top: 40px;
            padding-top: 16px;
            border-top: 1px solid rgba(0,255,180,0.3);
            color: rgba(0,255,180,0.4);
            font-size: 9px;
            letter-spacing: 2px;
            text-align: center;
          }
          @media print {
            body { background: #fff !important; color: #000 !important; }
            .header { border-bottom: 2px solid #000; }
            .title { color: #000 !important; }
            .subtitle, .timestamp, .footer { color: #555 !important; }
            div[style*="background: #0a0f0a"] { background: #f5f5f5 !important; border: 1px solid #000 !important; }
            div[style*="color: #00ffb4"] { color: #000 !important; }
            div[style*="color: #ffffff"] { color: #111 !important; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <p class="title">⚡ INTELLIGENCE DOSSIER</p>
          <p class="subtitle">CYBER CHITRAGUPTA // NEURAL METADATA EXTRACT</p>
          <p class="timestamp">
            GENERATED: ${new Date().toLocaleString()} | 
            TARGET: ${resultData.mobile || query || 'UNKNOWN'}
          </p>
        </div>
        
        ${fields}
        
        <div class="footer">
          INTEL VERIFIED • CYBER CHITRAGUPTA • CONFIDENTIAL
        </div>
      </body>
      </html>
    `)
    
    printWindow.document.close();
    
    // Auto trigger print dialog (save as PDF)
    setTimeout(() => {
      printWindow.print();
    }, 800);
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

      const proxyData = await response.json();
      const latency = Date.now() - startTime;

      if (proxyData.noData) {
        setErrorDisplay({ title: "🔍 NO DATA FOUND", msg: "No intelligence found for this target. Credits not charged." });
        setLoading(false);
        return;
      }

      if (!response.ok) {
        throw new Error(proxyData.error || `Intelligence Node returned HTTP ${response.status}`);
      }

      const executionDataRaw = proxyData.data;

      // 4. Data Extraction & Intelligence Unpacking (Recursive)
      let executionData = executionDataRaw;
      const WRAPPERS = ['intel', 'data', 'result', 'records', 'details'];
      
      // Multi-layer unpacking loop
      let unpacking = true;
      let depth = 0;
      while (unpacking && depth < 5) {
        depth++;
        unpacking = false;
        if (typeof executionData === 'object' && executionData !== null) {
          for (const wrapper of WRAPPERS) {
            if (executionData[wrapper]) {
              executionData = executionData[wrapper];
              unpacking = true;
              break;
            }
          }
          // Handle arrays (take first record)
          if (Array.isArray(executionData)) {
            executionData = executionData[0] || {};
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
        // Clean out standard meta fields if present to avoid clutter
        const { success, message, code, status, ...meat } = executionData;
        finalDossier = Object.keys(meat).length > 0 ? meat : executionData;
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
    
    const identityKeys = ['name', 'father_name', 'id_number', 'pan', 'aadhar', 'dob', 'gender', 'first_name', 'last_name', 'age', 'id', 'id_type', 'uid', 'identification', 'profile_name'];
    const contactKeys = ['mobile', 'alt_mobile', 'email', 'phone', 'telephone', 'gsm', 'contact', 'whatsapp', 'phone_number', 'contact_number', 'secondary_contact'];
    const locationKeys = ['address', 'circle', 'state', 'city', 'pincode', 'location', 'district', 'area', 'town', 'coordinates', 'lat', 'lng', 'geo', 'village', 'address_line'];
    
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
           <span className={`text-[13px] font-bold leading-relaxed break-all block ${isTechnical ? 'font-mono text-primary animate-pulse-slow' : 'text-foreground/90'}`}>
             {valStr}
           </span>
         );
      }
      
      if (Array.isArray(data)) {
        return (
          <div className="flex flex-col gap-4 w-full mt-3 border-l-2 border-primary/20 pl-4 py-2 bg-primary/[0.02] rounded-r-xl">
            {data.map((item, idx) => (
              <div key={idx} className="relative group/array-item">
                <div className="absolute -left-[22px] top-2 w-2 h-2 rounded-full bg-primary/40 group-hover/array-item:scale-125 transition-transform" />
                <RecursiveRenderer data={item} />
              </div>
            ))}
          </div>
        );
      }
      
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 w-full mt-2">
          {Object.entries(data).map(([k, v]) => (
             <div key={k} className="flex flex-col gap-0.5 p-2 rounded-lg hover:bg-white/[0.03] transition-colors border border-transparent hover:border-white/5 group/field">
               <span className="text-[9px] text-primary/60 uppercase font-black tracking-[0.2em] group-hover/field:text-primary transition-colors">{k.replace(/_/g, ' ')}</span>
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

      // Specialized Redesign for NEURAL METADATA
      if (title.toUpperCase().includes('NEURAL')) {
        return (
          <div 
            className="col-span-1 md:col-span-2 bg-[#0a0a0f] border border-[#00ffb426] rounded-[16px] shadow-[0_0_40px_rgba(0,255,180,0.05)] p-6 space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-700 select-none"
            style={{ animationDelay: delay }}
          >
            {/* Header Section */}
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#00ffb41a]">
              <div className="flex items-center gap-3">
                <Icon className="w-4 h-4 text-[#00ffb4]" />
                <span className="text-[11px] font-bold uppercase tracking-[3px] text-white underline-offset-4 decoration-[#00ffb444]">NEURAL METADATA</span>
              </div>
              <div className="flex items-center gap-3">
                 <div className="px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 flex items-center gap-1.5">
                   <div className="w-1 h-1 rounded-full bg-green-500 animate-pulse" />
                   <span className="text-[8px] text-green-500 font-black tracking-widest uppercase">1 RECORD FOUND</span>
                 </div>
                 <div className="px-2.5 py-1 rounded-full bg-[#00ffb41a] border border-[#00ffb4] text-[#00ffb4] text-[10px] font-bold uppercase tracking-wider shadow-[0_0_10px_#00ffb433]">
                    SEGMENT_NEURAL
                 </div>
              </div>
            </div>

            {/* Neural Grid Layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-[10px]">
              {items.map(([key, val]) => {
                const label = key.toUpperCase();
                const isMobile = label.includes('MOBILE') || label === 'ALT' || label === 'PHONE';
                const isName = label.includes('NAME');
                const isEmail = label.includes('EMAIL');
                const isAddress = label.includes('ADDRESS') || label.includes('LOCATION');
                const isTechnical = /^[A-Z0-9-+\s]{5,}$/.test(String(val).toUpperCase());

                return (
                  <div 
                    key={key} 
                    className={`bg-white/[0.03] border border-[#00ffb414] rounded-[10px] p-[14px_16px] transition-all duration-300 hover:border-[#00ffb466] hover:shadow-[0_0_20px_rgba(0,255,180,0.1)] group/neural-field ${isAddress ? 'md:col-span-2' : ''}`}
                  >
                    <div className="text-[#00ffb499] text-[9px] font-semibold tracking-[2px] uppercase mb-[6px] flex items-center justify-between">
                      {label}
                      {isTechnical && <div className="w-1 h-1 bg-[#00ffb444] rounded-full group-hover/neural-field:bg-[#00ffb4]" />}
                    </div>
                    <div className="flex items-center gap-2">
                       {isEmail && <Mail size={12} className="text-[#00ffb499]" />}
                       <div className={`leading-tight break-all ${isMobile ? 'text-[#00ffb4] text-[16px] font-bold' : isName ? 'text-white text-[15px] font-semibold tracking-wide' : 'text-white text-[14px] font-medium opacity-90'}`}>
                         {typeof val === 'object' ? <RecursiveRenderer data={val} /> : String(val || 'N/A')}
                       </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Footer Section */}
            <div className="pt-4 border-t border-[#00ffb41a] flex flex-col items-center">
               <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#00ffb4] animate-pulse shadow-[0_0_8px_#00ffb4]" />
                  <span className="text-[9px] uppercase font-bold tracking-[3px] text-[#00ffb44d]">INTEL VERIFIED • SEGMENT_NEURAL</span>
               </div>
            </div>
          </div>
        );
      }

      // Fallback for non-neural groups
      return (
        <div 
          className="tech-border tech-border-tl tech-border-tr tech-border-bl tech-border-br bg-black/40 backdrop-blur-md rounded-2xl p-6 space-y-5 shadow-2xl relative overflow-hidden group/dossier animate-in fade-in slide-in-from-right-4 duration-700 fill-mode-both"
          style={{ animationDelay: delay }}
        >
          <div className="absolute inset-0 grid-pattern opacity-10 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover/dossier:opacity-100 transition-opacity duration-500" />
          
          <div className="flex items-center justify-between gap-2 mb-2 pb-3 border-b border-primary/10 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Icon className="w-4 h-4 text-primary" />
              </div>
              <span className="text-[11px] font-black uppercase tracking-[0.3em] text-white/90">{title}</span>
            </div>
            <div className="text-[8px] font-mono text-primary/40 animate-pulse">SEGMENT_{title.split(' ')[0].toUpperCase()}</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 relative z-10">
            {items.map(([key, val]) => (
              <div key={key} className="flex flex-col gap-1 group/item">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-3 bg-primary/30 group-hover/item:bg-primary group-hover/item:h-4 transition-all duration-300" />
                  <span className="text-[9px] text-muted-foreground uppercase font-black tracking-[0.2em] group-hover/item:text-foreground transition-colors">{key.replace(/_/g, ' ')}</span>
                </div>
                <div className="w-full pl-3">
                   {typeof val === 'object' ? <RecursiveRenderer data={val} /> : <span className={`text-[14px] font-bold leading-relaxed break-all block ${/^[A-Z0-9-+\s]{5,}$/.test(String(val).toUpperCase()) ? 'font-mono text-primary' : 'text-foreground/90'}`}>{String(val || 'N/A')}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    };

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8 relative p-1 md:p-2">
        {/* The Scanning line effect container */}
        <div className="absolute inset-0 scanline-active opacity-10 pointer-events-none" />
        
        <DossierGroup title="Identity Profile" icon={Fingerprint} items={identity} delay="0ms" />
        <DossierGroup title="Contact Vectors" icon={Phone} items={contact} delay="100ms" />
        <DossierGroup title="Geospatial Data" icon={MapPin} items={location} delay="200ms" />
        <DossierGroup title="Extended Intelligence" icon={Database} items={others} delay="300ms" />
      </div>
    );
  };

  return (
    <div className="space-y-4 md:space-y-6 w-full max-w-4xl mx-auto px-2 md:px-4 py-4 md:py-8">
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
              <label className="text-[9px] md:text-[10px] font-black text-white uppercase tracking-widest flex items-center gap-2">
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
                 <label className="text-[9px] md:text-[10px] font-black text-muted-foreground uppercase tracking-widest">Auth Case File <span className="text-primary/40">(Optional)</span></label>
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
          <div className="bg-[#0a0a0f] rounded-3xl border border-white/5 shadow-2xl overflow-hidden">
            <div className="bg-primary/5 px-4 md:px-8 py-4 md:py-5 border-b border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 md:gap-0">
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <Globe className="w-3 md:w-4 h-3 md:h-4 text-primary animate-pulse" />
                  <span className="text-xs md:text-sm font-black text-white tracking-widest uppercase">Intelligence Dossier Extracted</span>
                </div>
                <span className="text-[8px] md:text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-0.5">Reference Target: {query}</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20">
                 <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                 <span className="text-[8px] md:text-[9px] text-green-500 font-black uppercase tracking-widest font-mono">NEURAL_LINK_NOMINAL</span>
              </div>
            </div>

            <div className="p-3 md:p-6">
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
