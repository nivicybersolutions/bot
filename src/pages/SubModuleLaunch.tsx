import { useState, useMemo, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { 
  Search, ArrowLeft, Loader2, User, Phone, Mail, MapPin, 
  Fingerprint, ShieldCheck, Database, Zap, Globe, Cpu, ShieldAlert,
  ExternalLink
} from "lucide-react";
import { moduleEndpoints, moduleCosts } from "@/config/api-registry";
import { toast } from "sonner";
import logo from "@/assets/logo.png";
import { generatePDF } from "@/lib/generatePDF";

import { supabase } from "@/lib/supabase";
import { getHardwareId } from "@/lib/device";
import { ButtonLoader } from "@/components/ui/CyberLoader";

const SubModuleLaunch = () => {
  const { category, moduleId } = useParams();
  const navigate = useNavigate();
  const { user, profile, refreshProfile, optimisticUpdateCredits, session } = useAuth();
  const level = profile?.level ?? 1;
  const userBalance = profile?.credits ?? 100;

  const [query, setQuery] = useState("");
  const [caseId, setCaseId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [activeRecordIndex, setActiveRecordIndex] = useState(0);
  const [errorDisplay, setErrorDisplay] = useState<{title: string, msg: string} | null>(null);
  const [base64Logo, setBase64Logo] = useState<string | null>(null);

  // Safety ref: prevents infinite loading when Supabase hangs after tab inactivity
  const loadingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track loading state in a ref so the visibilitychange handler always sees the latest value
  const isLoadingRef = useRef(false);

  // ⚡ TAB VISIBILITY OPTIMIZATION: Removed aggressive reset. 
  // Instead of aborting the connection, we allow it to finish or timeout naturally.
  // This prevents the "dynamic info stuck in loading" when switching tabs.
  useEffect(() => {
    // Tab visibility handling is now handled by standard fetch timeouts and retry logic.
  }, []);

  // Convert logo to base64 for PDF generation to avoid CORS/loading issues
  useMemo(() => {
    const convertLogo = async () => {
      try {
        const response = await fetch(logo);
        const blob = await response.blob();
        const reader = new FileReader();
        reader.onloadend = () => setBase64Logo(reader.result as string);
        reader.readAsDataURL(blob);
      } catch (e) {
        console.warn("Logo conversion failed for PDF export:", e);
      }
    };
    convertLogo();
  }, []);

  const exportToPDF = async () => {
    if (!result?.data || !profile) return;
    
    toast.info("Transmitting Intelligence Dossier...");
    
    try {
      await generatePDF({
        result: result.data,
        query: result.query,
        module: result.category,
        subModule: resolvedAction,
        user: {
          ...profile,
          email: profile?.email ?? user?.email ?? 'UNKNOWN'
        },
        logoBase64: base64Logo || ''
      });
      toast.success("Dossier Transmission Complete");
    } catch (err) {
      console.error("PDF Export Fault:", err);
      toast.error("Handshake Export Failed: System Mismatch");
    }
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
          .or(`id.eq."${moduleId}",id.ilike."%${moduleId}%",name.ilike."%${moduleId.replace(/[_-]/g, ' ')}%"`)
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
    if (dbSubModule) return dbSubModule.name || dbSubModule.id;

    const allActionNames = Object.values(moduleEndpoints).flat();
    const normalizedId = moduleId?.toLowerCase().replace(/[_-]/g, ' ') || "";
    
    return allActionNames.find(name => {
      const normalizedName = name.toLowerCase();
      return normalizedName.includes(normalizedId) || normalizedId.includes(normalizedName);
    }) || moduleId?.replace(/[_-]/g, ' ').toUpperCase() || 'Unknown Action';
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
    isLoadingRef.current = true; // Keep ref in sync for visibilitychange handler
    setErrorDisplay(null);
    setActiveRecordIndex(0);

    // 🛡️ SAFETY TIMEOUT: If Supabase queries hang after tab inactivity,
    // this ensures loading never stays stuck forever.
    if (loadingTimeoutRef.current) clearTimeout(loadingTimeoutRef.current);
    loadingTimeoutRef.current = setTimeout(() => {
      setLoading(false);
      setErrorDisplay({
        title: "⌛ SESSION INTERRUPTED",
        msg: "The connection stalled — likely due to tab inactivity. Please try again."
      });
      loadingTimeoutRef.current = null;
    }, 45000);

    const searchAction = String(resolvedAction).trim();

    // 🔒 SESSION GUARD: Verify the Supabase session is alive before querying.
    // When a tab returns from background, Supabase fires SIGNED_OUT → SIGNED_IN.
    // Queries made during this window get queued internally and may never resolve.
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        // Session is gone (mid-refresh or expired). Abort and let user retry.
        setLoading(false);
        isLoadingRef.current = false;
        if (loadingTimeoutRef.current) { clearTimeout(loadingTimeoutRef.current); loadingTimeoutRef.current = null; }
        setErrorDisplay({
          title: "🔒 SESSION REFRESHING",
          msg: "Your session is reconnecting. Please wait 2 seconds and try again."
        });
        return;
      }
    } catch (_) {
      // getSession failed — proceed anyway, the main try/catch will handle it
    }

    // Balance Check logic
    if (userBalance < actionCost) {
      setErrorDisplay({ title: "💳 INSUFFICIENT CREDITS", msg: `This query costs ${actionCost} credits. Please top up.` });
      setLoading(false);
      return;
    }

    try {
      // 1. Map URL Category to Admin Display Name
      let categoryDisplayName = "";
      if (dbSubModule?.module_id) {
         const { data: parentMod } = await supabase.from('modules').select('label').eq('id', dbSubModule.module_id).maybeSingle();
         if (parentMod) categoryDisplayName = parentMod.label;
      }
      
      if (!categoryDisplayName) {
        const categoryMap: Record<string, string> = {
          "phone-intel": "PHONE INTELLIGENCE",
          "vehicle-intel": "VEHICLE INTELLIGENCE",
          "email-intel": "EMAIL INTELLIGENCE",
          "corporate-intel": "CORPORATE INTELLIGENCE",
          "intel-modules": "INTEL MODULES",
          "standalone": "STANDALONE",
          "admin-only": "ADMIN ONLY"
        };
        categoryDisplayName = categoryMap[category || ""] || (category || "").replace(/-/g, ' ').toUpperCase();
      }

      // 2. Resolve Secure Node configuration from Supabase
      // 🛡️ AGGRESSIVE RESOLUTION ENGINE
      const normalizedSearchAction = searchAction.replace(/[_-]/g, ' ').trim();
      const shortCategory = categoryDisplayName.replace(/ INTELLIGENCE$/, '').trim();

      // Attempt 1: Strict ilike with normalization
      let { data: node, error: nodeErr } = await supabase
        .from('api_nodes')
        .select('id, name, module')
        .eq('status', 'CONNECTED')
        .ilike('module', `%${shortCategory}%`)
        .ilike('action', `%${normalizedSearchAction}%`)
        .maybeSingle();

      // Attempt 2: Flexible Fuzzy match (Scan all connected nodes)
      if (!node) {
        console.log("[LAUNCH] Strict match failed, scanning all connected nodes...");
        const { data: allNodes } = await supabase
          .from('api_nodes')
          .select('id, name, module, action')
          .eq('status', 'CONNECTED');
        
        if (allNodes) {
          node = allNodes.find(n => {
            const nAct = (n.action || "").toUpperCase().replace(/[_-]/g, ' ');
            const sAct = normalizedSearchAction.toUpperCase();
            const nMod = (n.module || "").toUpperCase();
            const sMod = categoryDisplayName.toUpperCase();

            // Match if action matches partially OR if the sub-module name is contained
            return (nAct.includes(sAct) || sAct.includes(nAct)) && (sMod.includes(nMod) || nMod.includes(sMod));
          });
        }
      }

      if (nodeErr || !node?.id) {
        const errorMsg = nodeErr ? `Node Resolution Error: ${nodeErr.message}` : `No active node found for "${searchAction}" in sector "${categoryDisplayName}". Please ensure your node action matches your sub-module name exactly.`;
        throw new Error(errorMsg);
      }

      // 3. Execution Handshake via Secure Proxy
      const startTime = Date.now();
      const deviceId = await getHardwareId();
      
      let response: Response | null = null;
      let handshakeAttempts = 0;
      const maxHandshakeAttempts = 2;

      while (handshakeAttempts < maxHandshakeAttempts) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 20000); // 20s — fail fast, don't hang

          response = await fetch('/api/execute', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
            },
            body: JSON.stringify({ 
              nodeId: node.id, 
              input: query.trim(),
              userId: profile?.id,
              caseId: caseId || null,
              deviceId
            }),
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          
          if (response.ok || response.status !== 502) break;
          throw new Error(`HTTP ${response.status}`);
        } catch (err: any) {
          handshakeAttempts++;
          console.warn(`[LAUNCH] Handshake attempt ${handshakeAttempts} failed:`, err.message);
          if (handshakeAttempts >= maxHandshakeAttempts) throw err;
          await new Promise(r => setTimeout(r, 1500));
        }
      }

      if (!response) throw new Error("Handshake connection failed.");
      const responseText = await response.text();
      let proxyData: any;
      try {
        proxyData = JSON.parse(responseText);
      } catch (e) {
        console.error("Proxy Parse Error:", responseText);
        throw new Error(`INTELLIGENCE_NODE_FAULT: The server returned an invalid response. Status: ${response.status}`);
      }

      const latency = proxyData.latency || (Date.now() - startTime);

      if (proxyData.noData) {
        setErrorDisplay({ title: "🔍 NO DATA BREACH FOUND", msg: "No intelligence found for this target. Credits not charged." });
        setLoading(false);
        return;
      }
      if (!response.ok) {
        const errorText = proxyData.error || proxyData.details || `Intelligence Node returned HTTP ${response.status}`;
        if (response.status === 502) {
          throw new Error("Node Handshake Failed: HTTP 502 (Bad Gateway). The external intelligence API endpoint is currently unreachable or timed out.");
        }
        throw new Error(errorText);
      }

      const executionDataRaw = proxyData.data;

      // 4. Data Extraction & Intelligence Unpacking (Recursive)
      let executionData = executionDataRaw;
      const WRAPPERS = ['intel', 'data', 'result', 'results', 'records', 'details', 'item', 'info', 'payload'];
      const META_KEYS_SET = new Set([
        'success', 'message', 'code', 'status', 'powered_by', 'poweredby', 'service', 
        'owner', 'support', 'credits', 'timestamp', 'latency', 'api_status', 'powered',
        'api developer', 'api_developer', 'developer', 'source_info', 'provider'
      ]);
      
      // NEW: Explicit Failure Detection for Node-Level Errors
      if (executionData && (executionData.status === 'failed' || executionData.status === 'error' || executionData.success === false || executionData.error === true)) {
        throw new Error(executionData.message || "No data breach found for this target.");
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
              const otherKeys = Object.keys(executionData).filter(k => k !== wrapper && !META_KEYS_SET.has(k.toLowerCase()));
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
          "Extracted Intelligence": executionData || "No data breach found for this target."
        };
      } else {
        // Final scrub of any remaining meta fields at the current level
        const meat: any = {};
        Object.entries(executionData).forEach(([k, v]) => {
          const key = k.toLowerCase();
          const isMeta = META_KEYS_SET.has(key);
          if (!isMeta) meat[k] = v;
        });
        
        // If we ONLY have meta keys after scrubbing, it means there's no real data
        if (Object.keys(meat).length === 0) {
           throw new Error("No data breach found for this target.");
        }
        
        finalDossier = meat;
      }

      if (proxyData.warning) {
        toast.warning("CREDIT SYNC WARNING: " + proxyData.warning);
      }
      toast.success("Intelligence Retrieved via Direct Vector");

        const creditsCharged = proxyData.creditsCharged ?? actionCost;
        setResult({
          status: "success",
          query: query.trim(),
          module: moduleId,
          category: categoryDisplayName,
          caseId: caseId || null,
          data: finalDossier,
          creditsUsed: creditsCharged,
          latency: latency,
          timestamp: new Date().toISOString(),
        });

        // LIVE FEEDBACK: Optimistically update credits for "WOW" effect
        if (creditsCharged > 0 && profile) {
          const newBalance = profile.credits - creditsCharged;
          optimisticUpdateCredits(newBalance);
          toast.success(`DEDUCTION COMPLETE: ${creditsCharged} CC`, {
            description: `Intelligence Handshake successful. New Balance: ${newBalance.toLocaleString()} CC`,
          });
        }

        // Secondary Sync: Refresh full profile from DB to ensure consistency
        try {
          await refreshProfile();
        } catch (e) {
          console.warn("Handshake profile refresh fault:", e);
        }
    } catch (err: any) {
      console.error("[SEARCH_FAULT] Handshake aborted:", err);
      const isTimeout = err.name === 'AbortError';
      setErrorDisplay({ 
        title: isTimeout ? "⌛ CONNECTION TIMEOUT" : "🔴 HANDSHAKE ABORTED", 
        msg: isTimeout 
          ? "The intelligence node is taking too long to respond. Sector congested. Try again later." 
          : (err.message || "No intelligence records matched this target in the current sector.")
      });
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
      // Clear the safety timeout since the request completed (success or error)
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
        loadingTimeoutRef.current = null;
      }
    }
  };

  // Cleanup safety timeout if component unmounts mid-request
  useEffect(() => {
    return () => {
      if (loadingTimeoutRef.current) clearTimeout(loadingTimeoutRef.current);
    };
  }, []);

  const renderDossier = () => {
    if (!result?.data) return null;
    
    // Normalize to an array of records
    const records = Array.isArray(result.data) ? result.data : [result.data];
    if (records.length === 0) return null;
    
    const activeIndex = activeRecordIndex >= records.length ? 0 : activeRecordIndex;
    const data = records[activeIndex];

    const cleanKeyName = (keyName: string) => {
      // 1. Remove initial array noise like RESULT[0], [0], RESULT
      let clean = keyName.replace(/^(RESULT\[\d+\]|\[\d+\]|RESULT)\s*-\s*/i, '');
      // 2. Remove numeric prefixes like "0 - ", "1 - ", "0-", "1-"
      clean = clean.replace(/^\d+\s*-\s*/, '');
      return clean.replace(/_/g, ' ');
    };
    
    const identityKeys = ['name', 'full_name', 'father_name', 'father', 'id_number', 'pan', 'aadhar', 'dob', 'gender', 'first_name', 'last_name', 'age', 'id', 'id_type', 'uid', 'identification', 'profile_name', 'mother_name', 'marital_status', 'religion', 'category', 'blood_group', 'epic', 'voter', 'fname', 'mname', 'lname'];
    const contactKeys = ['mobile', 'alt_mobile', 'alt', 'email', 'phone', 'telephone', 'gsm', 'contact', 'whatsapp', 'phone_number', 'contact_number', 'secondary_contact', 'fax', 'social', 'telegram', 'signal', 'carrier', 'circle', 'operator'];
    const locationKeys = ['address', 'residence', 'circle', 'state', 'city', 'pincode', 'location', 'district', 'area', 'town', 'coordinates', 'lat', 'lng', 'geo', 'village', 'address_line', 'landmark', 'country', 'region', 'zone', 'sub_district', 'street', 'locality'];
    
    // Improved Classification Heuristic (Ensures mutual exclusivity)
    const identity: [string, any][] = [];
    const contact: [string, any][] = [];
    const location: [string, any][] = [];
    const others: [string, any][] = [];

    Object.entries(data).forEach(([k, v]) => {
      const key = k.toLowerCase();
      if (key === 'links' || key === 'self') return; // Skip API links
      if (identityKeys.some(ik => key === ik || key.includes(ik))) {
        identity.push([k, v]);
      } else if (contactKeys.some(ck => key === ck || key.includes(ck))) {
        contact.push([k, v]);
      } else if (locationKeys.some(lk => key === lk || key.includes(lk))) {
        location.push([k, v]);
      } else {
        others.push([k, v]);
      }
    });

    const RecursiveRenderer = ({ data, keyName = "" }: { data: any, keyName?: string }): JSX.Element => {
      if (data === null || data === undefined) return <span className="text-muted-foreground/40 italic text-[11px] uppercase tracking-widest">Not Indexed</span>;
      
      if (typeof data !== 'object') {
         const valStr = String(data);
         const num = Number(valStr);
         
         const isDateKey = (kName: string): boolean => {
           const k = kName.toLowerCase();
           return k.includes('date') || k.includes('time') || k.includes('timestamp') || k.includes('epoch') || k.endsWith('_at') || k.includes('created') || k.includes('expires') || k.includes('modified') || k.includes('updated');
         };
         
         const isTimestamp = !isNaN(num) && isDateKey(keyName) && (
           (num > 800000000 && num < 2200000000) || 
           (num > 800000000000 && num < 2200000000000)
         );
         
         if (isTimestamp) {
           const date = new Date(num * (num < 1e11 ? 1000 : 1));
           const formatted = date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
           return (
             <span className="text-[13px] md:text-[14px] font-bold text-primary block leading-tight font-mono animate-pulse-slow">
               {formatted} <span className="text-[9px] text-muted-foreground font-black ml-1.5 opacity-60">(RAW: {valStr})</span>
             </span>
           );
         }

         const isUrl = valStr.startsWith('http://') || valStr.startsWith('https://');
         if (isUrl) {
           return (
             <a 
               href={valStr} 
               target="_blank" 
               rel="noopener noreferrer" 
               className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-black rounded-lg text-xs font-mono font-bold transition-all border border-primary/20 hover:scale-105 active:scale-95 break-all max-w-full"
             >
               <span className="truncate">{valStr}</span>
               <ExternalLink className="w-3.5 h-3.5 shrink-0" />
             </a>
           );
         }

         const isTechnical = /^[A-Z0-9-+\s]{5,}$/.test(valStr.toUpperCase()) || valStr.includes('@');
         return (
           <span className={`text-[14px] md:text-[15px] font-bold leading-tight block ${isTechnical ? 'font-mono text-primary animate-pulse-slow' : 'text-primary'}`}>
             {valStr}
           </span>
         );
      }
      
      if (Array.isArray(data)) {
        if (data.length === 0) {
          return (
            <span className="text-[10px] font-black text-muted-foreground/30 uppercase tracking-widest italic flex items-center gap-2 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/20" /> No Records Logged
            </span>
          );
        }

        // Detect if it's an array of short strings/chars and join them
        const isShortArray = data.every(i => typeof i === 'string' && i.length <= 3);
        if (isShortArray && data.length > 0) {
           return <span className="text-[14px] md:text-[15px] font-bold text-primary tracking-wide font-mono">{data.join('')}</span>;
        }

        return (
          <div className="flex flex-col gap-6 w-full mt-3 border-l-2 border-primary/10 pl-5 py-2">
            {data.map((item, idx) => (
              <div key={idx} className="relative group/record">
                <div className="flex items-center gap-2 mb-3">
                  <div className="h-px w-4 bg-primary/30" />
                  <span className="text-[9px] font-black text-primary/60 uppercase tracking-widest">Intelligence File #{idx + 1}</span>
                  <div className="h-px flex-1 bg-gradient-to-r from-primary/30 to-transparent" />
                </div>
                <RecursiveRenderer data={item} keyName={keyName} />
              </div>
            ))}
          </div>
        );
      }
      
      const filteredEntries = Object.entries(data).filter(([k]) => {
        const lowerKey = k.toLowerCase();
        return lowerKey !== 'links' && lowerKey !== 'self';
      });

      if (filteredEntries.length === 0) {
        return (
          <span className="text-[10px] font-black text-muted-foreground/30 uppercase tracking-widest italic flex items-center gap-2 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/20" /> No Metadata Logged
          </span>
        );
      }

      return (
        <div className="grid grid-cols-1 gap-y-5 w-full mt-2">
          {filteredEntries.map(([k, v]) => (
             <div key={k} className="flex flex-col gap-1.5 min-w-0">
               <span className="text-[8px] text-muted-foreground/50 uppercase font-black tracking-[0.15em] mb-1">{cleanKeyName(k)}</span>
               <div className="w-full pl-0.5">
                 <RecursiveRenderer data={v} keyName={k} />
               </div>
             </div>
          ))}
        </div>
      );
    };
    const DossierGroup = ({ title, icon: Icon, items, delay }: { title: string, icon: any, items: [string, any][], delay: string }) => {
      if (items.length === 0) return null;

      return (
        <div 
          className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-6 md:p-8 space-y-6 shadow-[0_8px_32px_rgba(0,0,0,0.4)] relative border border-white/5 h-full group/card transition-all hover:border-primary/20"
          style={{ animationDelay: delay }}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/10 group-hover/card:scale-110 transition-transform">
                  <Icon className="w-4 h-4 text-primary" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/90">{title}</span>
            </div>
            <div className="h-px flex-1 bg-gradient-to-r from-primary/20 to-transparent ml-4 opacity-30" />
          </div>

          <div className="grid grid-cols-1 gap-y-6">
            {items.map(([key, val]) => (
              <div key={key} className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[9px] text-muted-foreground/60 uppercase font-black tracking-[0.2em]">{cleanKeyName(key)}</span>
                <div className="w-full pl-0.5">
                   <RecursiveRenderer data={val} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    };

    const hasLeftData = identity.length > 0 || location.length > 0;
    const hasRightData = contact.length > 0 || others.length > 0;

    return (
      <div className="relative p-1 md:p-2">
        <div className="absolute inset-0 scanline-active opacity-10 pointer-events-none" />
        
        {/* MULTIPLE MATCHED DOSSIERS TAB SELECTION */}
        {records.length > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3 mb-8 bg-black/60 backdrop-blur-xl border border-white/5 p-2 rounded-2xl md:rounded-[1.5rem] max-w-4xl mx-auto shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
            <span className="text-[8px] font-black uppercase tracking-[0.2em] text-muted-foreground pl-3 pr-3 border-r border-white/10 hidden sm:inline-block">
              Matched Dossiers
            </span>
            {records.map((rec: any, idx: number) => {
              const label = rec.name || rec.full_name || rec.mobile || `Dossier #${idx + 1}`;
              // Clean label formatting if it contains !! or excessive details
              const cleanLabel = String(label).split(/[!#]/)[0].trim();
              const active = idx === activeIndex;
              return (
                <button
                  key={idx}
                  onClick={() => setActiveRecordIndex(idx)}
                  className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all duration-300 ${
                    active
                      ? "bg-foreground text-background shadow-[0_0_20px_rgba(255,255,255,0.15)] scale-105"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  {cleanLabel} ({rec.circle || `Record ${idx + 1}`})
                </button>
              );
            })}
          </div>
        )}

        {/* SELF-BALANCING SYMMETRICAL GRID */}
        <div className={`w-full flex ${hasLeftData && hasRightData ? 'justify-center' : 'justify-start'}`}>
          <div className={`grid grid-cols-1 ${hasLeftData && hasRightData ? 'lg:grid-cols-2 lg:max-w-none' : 'max-w-5xl'} gap-8 md:gap-12 items-start w-full`}>
            {/* Left Pillar: Subject Identity & Location */}
            {(identity.length > 0 || location.length > 0) && (
              <div className="flex flex-col gap-8 md:gap-10">
                <DossierGroup title="Identity Profile" icon={Fingerprint} items={identity} delay="0ms" />
                <DossierGroup title="Geospatial Data" icon={MapPin} items={location} delay="100ms" />
              </div>
            )}

            {/* Right Pillar: Connectivity & Deep Intelligence */}
            {(contact.length > 0 || others.length > 0) && (
              <div className="flex flex-col gap-8 md:gap-10">
                <DossierGroup title="Contact Vectors" icon={Phone} items={contact} delay="200ms" />
                <DossierGroup title="Extracted Intelligence" icon={Database} items={others} delay="300ms" />
              </div>
            )}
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
        <div className="flex items-center gap-2 md:gap-3 bg-black/80 border border-white/10 p-2 rounded-2xl backdrop-blur-xl shadow-xl w-full md:w-auto justify-around md:justify-start">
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
        <div className="bg-[#0b0c10] rounded-3xl p-5 md:p-8 border border-white/5 shadow-2xl relative overflow-hidden group">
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
                  placeholder={dbSubModule?.input_explanation || "Insert Phone, ID, Email or Vehicle ID..."} 
                  className="w-full bg-black/95 rounded-2xl pl-12 md:pl-14 pr-5 md:pr-6 py-4 md:py-5 text-base font-medium text-white outline-none border border-white/5 focus:border-primary/20 transition-all placeholder:text-xs md:placeholder:text-sm" 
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
                   className="w-full bg-black/95 rounded-2xl px-4 md:px-5 py-3 md:py-4 text-base md:text-xs text-white outline-none border border-white/5 focus:border-primary/20 transition-all font-mono" 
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
                 <ButtonLoader label="Executing Handshake..." />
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

            <div className="bg-black/60 px-6 md:px-8 py-6 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="text-center md:text-left">
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Category Origin</p>
                  <p className="text-xs text-primary font-black uppercase">{result.category || "GENERAL INTELLIGENCE"}</p>
                </div>
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1.5">Latency</p>
                  <p className="text-xs text-white font-black">{result.latency} ms</p>
                </div>
                <div className="text-center md:text-right">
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
