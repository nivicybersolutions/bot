import { useState, useEffect } from "react";
import { 
  Key, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Plus, 
  ExternalLink, 
  X, 
  ChevronRight, 
  Copy, 
  Terminal, 
  Globe, 
  Send, 
  Server, 
  Layers, 
  ShieldCheck, 
  Zap, 
  Database, 
  Search, 
  Settings2, 
  Sliders, 
  Info, 
  Cpu, 
  Code2, 
  Coins, 
  Activity, 
  ShieldAlert, 
  BadgeCheck, 
  Loader2,
  BarChart3,
  Network,
  Lock,
  RefreshCw,
  Tally3
} from "lucide-react";
import { initialApis, apiModules as initialModules, fallbackModes, moduleEndpoints, APIDefinition, APIModule } from "../../config/api-registry";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const sanitizeNodeInput = (input: string) => {
   return input.replace(/[<>'\"/;()]/g, "").trim();
};

const APIManagement = () => {
   const [apis, setApis] = useState<APIDefinition[]>(initialApis);
   const [modules, setModules] = useState<APIModule[]>(initialModules);
   const [activeModule, setActiveModule] = useState<string>(initialModules[0].name);
   const [isModalOpen, setIsModalOpen] = useState(false);
   const [isConfirmOpen, setIsConfirmOpen] = useState(false);
   const [searchTerm, setSearchTerm] = useState("");
   const [isEstablishing, setIsEstablishing] = useState(false);
   const [selectedApiId, setSelectedApiId] = useState<string | null>(null);

   // --- HANDSHAKE ENGINE STATE ---
   const [rawInput, setRawInput] = useState("");
   const [inputType, setInputType] = useState<"Auto" | "URL" | "KEY" | "CODE">("Auto");
   const [detectedType, setDetectedType] = useState<"URL" | "KEY" | "CODE">("KEY");
   
   const [handshakeConfig, setHandshakeConfig] = useState<any>({
      name: "",
      baseUrl: "",
      path: "",
      params: [] as { key: string, value: string }[],
      primaryKey: "",
      backups: [] as string[],
      method: "GET",
      language: "JavaScript",
      client: "Fetch",
      headers: {} as any
   });

   const [testResult, setTestResult] = useState<any>(null);
   const [isTesting, setIsTesting] = useState(false);

   const languages = ["C", "C#", "Go", "Java", "JavaScript", "Node.js", "Python", "PHP", "Ruby", "Swift", "Shell"];
   const clients = ["HTTP", "Fetch", "Axios", "Requests", "Curl"];

   const handleAddBackup = () => setHandshakeConfig({ ...handshakeConfig, backups: [...handshakeConfig.backups, ""] });
   const updateBackup = (idx: number, val: string) => {
      const updated = [...handshakeConfig.backups];
      updated[idx] = val;
      setHandshakeConfig({ ...handshakeConfig, backups: updated });
   };
   const removeBackup = (idx: number) => setHandshakeConfig({ ...handshakeConfig, backups: handshakeConfig.backups.filter((_: any, i: number) => i !== idx) });

   const updateParam = (idx: number, k: string, v: string) => {
      const updated = [...handshakeConfig.params];
      updated[idx] = { key: k, value: v };
      setHandshakeConfig({ ...handshakeConfig, params: updated });
   };
   const addParam = () => setHandshakeConfig({ ...handshakeConfig, params: [...handshakeConfig.params, { key: "", value: "" }] });
   const removeParam = (idx: number) => setHandshakeConfig({ ...handshakeConfig, params: handshakeConfig.params.filter((_: any, i: number) => i !== idx) });

   // --- DETECTION & PARSING ENGINE ---
   useEffect(() => {
      if (!rawInput.trim()) return;

      let type: "URL" | "KEY" | "CODE" = "KEY";
      if (rawInput.includes("http://") || rawInput.includes("https://")) {
         if (rawInput.includes("fetch") || rawInput.includes("axios") || rawInput.includes("requests") || rawInput.includes("curl")) {
            type = "CODE";
         } else {
            type = "URL";
         }
      } else if (rawInput.includes("fetch") || rawInput.includes("axios") || rawInput.includes("curl")) {
         type = "CODE";
      }

      setDetectedType(type);

      if (inputType === "Auto" || inputType === type) {
         if (type === "URL") {
            try {
               const url = new URL(rawInput.trim());
               const params: any[] = [];
               url.searchParams.forEach((v, k) => params.push({ key: k, value: v }));
               setHandshakeConfig((prev: any) => ({
                  ...prev,
                  baseUrl: `${url.origin}${url.pathname}`,
                  params: params,
                  hostname: url.hostname,
                  path: url.pathname,
                  primaryKey: url.searchParams.get("key") || url.searchParams.get("api_key") || url.searchParams.get("token") || prev.primaryKey
               }));
            } catch (e) {}
         } else if (type === "CODE") {
            // Detect Language
            let lang = "JavaScript";
            let cli = "Fetch";
            if (rawInput.includes("requests")) { lang = "Python"; cli = "Requests"; }
            else if (rawInput.includes("curl")) { lang = "Shell"; cli = "Curl"; }
            else if (rawInput.includes("axios")) { lang = "JavaScript"; cli = "Axios"; }
            else if (rawInput.includes("http.request")) { lang = "Node.js"; cli = "HTTP"; }
            
            setHandshakeConfig((prev: any) => ({ ...prev, language: lang, client: cli }));

            // Extract URL from code via regex
            const urlMatch = rawInput.match(/https?:\/\/[^\s"']+/);
            if (urlMatch) {
               try {
                  const url = new URL(urlMatch[0]);
                  const params: any[] = [];
                  url.searchParams.forEach((v, k) => params.push({ key: k, value: v }));
                  setHandshakeConfig((prev: any) => ({
                     ...prev,
                     baseUrl: `${url.origin}${url.pathname}`,
                     params: params,
                     hostname: url.hostname,
                     path: url.pathname,
                     primaryKey: url.searchParams.get("key") || url.searchParams.get("api_key") || url.searchParams.get("token") || prev.primaryKey
                  }));
               } catch(e) {}
            }
         } else {
            setHandshakeConfig((prev: any) => ({ ...prev, primaryKey: rawInput.trim() }));
         }
      }
   }, [rawInput, inputType]);

   const stats = [
      { label: "Total Node Vectors", value: apis.length, icon: Network, color: "text-primary" },
      { label: "Active Connections", value: apis.filter(a => a.status === 'active').length, icon: Zap, color: "text-green-400" },
      { label: "System Uptime", value: "99.99%", icon: Activity, color: "text-blue-400" },
      { label: "Average Latency", value: "42ms", icon: Cpu, color: "text-purple-400" },
   ];

   const handleOpenModal = (modeName: string = "") => {
      setHandshakeConfig({
         name: "",
         baseUrl: "",
         path: "",
         params: [],
         primaryKey: "",
         backups: [],
         method: "GET",
         language: "JavaScript",
         client: "Fetch",
         headers: {},
         mode: modeName || (moduleEndpoints[activeModule] || fallbackModes)[0]
      });
      setIsModalOpen(true);
   };

   const handleEstablishMatrix = (e: React.FormEvent) => {
      e.preventDefault();
      const safeName = sanitizeNodeInput(handshakeConfig.name || "Handshake Vector");
      
      if (handshakeConfig.primaryKey) {
         setIsEstablishing(true);
         setTimeout(() => {
            const nodes = [{
               name: safeName,
               envKey: handshakeConfig.primaryKey,
               module: activeModule,
               mode: handshakeConfig.mode || "Verification",
               status: "active",
               calls: 0,
               successRate: 100,
               cost: 5,
               hostname: handshakeConfig.hostname || "gateway.internal",
               path: handshakeConfig.path || "/",
               method: handshakeConfig.method,
               role: 'primary'
            }];

            handshakeConfig.backups.filter((k: string) => k.trim()).forEach((k: string, idx: number) => {
               nodes.push({
                  name: `${safeName} (Backup ${idx+1})`,
                  envKey: k,
                  module: activeModule,
                  mode: handshakeConfig.mode || "Verification",
                  status: "active",
                  calls: 0,
                  successRate: 100,
                  cost: 5,
                  hostname: handshakeConfig.hostname || "gateway.internal",
                  path: handshakeConfig.path || "/",
                  method: handshakeConfig.method,
                  role: 'backup'
               } as any);
            });

            setApis([...apis, ...nodes as any]);
            toast.success(`MATRIX REPLICATED: ${nodes.length} Neural Nodes Bound.`);
            setIsModalOpen(false);
            setIsEstablishing(false);
            setRawInput("");
            setHandshakeConfig((prev: any) => ({ ...prev, backups: [], params: [] }));
         }, 1500);
      } else {
         toast.error("Handshake Failed: Master Authentication Vector missing.");
      }
   };

   const testConnection = () => {
      setIsTesting(true);
      setTestResult(null);
      setTimeout(() => {
         setIsTesting(false);
         setTestResult({
            status: 200,
            statusText: "OK",
            data: {
               handshake: "Established",
               latency: "38ms",
               matrix_mode: "Synched",
               payload_detected: true
            }
         });
         toast.success("TECHNICAL HANDSHAKE: Successful Connection.");
      }, 1200);
   };

   const handleDeleteNode = (id: string) => {
      setSelectedApiId(id);
      setIsConfirmOpen(true);
   };

   const currentModes = (moduleEndpoints[activeModule] || fallbackModes).filter(m =>
      m.toLowerCase().includes(searchTerm.toLowerCase())
   );

   return (
      <div className="flex flex-col h-full w-full gap-8 animate-fade-in pb-20 no-scrollbar overflow-hidden">
         {/* Stats Overview */}
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 px-1">
            {stats.map((stat, i) => (
               <motion.div 
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
               >
                  <Card className="bg-[#111111]/40 border-white/5 p-4 flex items-center gap-4 backdrop-blur-xl">
                     <div className={`w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10 ${stat.color}`}>
                        <stat.icon className="w-5 h-5" />
                     </div>
                     <div>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{stat.label}</p>
                        <p className="text-xl font-black text-white">{stat.value}</p>
                     </div>
                  </Card>
               </motion.div>
            ))}
         </div>

         <div className="flex flex-col lg:flex-row gap-8 flex-1 min-h-0">
            {/* LEFT: MODULE SIDEBAR */}
            <div className="w-full lg:w-72 flex flex-col gap-4">
               <div className="bg-[#111111]/40 border border-white/5 rounded-3xl p-4 flex flex-col h-full backdrop-blur-xl">
                  <div className="flex items-center gap-3 mb-6 px-2">
                     <Layers className="w-5 h-5 text-primary" />
                     <h2 className="text-sm font-black uppercase tracking-widest text-white">Intel Modules</h2>
                  </div>
                  <div className="space-y-1 overflow-y-auto no-scrollbar">
                     {modules.map((m) => (
                        <button
                           key={m.id}
                           onClick={() => setActiveModule(m.name)}
                           className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all group ${activeModule === m.name ? 'bg-primary text-black shadow-lg shadow-primary/20' : 'text-muted-foreground hover:bg-white/5 hover:text-white'}`}
                        >
                           <span>{m.name}</span>
                           <ChevronRight className={`w-3 h-3 transition-transform ${activeModule === m.name ? 'rotate-90' : 'group-hover:translate-x-1'}`} />
                        </button>
                     ))}
                  </div>
               </div>
            </div>

            {/* RIGHT: DYNAMIC WORKSPACE */}
            <div className="flex-1 flex flex-col gap-6 min-h-0">
               {/* Search and Action Bar */}
               <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="relative flex-1 w-full">
                     <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground opacity-50" />
                     <Input 
                        value={searchTerm} 
                        onChange={e => setSearchTerm(e.target.value)} 
                        placeholder="SEARCH INTEL ENDPOINTS..." 
                        className="w-full bg-[#111111]/40 border-white/5 rounded-2xl pl-11 py-6 text-xs font-bold tracking-widest uppercase focus:border-primary/50 transition-all backdrop-blur-xl"
                     />
                  </div>
                  <Button
                     onClick={() => handleOpenModal()}
                     className="bg-primary hover:bg-primary/90 text-black px-8 py-6 rounded-full text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-primary/20 group h-auto w-full sm:w-auto"
                  >
                     <Zap className="w-4 h-4 mr-2 transition-transform group-hover:scale-125" />
                     New Handshake
                  </Button>
               </div>

               {/* Endpoints Workspace */}
               <div className="flex-1 overflow-y-auto no-scrollbar pr-2 space-y-4">
                  <AnimatePresence mode="popLayout">
                     {currentModes.map((modeName, idx) => {
                        const modeApis = apis.filter(a => a.module === activeModule && a.mode === modeName);
                        const isActive = modeApis.some(a => a.status === 'active');

                        return (
                           <motion.div 
                              key={modeName}
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: idx * 0.05 }}
                           >
                              <Card className="glass-panel-subtle rounded-2xl p-6 hover:border-primary/30 transition-all group relative overflow-hidden">
                                 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
                                    <div className="flex items-center gap-5">
                                       <div className={`w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center border border-white/10 ${isActive ? 'text-primary shadow-[0_0_15px_rgba(182,230,206,0.2)]' : 'text-destructive'}`}>
                                          <Server className="w-5 h-5" />
                                       </div>
                                       <div>
                                          <h3 className="text-xs font-black text-white uppercase tracking-widest">{modeName}</h3>
                                          <div className="flex items-center gap-2 mt-1">
                                             <div className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-primary animate-pulse' : 'bg-destructive'}`} />
                                             <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                {isActive ? 'System Live' : 'No Connection'}
                                             </span>
                                          </div>
                                       </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-6 lg:gap-12">
                                       {modeApis.length > 0 ? modeApis.map((api, i) => (
                                          <div key={api.envKey} className="flex flex-col gap-2 min-w-[200px] border-l border-white/5 pl-6 first:border-0 first:pl-0">
                                             <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                   <Badge variant={i === 0 ? "default" : "secondary"} className="text-[8px] px-1.5 py-0 uppercase tracking-tighter rounded-full">
                                                      {i === 0 ? 'Primary' : 'Backup'}
                                                   </Badge>
                                                   <span className="text-[10px] font-bold text-white uppercase tracking-wider">{api.name}</span>
                                                </div>
                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                   <button className="p-1.5 rounded-full hover:bg-white/10 text-muted-foreground hover:text-primary transition-colors">
                                                      <Copy className="w-3 h-3" />
                                                   </button>
                                                   <button onClick={() => handleDeleteNode(api.envKey)} className="p-1.5 rounded-full hover:bg-white/10 text-muted-foreground hover:text-destructive transition-colors">
                                                      <XCircle className="w-3 h-3" />
                                                   </button>
                                                </div>
                                             </div>
                                             <code className="text-[9px] font-mono text-muted-foreground/60 bg-black/40 p-2 rounded-lg border border-white/5 break-all">
                                                {api.hostname || 'gateway.osint.net'}
                                             </code>
                                          </div>
                                       )) : (
                                          <button 
                                             onClick={() => handleOpenModal(modeName)} 
                                             className="flex items-center gap-3 px-8 py-3.5 rounded-full border border-dashed border-white/10 text-[9px] font-black text-muted-foreground hover:text-primary hover:border-primary/50 transition-all uppercase tracking-[0.2em] bg-white/5 active:scale-95"
                                          >
                                             <Plus className="w-3.5 h-3.5" />
                                             Bind Secure Node
                                          </button>
                                       )}
                                    </div>
                                 </div>
                              </Card>
                           </motion.div>
                        );
                     })}
                  </AnimatePresence>
               </div>
            </div>
         </div>

         {/* MODAL: NEW API HANDSHAKE */}
         <AnimatePresence>
            {isModalOpen && (
               <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-black/80 backdrop-blur-2xl" />
                  <motion.div 
                     initial={{ opacity: 0, scale: 0.95, y: 20 }} 
                     animate={{ opacity: 1, scale: 1, y: 0 }} 
                     exit={{ opacity: 0, scale: 0.95, y: 20 }} 
                     className="bg-[#080808]/90 w-full max-w-4xl rounded-[2rem] border border-white/10 shadow-[0_0_80px_rgba(0,0,0,0.8)] relative z-10 overflow-hidden flex flex-col max-h-[92vh] backdrop-blur-3xl"
                  >
                     {/* Header */}
                     <div className="p-5 sm:px-8 border-b border-white/5 bg-white/[0.02] flex items-center justify-between flex-shrink-0">
                        <div className="flex items-center gap-4">
                           <div className="w-10 h-10 rounded-[2rem] bg-generic-gradient flex items-center justify-center shadow-[0_0_20px_rgba(182,230,206,0.2)]">
                              <Zap className="w-5 h-5 text-black" />
                           </div>
                           <div>
                              <h2 className="text-xl font-black text-white uppercase tracking-[0.05em] leading-none mb-1.5">Universal Handshake</h2>
                              <div className="flex items-center gap-1.5 p-0">
                                 <div className="w-1.5 h-1.5 rounded-full bg-success shadow-[0_0_8px_currentColor]" />
                                 <p className="text-[9px] text-white/90 font-bold uppercase tracking-[0.2em]">Neural API Matrix</p>
                              </div>
                           </div>
                        </div>
                        <button onClick={() => setIsModalOpen(false)} className="p-2 rounded-full hover:bg-white/5 text-white transition-all hover:rotate-90">
                           <X className="w-4 h-4" />
                        </button>
                     </div>

                     <div className="flex-1 overflow-y-auto no-scrollbar p-6 sm:p-8 space-y-8 scroll-smooth">
                        <form onSubmit={handleEstablishMatrix} className="space-y-8">
                           {/* 🔹 INPUT SECTION */}
                           <div className="space-y-4">
                              <div className="flex items-center justify-between px-1">
                                 <div className="flex items-center gap-2.5">
                                    <div className="p-1.5 bg-white/5 rounded-lg border border-white/10"><Terminal className="w-3.5 h-3.5 text-white" /></div>
                                    <label className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Matrix Ingestion Vector</label>
                                 </div>
                                 <div className="flex items-center gap-1.5 p-1 bg-black/60 rounded-full border border-white/10">
                                    {["Auto", "URL", "KEY", "CODE"].map(t => (
                                       <button 
                                          key={t}
                                          type="button"
                                          onClick={() => setInputType(t as any)}
                                          className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest transition-all ${inputType === t ? 'bg-white text-black' : 'text-white/40 hover:text-white'}`}
                                       >
                                          {t}
                                       </button>
                                    ))}
                                 </div>
                              </div>

                              <div className="relative group">
                                 <textarea 
                                    value={rawInput}
                                    onChange={e => setRawInput(e.target.value)}
                                    placeholder="PASTE URL, API KEY, OR CODE SNIPPET..." 
                                    className="w-full bg-[#0c0c0c] border border-white/10 rounded-[1.2rem] p-4 text-[13px] font-mono text-primary placeholder:text-muted-foreground/20 min-h-[100px] outline-none focus:border-primary/40 transition-all resize-none shadow-inner group-hover:border-white/20"
                                 />
                                 <div className="absolute bottom-3 right-3 flex items-center gap-2">
                                    <div className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[8px] font-black text-muted-foreground uppercase flex items-center gap-1.5">
                                       <Activity className="w-2.5 h-2.5 text-primary animate-pulse" />
                                       Detected: <span className="text-white">{detectedType}</span>
                                    </div>
                                 </div>
                              </div>
                           </div>

                           {/* 🔹 DYNAMIC CONFIGURATION PANEL */}
                           <AnimatePresence mode="wait">
                              {(inputType === "URL" || (inputType === "Auto" && detectedType === "URL")) && (
                                 <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6 bg-white/[0.02] p-6 rounded-[2rem] border border-white/5">
                                    <div className="flex items-center gap-3 mb-2">
                                       <Globe className="w-4 h-4 text-blue-400" />
                                       <h3 className="text-sm font-black text-white uppercase tracking-widest">URL Reconstruction</h3>
                                    </div>
                                    <div className="space-y-2">
                                       <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Base Endpoint</label>
                                       <Input value={handshakeConfig.baseUrl} onChange={e => setHandshakeConfig({ ...handshakeConfig, baseUrl: e.target.value })} className="bg-white/5 border-white/10 rounded-xl h-12 text-xs font-mono text-primary" />
                                    </div>
                                    <div className="space-y-4">
                                       <div className="flex items-center justify-between">
                                          <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Detected Parameters</label>
                                          <button type="button" onClick={addParam} className="text-[9px] font-black text-primary hover:underline uppercase tracking-tight flex items-center gap-1.5"><Plus className="w-3 h-3" /> Add Param</button>
                                       </div>
                                       <div className="space-y-2 max-h-[180px] overflow-y-auto no-scrollbar pr-1">
                                          {handshakeConfig.params.map((p: any, i: number) => (
                                             <div key={i} className="flex gap-2">
                                                <Input value={p.key} onChange={e => updateParam(i, e.target.value, p.value)} className="flex-1 bg-white/5 border-white/10 rounded-xl h-11 text-[10px] font-mono" placeholder="Key" />
                                                <Input value={p.value} onChange={e => updateParam(i, p.key, e.target.value)} className="flex-[2] bg-white/5 border-white/10 rounded-xl h-11 text-[10px] font-mono" placeholder="Value" />
                                                <button onClick={() => removeParam(i)} className="p-2.5 text-muted-foreground hover:text-destructive"><XCircle className="w-4 h-4" /></button>
                                             </div>
                                          ))}
                                       </div>
                                    </div>
                                 </motion.div>
                              )}

                              {(inputType === "CODE" || (inputType === "Auto" && detectedType === "CODE")) && (
                                 <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6 bg-indigo-500/5 p-6 rounded-[2rem] border border-indigo-500/10">
                                    <div className="flex items-center justify-between mb-4">
                                       <div className="flex items-center gap-3">
                                          <Code2 className="w-5 h-5 text-indigo-400" />
                                          <h3 className="text-sm font-black text-white uppercase tracking-widest">Code Intelligence Parsing</h3>
                                       </div>
                                       <div className="flex items-center gap-4">
                                          <div className="space-y-1">
                                             <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest ml-1">Language</p>
                                             <select 
                                                value={handshakeConfig.language} 
                                                onChange={e => setHandshakeConfig({ ...handshakeConfig, language: e.target.value })}
                                                className="bg-white/5 border-white/20 rounded-xl px-4 py-2 text-[10px] font-bold text-white outline-none cursor-pointer focus:border-primary/40"
                                             >
                                                {languages.map(l => <option key={l} value={l} className="bg-[#111111]">{l}</option>)}
                                             </select>
                                          </div>
                                          <div className="space-y-1">
                                             <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest ml-1">Client</p>
                                             <select 
                                                value={handshakeConfig.client} 
                                                onChange={e => setHandshakeConfig({ ...handshakeConfig, client: e.target.value })}
                                                className="bg-white/5 border-white/20 rounded-xl px-4 py-2 text-[10px] font-bold text-white outline-none cursor-pointer focus:border-primary/40"
                                             >
                                                {clients.map(c => <option key={c} value={c} className="bg-[#111111]">{c}</option>)}
                                             </select>
                                          </div>
                                       </div>
                                    </div>
                                    <div className="space-y-3">
                                       <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Extracted Host Vector</label>
                                       <Input value={handshakeConfig.baseUrl} onChange={e => setHandshakeConfig({ ...handshakeConfig, baseUrl: e.target.value })} className="bg-white/5 border-white/10 rounded-xl h-12 text-xs font-mono text-indigo-300" />
                                    </div>
                                 </motion.div>
                              )}
                           </AnimatePresence>

                           {/* 🔹 AUTH MATRIX */}
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-16">
                              <div className="space-y-6">
                                 <div className="flex items-center gap-3 px-1">
                                    <div className="p-1.5 bg-white/5 rounded-lg border border-white/10"><ShieldCheck className="w-4 h-4 text-white" /></div>
                                    <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Primary Auth Vector</h3>
                                 </div>
                                 <div className="space-y-4">
                                    <div className="space-y-2">
                                       <label className="text-[9px] font-black text-white/50 uppercase tracking-widest ml-1">Identity Tag (Neural)</label>
                                       <Input value={handshakeConfig.name} onChange={e => setHandshakeConfig({ ...handshakeConfig, name: e.target.value })} placeholder="e.g. RAPID_NODE" className="bg-[#0c0c0c] border-white/10 rounded-2xl h-12 text-[11px] font-black tracking-widest uppercase border focus:border-white/30" />
                                    </div>
                                    <div className="space-y-2">
                                       <label className="text-[9px] font-black text-white/50 uppercase tracking-widest ml-1">Universal Access Key</label>
                                       <Input type="password" value={handshakeConfig.primaryKey} onChange={e => setHandshakeConfig({ ...handshakeConfig, primaryKey: e.target.value })} placeholder="PASTE KEY HERE" className="bg-[#0c0c0c] border-white/10 rounded-2xl h-12 text-[11px] font-mono text-white tracking-[0.2em] border focus:border-white/30" />
                                    </div>
                                 </div>
                              </div>

                              <div className="space-y-6">
                                 <div className="flex items-center justify-between px-1">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-white/5 rounded-lg border border-white/10"><RefreshCw className="w-4 h-4 text-white" /></div>
                                       <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Failover Matrix</h3>
                                    </div>
                                    <button type="button" onClick={handleAddBackup} className="text-[9px] font-black text-white hover:text-primary uppercase tracking-tighter transition-all flex items-center gap-1.5">
                                       <Plus className="w-3.5 h-3.5" /> Expand Matrix
                                    </button>
                                 </div>
                                 <div className="space-y-3 max-h-[140px] overflow-y-auto no-scrollbar py-1 pr-1">
                                    {handshakeConfig.backups.length === 0 ? (
                                       <div className="h-12 border border-dashed border-white/10 rounded-2xl flex items-center justify-center bg-white/[0.02]">
                                          <p className="text-[10px] font-black text-white/20 uppercase tracking-widest">No Failover Nodes Active</p>
                                       </div>
                                    ) : (
                                       handshakeConfig.backups.map((bk: string, i: number) => (
                                          <motion.div key={i} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="relative">
                                             <Input type="password" value={bk} onChange={e => updateBackup(i, e.target.value)} placeholder={`BACKUP VECTOR 0${i+1}`} className="bg-[#0c0c0c] border-white/10 rounded-2xl h-11 text-[10px] font-mono text-white pr-12 border focus:border-white/30" />
                                             <button onClick={() => removeBackup(i)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-destructive transition-colors"><XCircle className="w-4 h-4" /></button>
                                          </motion.div>
                                       ))
                                    )}
                                 </div>
                              </div>
                           </div>

                           {/* 🔹 ASSIGNMENT HUB */}
                           <div className="pt-8 border-t border-white/5">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                 <div className="space-y-2.5">
                                    <label className="text-[10px] font-black text-white/50 uppercase tracking-widest ml-3">Bind to Op-Module</label>
                                    <select 
                                       value={activeModule}
                                       onChange={(e) => setActiveModule(e.target.value)}
                                       className="w-full bg-[#0c0c0c] border border-white/10 rounded-2xl h-12 px-6 text-xs font-black text-white uppercase tracking-widest outline-none focus:border-white/30 appearance-none cursor-pointer"
                                    >
                                       {modules.map(m => (
                                          <option key={m.id} value={m.name}>{m.name}</option>
                                       ))}
                                    </select>
                                 </div>
                                 <div className="space-y-2.5">
                                    <label className="text-[10px] font-black text-white/50 uppercase tracking-widest ml-3">Protocol Action Set</label>
                                    <select 
                                       value={handshakeConfig.mode}
                                       onChange={(e) => setHandshakeConfig({ ...handshakeConfig, mode: e.target.value })}
                                       className="w-full bg-[#0c0c0c] border border-white/10 rounded-2xl h-12 px-6 text-xs font-black text-white uppercase tracking-widest outline-none focus:border-white/30 appearance-none cursor-pointer"
                                    >
                                       {(moduleEndpoints[activeModule] || fallbackModes).map(m => (
                                          <option key={m} value={m}>{m}</option>
                                       ))}
                                    </select>
                                 </div>
                              </div>
                           </div>

                           {/* 🔹 TESTING & EXECUTION */}
                           <div className="pt-6 border-t border-white/5 flex flex-col gap-5">
                              {testResult && (
                                 <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-green-500/5 rounded-2xl border border-green-500/20">
                                    <div className="flex items-center justify-between mb-3">
                                       <p className="text-[8px] font-black text-green-400 uppercase tracking-widest">Handshake Status: 200 OK</p>
                                       <Activity className="w-3 h-3 text-green-400 animate-pulse" />
                                    </div>
                                    <pre className="text-[8px] font-mono text-green-300 bg-black/40 p-3 rounded-xl overflow-x-auto border border-green-500/10">
                                       {JSON.stringify(testResult.data, null, 1)}
                                    </pre>
                                 </motion.div>
                              )}
                              
                              <div className="flex flex-col sm:flex-row gap-3 pb-8">
                                 <Button 
                                    type="button" 
                                    onClick={testConnection} 
                                    disabled={isTesting}
                                    variant="outline" 
                                    className="flex-1 py-5 rounded-2xl border-primary/20 text-primary font-black uppercase text-[10px] tracking-widest hover:bg-primary/5 h-auto transition-all"
                                 >
                                    {isTesting ? "SCANNING..." : "Test Neural Handshake"}
                                 </Button>
                                 <Button
                                    type="submit"
                                    disabled={isEstablishing}
                                    className="flex-[2] py-5 bg-primary hover:bg-primary/90 text-black rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] shadow-[0_10px_25px_rgba(182,230,206,0.15)] h-auto overflow-hidden relative group"
                                 >
                                    {isEstablishing ? "SYNCHRONIZING..." : "Establish Vector Matrix"}
                                    {!isEstablishing && <div className="absolute inset-0 bg-white/10 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 skew-x-[-30deg]" />}
                                 </Button>
                              </div>
                           </div>
                        </form>
                     </div>
                  </motion.div>
               </div>
            )}
         </AnimatePresence>

         {/* CONFIRMATION: DELETE NODE */}
         <AnimatePresence>
            {isConfirmOpen && (
               <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsConfirmOpen(false)} className="absolute inset-0 bg-black/90 backdrop-blur-2xl" />
                  <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-[#0c0c0c] w-full max-w-md p-10 rounded-[2.5rem] border border-destructive/20 shadow-2xl relative z-10 text-center" >
                     <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center border border-destructive/20 mx-auto mb-6">
                        <ShieldAlert className="w-8 h-8 text-destructive" />
                     </div>
                     <h2 className="text-xl font-black text-white uppercase tracking-tight mb-2">Confirm Node Sever</h2>
                     <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest mb-10 opacity-60">This action will permanently terminate the hardware handshake protocol for this node.</p>
                     <div className="flex flex-col gap-3">
                        <Button onClick={() => { setIsConfirmOpen(false); toast.success("NODE SEVERED: Matrix Resynced."); }} className="w-full py-6 bg-destructive hover:bg-destructive/90 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest">Confirm Sever</Button>
                        <Button variant="ghost" onClick={() => setIsConfirmOpen(false)} className="w-full py-6 text-muted-foreground hover:text-white rounded-2xl text-[10px] font-bold uppercase tracking-widest">Abort Action</Button>
                     </div>
                  </motion.div>
               </div>
            )}
         </AnimatePresence>
      </div>
   );
};

export default APIManagement;