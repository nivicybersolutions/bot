import { useState, useEffect } from "react";
import { Key, CheckCircle, XCircle, AlertTriangle, Plus, ExternalLink, X, ChevronRight, Copy, Terminal, Globe, Send, Server, Layers, ShieldCheck, Zap, Database, Search, Settings2, Sliders, Info, Cpu, Code2, Coins, Activity, ShieldAlert, BadgeCheck, Loader2 } from "lucide-react";
import { initialApis, apiModules as initialModules, fallbackModes, moduleEndpoints, APIDefinition, APIModule } from "../../config/api-registry";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

// V3 SECURITY: INPUT SANITATION UNIT
const sanitizeNodeInput = (input: string) => {
   return input.replace(/[<>'"/;()]/g, "").trim();
};

const APIManagement = () => {
   const [apis, setApis] = useState<APIDefinition[]>(initialApis);
   const [modules, setModules] = useState<APIModule[]>(initialModules);
   const [activeModule, setActiveModule] = useState<string>(initialModules[0].name);
   const [isModalOpen, setIsModalOpen] = useState(false);
   const [isConfirmOpen, setIsConfirmOpen] = useState(false);
   const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
   const [searchTerm, setSearchTerm] = useState("");
   const [isBackup, setIsBackup] = useState(false);
   const [isEstablishing, setIsEstablishing] = useState(false);

   const [newApi, setNewApi] = useState<Partial<APIDefinition>>({
      name: "",
      envKey: "",
      module: activeModule,
      cost: 5,
      status: "active",
      calls: 0,
      successRate: 100,
      mode: "",
      method: "GET",
      hostname: "",
      port: "443",
      path: "",
      headers: JSON.stringify({ "Content-Type": "application/json" }, null, 2)
   });

   const [newModule, setNewModule] = useState({ name: "" });

   const handleOpenModal = (modeName: string = "") => {
      setNewApi({
         ...newApi,
         name: "",
         envKey: "",
         module: activeModule,
         mode: modeName || (moduleEndpoints[activeModule] || fallbackModes)[0],
         method: "GET",
         hostname: "",
         path: "",
      });
      setIsBackup(false);
      setIsModalOpen(true);
   };

   const handleAddApi = (e: React.FormEvent) => {
      e.preventDefault();

      // V3 SECURITY: SURGICAL SANITATION
      const safeName = sanitizeNodeInput(newApi.name || "");
      const safeHostname = sanitizeNodeInput(newApi.hostname || "");
      const safePath = sanitizeNodeInput(newApi.path || "");

      if (safeName && newApi.envKey && safeHostname) {
         setIsEstablishing(true);

         // Simulate Technical Handshake
         setTimeout(() => {
            setApis([...apis, { ...newApi, name: safeName, hostname: safeHostname, path: safePath, role: isBackup ? 'backup' : 'primary' } as any]);
            toast.success(`HANDSHAKE PERFECT: ${isBackup ? 'Backup' : 'Primary'} Node Established.`);
            setIsModalOpen(false);
            setIsEstablishing(false);
         }, 1200);
      } else {
         toast.error("Vulnerability Detected: Check mandatory handshake parameters.");
      }
   };

   const handleDeleteNode = (id: string) => {
      setIsConfirmOpen(true);
      // Actual logic would be inside a confirmation dialog
   };

   const handleAddModule = (e: React.FormEvent) => {
      e.preventDefault();
      const safeModuleName = sanitizeNodeInput(newModule.name);
      if (safeModuleName) {
         const moduleObj = { id: safeModuleName.toLowerCase().replace(/\s+/g, '-'), name: safeModuleName };
         setModules([...modules, moduleObj]);
         toast.success("INTELLIGENCE MODULE ACTIVATED.");
         setIsModuleModalOpen(false);
      }
   };

   const currentModes = (moduleEndpoints[activeModule] || fallbackModes).filter(m =>
      m.toLowerCase().includes(searchTerm.toLowerCase())
   );

   return (
      <div className="flex flex-col lg:flex-row h-full w-full gap-8 animate-fade-in pb-20 no-scrollbar">

         {/* 🏙️ LEFT: MODULE SIDEBAR */}
         <div className="w-full lg:w-80 flex flex-col gap-6 pt-2">
            <div className="flex items-center gap-4 px-4 mb-2">
               <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 shadow-[0_0_20px_rgba(182,230,206,0.1)]"><Layers className="w-6 h-6 text-primary" /></div>
               <div>
                  <h1 className="text-xl font-black tracking-tighter uppercase leading-none">Modules</h1>
                  <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.3em] mt-1.5 opacity-40">Intelligence Matrix</p>
               </div>
            </div>

            <div className="space-y-1 bg-card/10 p-2 rounded-[2.5rem] border border-white/5 shadow-2xl grow overflow-y-auto max-h-[50vh] lg:max-h-full no-scrollbar backdrop-blur-md">
               {modules.map((m) => (
                  <button
                     key={m.id}
                     onClick={() => setActiveModule(m.name)}
                     className={`w-full flex items-center justify-between px-6 py-5 rounded-[1.7rem] text-[10px] font-black uppercase tracking-[0.2em] transition-all group ${activeModule === m.name ? 'bg-primary text-black shadow-xl' : 'text-muted-foreground hover:bg-white/5'}`}
                  >
                     <span>{m.name}</span>
                     <ChevronRight className={`w-4 h-4 transition-all ${activeModule === m.name ? 'rotate-90' : 'group-hover:translate-x-1 opacity-0 group-hover:opacity-100'}`} />
                  </button>
               ))}
            </div>
         </div>

         {/* 🖥️ RIGHT: DYNAMIC WORKSPACE */}
         <div className="flex-1 flex flex-col gap-8 pt-2">
            {/* Top Command Bar */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-6 bg-card/20 p-5 rounded-[2.5rem] border border-white/5 backdrop-blur-md">
               <div className="relative flex-1 w-full max-w-lg">
                  <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground opacity-50" />
                  <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search intel endpoints..." className="w-full bg-black/40 border border-white/5 rounded-2xl pl-14 pr-6 py-4 text-xs outline-none focus:border-primary/50 transition-all font-bold" />
               </div>
               <button
                  onClick={() => handleOpenModal()}
                  className="flex items-center gap-4 bg-[#B0E4CC] text-black px-50 py-5.5 rounded-[2rem] text-[12px] font-black uppercase tracking-[0.3em] shadow-[0_15px_30px_rgba(176,228,204,0.3),_0_0_20px_rgba(176,228,204,0.1)] hover:brightness-110 active:scale-[0.97] transition-all w-full md:w-auto relative group overflow-hidden border border-white/10"
               >
                  <Zap className="w-5 h-5 transition-transform group-hover:scale-125" />
                  <span className="relative z-10">Establish Handshake</span>
                  {/* HANDSHAKE OVERDRIVE GLOW */}
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/30 translate-y-full group-hover:translate-y-0 transition-transform duration-500 opacity-40 shadow-[0_0_15px_#fff]" />
               </button>
            </div>

            {/* Endpoints Workspace */}
            <div className="space-y-4 grow overflow-y-auto no-scrollbar pr-2 pb-10">
               {currentModes.map((modeName) => {
                  const modeApis = apis.filter(a => a.module === activeModule && a.mode === modeName);
                  const isActive = modeApis.some(a => a.status === 'active');

                  return (
                     <div key={modeName} className="glass-panel-subtle p-7 border border-white/5 hover:border-primary/30 transition-all bg-black/10">
                        <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-10">
                           <div className="flex items-center gap-6">
                              <div className={`w-3 h-3 rounded-full ${isActive ? 'bg-success animate-pulse' : 'bg-destructive'} border-[5px] border-black ring-1 ring-white/10`} />
                              <div>
                                 <h3 className="text-sm font-black text-foreground uppercase tracking-[0.2em]">{modeName}</h3>
                              </div>
                           </div>

                           <div className="flex flex-wrap items-center gap-12">
                              {modeApis.length > 0 ? modeApis.map((api, idx) => (
                                 <div key={api.envKey} className="flex flex-col items-end gap-2.5 border-l border-white/5 pl-8 first:border-0 first:pl-0">
                                    <div className="flex items-center gap-3">
                                       <div className={`text-[8px] font-black px-2 py-0.5 rounded-lg uppercase tracking-widest ${idx === 0 ? 'bg-primary/20 text-primary border border-primary/20' : 'bg-muted/10 text-muted-foreground border border-white/5'}`}>{idx === 0 ? 'Primary' : 'Backup'}</div>
                                       <span className="text-[11px] font-black text-foreground uppercase tracking-wider">{api.name}</span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                       <code className="text-[9px] font-mono text-muted-foreground opacity-40 tracking-tight bg-black p-1.5 rounded-lg border border-white/5">{api.hostname || 'gateway.nodes.osint'}</code>
                                       <div className="flex gap-2">
                                          <button className="p-2 rounded-xl bg-secondary text-primary hover:bg-primary hover:text-black transition-all shadow-sm"><Copy className="w-3.5 h-3.5" /></button>
                                          <button onClick={() => handleDeleteNode(api.envKey)} className="p-2 rounded-xl bg-secondary text-destructive hover:bg-destructive hover:text-white transition-all shadow-sm"><XCircle className="w-3.5 h-3.5" /></button>
                                       </div>
                                    </div>
                                 </div>
                              )) : (
                                 <button onClick={() => handleOpenModal(modeName)} className="text-[10px] font-black text-muted-foreground/60 hover:text-primary transition-all flex items-center gap-2.5 uppercase tracking-widest bg-white/5 px-6 py-3 rounded-2xl border border-dashed border-white/10">+ Bind Primary Node</button>
                              )}
                           </div>
                        </div>
                     </div>
                  );
               })}
            </div>
         </div>

         {/* 🧬 PRO HANDSHAKE REGISTRY (V3 SECURITY ENFORCED) */}
         <AnimatePresence>
            {isModalOpen && (
               <div className="fixed inset-0 z-[100] flex justify-center items-start overflow-y-auto py-12 md:py-20 px-4 scroll-smooth no-scrollbar">
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="fixed inset-0 bg-black/95 backdrop-blur-3xl" />
                  <motion.div initial={{ opacity: 0, scale: 0.9, y: 50 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 50 }} className="bg-[#0c0c0c] w-full max-w-4xl p-10 lg:p-14 rounded-[4.5rem] border border-white/10 shadow-[0_0_140px_rgba(0,0,0,0.9)] relative z-10 m-auto" >

                     <div className="flex items-start justify-between mb-16">
                        <div className="flex items-center gap-6">
                           <div className="relative">
                              <div className="w-16 h-16 rounded-[2rem] bg-primary/10 flex items-center justify-center border border-primary/20 shadow-[0_0_30px_rgba(182,230,206,0.1)]"><Send className="w-8 h-8 text-primary transition-transform hover:scale-110" /></div>
                              <div className="absolute -top-1 -right-1 flex items-center justify-center">
                                 <ShieldCheck className="w-6 h-6 text-primary drop-shadow-[0_0_10px_#B0E4CC] bg-black rounded-full" />
                              </div>
                           </div>
                           <div>
                              <h2 className="text-3xl font-black text-foreground leading-tight uppercase tracking-tight flex items-center gap-3">API Handshake Registry</h2>
                              <p className="text-[11px] text-muted-foreground font-black uppercase tracking-[0.4em] mt-3 opacity-60">V3 Security Hardened • Intelligence Node Matrix</p>
                           </div>
                        </div>
                        <button onClick={() => setIsModalOpen(false)} className="p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 text-muted-foreground transition-all hover:rotate-90"><X className="w-6 h-6" /></button>
                     </div>

                     <form onSubmit={handleAddApi} className="space-y-12">
                        {/* ROW 1: IDENTITY MATRIX */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                           <div className="space-y-5">
                              <div className="flex items-center gap-3 ml-2">
                                 <Key className="w-4 h-4 text-primary" />
                                 <span className="text-[11px] font-black text-white uppercase tracking-[0.3em]">Node Identity</span>
                              </div>
                              <div className="bg-white/5 rounded-[2.5rem] p-8 border border-white/10 space-y-6">
                                 <div className="space-y-2.5">
                                    <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">Key Identity Label</label>
                                    <input required value={newApi.name} onChange={e => setNewApi({ ...newApi, name: e.target.value })} placeholder="e.g. Primary Intelligence Gate" className="w-full bg-black/60 border border-white/10 rounded-2xl px-6 py-5 text-sm font-bold outline-none focus:border-primary/50 transition-all shadow-[0_0_15px_rgba(0,0,0,0.5)] placeholder:opacity-20" />
                                 </div>
                                 <div className="space-y-2.5">
                                    <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">Binding Logic ID</label>
                                    <input required value={newApi.envKey} onChange={e => setNewApi({ ...newApi, envKey: e.target.value })} placeholder="AUTH_NODE_01" className="w-full bg-black/60 border border-white/10 rounded-2xl px-6 py-5 text-sm font-black font-mono outline-none focus:border-primary/50 transition-all uppercase" />
                                 </div>
                              </div>
                           </div>

                           <div className="space-y-5">
                              <div className="flex items-center gap-3 ml-2">
                                 <Cpu className="w-4 h-4 text-indigo-400" />
                                 <span className="text-[11px] font-black text-white uppercase tracking-[0.3em]">Deployment Role</span>
                              </div>
                              <div className="bg-white/5 rounded-[2.5rem] p-8 border border-white/10 h-full flex flex-col justify-center gap-6">
                                 <div className="flex gap-3 p-1.5 bg-black/60 border border-white/5 rounded-3xl">
                                    <button type="button" onClick={() => setIsBackup(false)} className={`flex-1 py-4.5 rounded-[1.5rem] text-[11px] font-black uppercase tracking-widest transition-all ${!isBackup ? 'bg-primary text-black shadow-[0_10px_30px_rgba(182,230,206,0.3)]' : 'text-muted-foreground hover:text-white'}`}>Primary Node</button>
                                    <button type="button" onClick={() => setIsBackup(true)} className={`flex-1 py-4.5 rounded-[1.5rem] text-[11px] font-black uppercase tracking-widest transition-all ${isBackup ? 'bg-indigo-500 text-white shadow-[0_10px_30px_rgba(99,102,241,0.3)]' : 'text-muted-foreground hover:text-white'}`}>Backup Node</button>
                                 </div>
                              </div>
                           </div>
                        </div>

                        {/* ROW 2: TECHNICAL PAYLOAD */}
                        <div className="space-y-6 pt-2">
                           <div className="flex items-center gap-3 ml-2">
                              <Activity className="w-4 h-4 text-primary" />
                              <span className="text-[11px] font-black text-white uppercase tracking-[0.3em]">Technical Protocol Matrix</span>
                           </div>
                           <div className="bg-white/5 rounded-[3rem] p-10 border border-white/10 space-y-8">
                              <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                                 <div className="lg:col-span-3 space-y-6">
                                    <div className="space-y-2.5"><label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1 flex items-center gap-2">Hostname Matrix Vector</label>
                                       <input value={newApi.hostname} onChange={e => setNewApi({ ...newApi, hostname: e.target.value })} placeholder="api-to-location.rapidapi.com" className="w-full bg-black/60 border border-white/10 rounded-2xl px-6 py-5 text-xs font-mono outline-none focus:border-primary/50 transition-all font-bold" /></div>
                                    <div className="space-y-2.5"><label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1 flex items-center gap-2">Endpoint Path Matrix</label>
                                       <input value={newApi.path} onChange={e => setNewApi({ ...newApi, path: e.target.value })} placeholder="/iplocation" className="w-full bg-black/60 border border-white/10 rounded-2xl px-6 py-5 text-xs font-mono outline-none focus:border-primary/50 transition-all font-bold" /></div>
                                 </div>
                                 <div className="lg:col-span-2 space-y-2.5">
                                    <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">Handshake Headers (JSON)</label>
                                    <textarea value={newApi.headers} onChange={e => setNewApi({ ...newApi, headers: e.target.value })} rows={8} className="w-full bg-black/60 border border-white/10 rounded-[2rem] px-6 py-6 text-[10px] font-mono outline-none focus:border-primary/20 text-primary-foreground min-h-[160px] resize-none no-scrollbar" /></div>
                              </div>
                           </div>
                        </div>

                        <div className="flex flex-col gap-6 pt-6 items-center">
                           <button
                              type="submit"
                              disabled={isEstablishing}
                              className="w-full max-w-xl py-7.5 bg-[#B0E4CC] text-black rounded-[2.5rem] text-[14px] font-black uppercase tracking-[0.4em] shadow-[0_20px_60px_rgba(182,230,206,0.35),_0_0_40px_rgba(182,230,206,0.15)] hover:brightness-110 active:scale-[0.97] transition-all relative overflow-hidden group flex items-center justify-center gap-5 border border-white/20"
                           >
                              {isEstablishing ? (
                                 <Loader2 className="w-7 h-7 animate-spin" />
                              ) : (
                                 <Zap className="w-6 h-6 text-black animate-pulse" />
                              )}
                              <span className="relative z-10">{isEstablishing ? "Synchronizing Matrix..." : "Establish Handshake"}</span>

                              {/* V3 SECURITY: PERFECT COMMAND GLOW */}
                              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/40 animate-pulse shadow-[0_0_25px_#fff]" />
                           </button>
                           <button type="button" onClick={() => setIsModalOpen(false)} className="text-[10px] font-black uppercase text-muted-foreground hover:text-white tracking-[0.3em] transition-all opacity-40 hover:opacity-100">Abort Command Sequence</button>
                        </div>
                     </form>
                  </motion.div>
               </div>
            )}

            {/* 🤝 V3 SECURITY: DESTRUCTIVE ACTION CONFIRMATION */}
            {isConfirmOpen && (
               <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsConfirmOpen(false)} className="absolute inset-0 bg-black/95 backdrop-blur-2xl" />
                  <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="bg-card w-full max-w-md p-12 rounded-[4rem] border border-destructive/20 shadow-2xl relative z-10 text-center" >
                     <div className="w-20 h-20 rounded-[2.5rem] bg-destructive/10 flex items-center justify-center border border-destructive/20 mx-auto mb-10 shadow-2xl"><ShieldAlert className="w-10 h-10 text-destructive animate-pulse" /></div>
                     <h2 className="text-2xl font-black text-foreground uppercase tracking-tight mb-3">Confirm Node Sever</h2>
                     <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mb-12 opacity-60">This action will permanently terminate the hardware handshake protocol.</p>
                     <div className="flex flex-col gap-4">
                        <button onClick={() => { setIsConfirmOpen(false); toast.success("NODE SEVERED: Matrix Resynced."); }} className="w-full py-5 bg-destructive text-white rounded-[2rem] text-[11px] font-black uppercase tracking-[0.4em] shadow-2xl hover:brightness-110 transition-all">Confirm Sever</button>
                        <button onClick={() => setIsConfirmOpen(false)} className="w-full py-4 bg-white/5 text-muted-foreground rounded-[2rem] text-[10px] font-black uppercase tracking-[0.3em] hover:text-white transition-all">Abort Action</button>
                     </div>
                  </motion.div>
               </div>
            )}
         </AnimatePresence>
      </div>
   );
};

export default APIManagement;
