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
   const [isBackup, setIsBackup] = useState(false);
   const [isEstablishing, setIsEstablishing] = useState(false);
   const [selectedApiId, setSelectedApiId] = useState<string | null>(null);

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

   const stats = [
      { label: "Total Node Vectors", value: apis.length, icon: Network, color: "text-primary" },
      { label: "Active Connections", value: apis.filter(a => a.status === 'active').length, icon: Zap, color: "text-green-400" },
      { label: "System Uptime", value: "99.99%", icon: Activity, color: "text-blue-400" },
      { label: "Average Latency", value: "42ms", icon: Cpu, color: "text-purple-400" },
   ];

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
      const safeName = sanitizeNodeInput(newApi.name || "");
      const safeHostname = sanitizeNodeInput(newApi.hostname || "");
      const safePath = sanitizeNodeInput(newApi.path || "");

      if (safeName && newApi.envKey && safeHostname) {
         setIsEstablishing(true);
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
                     className="bg-primary hover:bg-primary/90 text-black px-8 py-6 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-primary/20 group h-auto w-full sm:w-auto"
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
                              <Card className="bg-[#111111]/40 border-white/5 p-6 backdrop-blur-xl hover:border-primary/20 transition-all group">
                                 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                    <div className="flex items-center gap-5">
                                       <div className={`w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10 ${isActive ? 'text-primary' : 'text-destructive'}`}>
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
                                                   <Badge variant={i === 0 ? "default" : "secondary"} className="text-[8px] px-1.5 py-0 uppercase tracking-tighter">
                                                      {i === 0 ? 'Primary' : 'Backup'}
                                                   </Badge>
                                                   <span className="text-[10px] font-bold text-white uppercase tracking-wider">{api.name}</span>
                                                </div>
                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                   <button className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-primary transition-colors">
                                                      <Copy className="w-3 h-3" />
                                                   </button>
                                                   <button onClick={() => handleDeleteNode(api.envKey)} className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-destructive transition-colors">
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
                                             className="flex items-center gap-3 px-6 py-3 rounded-2xl border border-dashed border-white/10 text-[9px] font-bold text-muted-foreground hover:text-primary hover:border-primary/50 transition-all uppercase tracking-widest bg-white/5"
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
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-black/80 backdrop-blur-xl" />
                  <motion.div 
                     initial={{ opacity: 0, scale: 0.95, y: 20 }} 
                     animate={{ opacity: 1, scale: 1, y: 0 }} 
                     exit={{ opacity: 0, scale: 0.95, y: 20 }} 
                     className="bg-[#0c0c0c] w-full max-w-2xl rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10 overflow-hidden"
                  >
                     <div className="p-8 sm:p-10">
                        <div className="flex items-start justify-between mb-8">
                           <div className="flex items-center gap-5">
                              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20">
                                 <Send className="w-6 h-6 text-primary" />
                              </div>
                              <div>
                                 <h2 className="text-xl font-black text-white uppercase tracking-tight">API Handshake</h2>
                                 <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.2em] mt-1">Intelligence Node Matrix Configuration</p>
                              </div>
                           </div>
                           <button onClick={() => setIsModalOpen(false)} className="p-2 rounded-xl hover:bg-white/5 text-muted-foreground transition-all">
                              <X className="w-5 h-5" />
                           </button>
                        </div>

                        <form onSubmit={handleAddApi} className="space-y-8">
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <div className="space-y-4">
                                 <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Node Identity</label>
                                    <Input required value={newApi.name} onChange={e => setNewApi({ ...newApi, name: e.target.value })} placeholder="e.g. Primary Gate" className="bg-white/5 border-white/10 rounded-xl h-12 text-xs font-bold" />
                                 </div>
                                 <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Binding Key (ENV)</label>
                                    <Input required value={newApi.envKey} onChange={e => setNewApi({ ...newApi, envKey: e.target.value })} placeholder="AUTH_KEY_01" className="bg-white/5 border-white/10 rounded-xl h-12 text-xs font-mono uppercase" />
                                 </div>
                              </div>
                              <div className="space-y-4">
                                 <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Deployment Role</label>
                                    <div className="flex p-1 bg-white/5 rounded-xl border border-white/10">
                                       <button type="button" onClick={() => setIsBackup(false)} className={`flex-1 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${!isBackup ? 'bg-primary text-black' : 'text-muted-foreground hover:text-white'}`}>Primary</button>
                                       <button type="button" onClick={() => setIsBackup(true)} className={`flex-1 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${isBackup ? 'bg-indigo-500 text-white' : 'text-muted-foreground hover:text-white'}`}>Backup</button>
                                    </div>
                                 </div>
                                 <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Protocol Type</label>
                                    <Badge className="bg-primary/10 text-primary border-primary/20 w-fit block py-3 px-6 h-12 flex items-center justify-center rounded-xl text-xs font-mono">REST / HTTPS</Badge>
                                 </div>
                              </div>
                           </div>

                           <div className="space-y-4">
                              <div className="space-y-2">
                                 <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Technical Endpoints</label>
                                 <div className="space-y-2">
                                    <Input value={newApi.hostname} onChange={e => setNewApi({ ...newApi, hostname: e.target.value })} placeholder="api.osint-matrix.com" className="bg-white/5 border-white/10 rounded-xl h-11 text-[11px] font-mono" />
                                    <Input value={newApi.path} onChange={e => setNewApi({ ...newApi, path: e.target.value })} placeholder="/v1/identity-lookup" className="bg-white/5 border-white/10 rounded-xl h-11 text-[11px] font-mono" />
                                 </div>
                              </div>
                           </div>

                           <div className="flex flex-col gap-4 pt-4">
                              <Button
                                 type="submit"
                                 disabled={isEstablishing}
                                 className="w-full py-7 bg-primary hover:bg-primary/90 text-black rounded-2xl text-[12px] font-black uppercase tracking-[0.3em] shadow-xl shadow-primary/20"
                              >
                                 {isEstablishing ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                 ) : (
                                    <Zap className="w-4 h-4 mr-2" />
                                 )}
                                 {isEstablishing ? "SYNCHRONIZING..." : "ESTABLISH HANDSHAKE"}
                              </Button>
                              <button type="button" onClick={() => setIsModalOpen(false)} className="text-[9px] font-bold uppercase text-muted-foreground hover:text-white tracking-widest transition-all opacity-60">Abort Protocol</button>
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