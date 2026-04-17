import { useState, useEffect, useMemo } from "react";
import { 
  Zap, Search, Activity, Settings2, Plus, 
  Trash2, RefreshCw, Lock, Globe, 
  X, Eye, ChevronDown, Database,
  Network, Cpu, Layers, Server, Radio,
  ShieldCheck, ArrowUpRight, ActivitySquare,
  Key
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { apiModules } from "../../config/api-registry";
import { supabase } from "@/lib/supabase";

// --- TYPES ---
type NodeStatus = 'CONNECTED' | 'DISCONNECTED' | 'PENDING' | 'ERROR';

interface Node {
  id: string;
  name: string;
  module: string;
  action: string;
  status: NodeStatus;
  latency: number | null;
  key: string;
  auth_type?: string;
  created_at?: string;
}

const APIManagement = () => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [dbModules, setDbModules] = useState<any[]>([]);
  const [reportsStats, setReportsStats] = useState<any>(null);

  const fetchData = async () => {
    try {
      const { data: nodesData } = await supabase.from('api_nodes').select('*');
      if (nodesData) setNodes(nodesData);
      
      const { data: mData } = await supabase.from('modules').select('*');
      if (mData) setDbModules(mData);

      const res = await fetch('/api/admin/reports-stats');
      if (res.ok) setReportsStats(await res.json());
    } catch (e: any) {
      console.error("Matrix Sync Error", e);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const interval = setInterval(() => {
      if (isMounted) fetchData();
    }, 15000);
    fetchData();
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const allModules = useMemo(() => {
    const base = apiModules.map(m => m.name.toUpperCase());
    const fromDb = dbModules.map(m => m.label.toUpperCase());
    return Array.from(new Set([...base, ...fromDb]));
  }, [dbModules]);

  const filteredNodes = useMemo(() => {
    return nodes.filter(n => {
      const matchesSearch = n.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           n.module.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = selectedCategory === "ALL" || n.module.toUpperCase() === selectedCategory.toUpperCase();
      return matchesSearch && matchesCategory;
    });
  }, [nodes, searchTerm, selectedCategory]);

  const stats = [
    { label: "Neural Vectors", value: nodes.length, icon: Layers, hue: "#a8f0c6" },
    { label: "Active Uplinks", value: nodes.filter(n => n.status === 'CONNECTED').length, icon: Activity, hue: "#10b981" },
    { label: "Operational Load", value: reportsStats?.totalQueries || "152.4K", icon: Server, hue: "#3b82f6" },
    { label: "System Latency", value: reportsStats?.avgLatency ? `${Math.round(reportsStats.avgLatency)}ms` : "45ms", icon: Radio, hue: "#f59e0b" },
  ];

  return (
    <div className="flex flex-col h-full w-full bg-transparent overflow-hidden selection:bg-primary/30 font-['Outfit',sans-serif]">
      {/* COMPACT HUD STYLES */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&family=JetBrains+Mono:wght@400;700&display=swap');
        
        .glass-hud {
          background: rgba(13, 13, 18, 0.45);
          backdrop-filter: blur(15px);
          border: 1px solid rgba(255, 255, 255, 0.04);
        }

        .cyber-scroll::-webkit-scrollbar { width: 3px; }
        .cyber-scroll::-webkit-scrollbar-track { background: transparent; }
        .cyber-scroll::-webkit-scrollbar-thumb { background: rgba(168, 240, 198, 0.1); border-radius: 10px; }

        .stat-card-gradient {
          background: linear-gradient(135deg, rgba(255,255,255,0.02) 0%, transparent 100%);
        }
      `}</style>

      {/* 1. COMPACT TELEMETRY */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 lg:p-6 pb-0">
        {stats.map((stat, i) => (
          <motion.div 
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-hud stat-card-gradient rounded-2xl p-4 border border-white/5 relative overflow-hidden group"
          >
            <div className="flex items-center gap-4 relative z-10">
              <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10">
                <stat.icon size={18} style={{ color: stat.hue }} />
              </div>
              <div>
                <p className="text-[8px] font-black uppercase tracking-[0.2em] text-white/20 mb-0.5">{stat.label}</p>
                <div className="text-xl font-bold tracking-tight text-white/90 font-['JetBrains_Mono']">{stat.value}</div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* 2. DENSE OPERATIONAL WORKSPACE */}
      <div className="flex flex-col lg:flex-row gap-4 p-4 lg:p-6 flex-1 min-h-0">
        
        {/* SIDEBAR: SLIM MODULE REGISTRY */}
        <aside className="w-full lg:w-60 flex flex-col gap-3">
          <div className="glass-hud rounded-[2rem] p-4 flex flex-col h-full border border-white/5">
            <div className="flex items-center gap-2 mb-6 px-1">
               <Database size={14} className="text-primary/60" />
               <h2 className="text-[9px] font-black uppercase tracking-[0.2em] text-white/40">Module Registry</h2>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 cyber-scroll space-y-1">
              <button 
                onClick={() => setSelectedCategory("ALL")}
                className={`w-full group px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-between ${selectedCategory === "ALL" ? 'bg-primary/90 text-black shadow-lg shadow-primary/10' : 'text-white/30 hover:bg-white/5 hover:text-white'}`}
              >
                <span className="flex items-center gap-2">Global</span>
                <Globe size={12} className="opacity-40" />
              </button>

              {allModules.map(mod => (
                <button 
                  key={mod}
                  onClick={() => setSelectedCategory(mod)}
                  className={`w-full group px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all gap-2 flex items-center ${selectedCategory === mod ? 'bg-white/5 text-primary border border-primary/20' : 'text-white/20 hover:bg-white/5 hover:text-white'}`}
                >
                  <div className={`w-1 h-1 rounded-full transition-all ${selectedCategory === mod ? 'bg-primary' : 'bg-white/10 group-hover:bg-white/30'}`} />
                  <span className="truncate">{mod}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* MAIN: DENSE VECTOR HUB */}
        <main className="flex-1 flex flex-col gap-4 min-w-0">
          
          {/* COMPACT CONTROL BAR */}
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsAddModalOpen(true)}
              className="px-6 h-11 bg-primary/90 text-black rounded-xl font-bold text-[10px] uppercase tracking-[0.2em] flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all shadow-xl shadow-primary/5"
            >
              <Zap size={14} fill="black" /> 
              Initial Handshake
            </button>
            <div className="relative flex-1 group">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/10 group-focus-within:text-primary transition-colors" />
              <input 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="PROBE VECTORS..."
                className="w-full bg-white/[0.02] border border-white/5 rounded-xl pl-12 h-11 text-[10px] font-bold tracking-widest uppercase focus:border-primary/20 outline-none transition-all placeholder:text-white/5"
              />
            </div>
          </div>

          {/* DENSE VECTOR LIST */}
          <div className="flex-1 overflow-y-auto pr-2 cyber-scroll space-y-2.5">
            <AnimatePresence mode="popLayout">
              {filteredNodes.length > 0 ? filteredNodes.map(node => (
                <motion.div
                  key={node.id}
                  layout
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="glass-hud rounded-2xl p-4 border border-white/5 group hover:border-white/10 transition-all cursor-pointer"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
                    {/* ID SECTION */}
                    <div className="flex items-center gap-4 min-w-[220px]">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${node.status === 'CONNECTED' ? 'bg-primary/5 border-primary/20 text-primary' : 'bg-red-500/5 border-red-500/20 text-red-500'}`}>
                        <Radio size={16} />
                      </div>
                      <div className="overflow-hidden">
                        <div className="flex items-center gap-2 mb-0.5">
                           <h3 className="text-xs font-bold text-white/90 truncate uppercase tracking-tight">{node.name}</h3>
                           <div className={`w-1.5 h-1.5 rounded-full ${node.status === 'CONNECTED' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-red-500'}`} />
                        </div>
                        <p className="text-[8px] font-bold text-white/20 uppercase tracking-[0.15em] flex items-center gap-1">
                          {node.module} <span className="opacity-50">|</span> {node.action}
                        </p>
                      </div>
                    </div>

                    {/* DATA SECTION (HORIZONTALLY ALIGNED) */}
                    <div className="flex-1 flex items-center gap-8 border-l border-white/5 pl-6">
                      <div className="hidden xl:block min-w-[150px]">
                        <p className="text-[7px] font-black text-white/10 uppercase tracking-[0.1em] mb-1">Authorization Vector</p>
                        <div className="flex items-center gap-2 text-[10px] font-['JetBrains_Mono'] text-white/30">
                          <Key size={10} className="opacity-30" />
                          <span>{node.key.substring(0, 12)}...</span>
                        </div>
                      </div>
                      <div>
                        <p className="text-[7px] font-black text-white/10 uppercase tracking-[0.1em] mb-0.5">Link Ping</p>
                        <div className="text-sm font-bold text-primary/80 font-['JetBrains_Mono']">
                          {node.latency ? `${node.latency}ms` : '---'}
                        </div>
                      </div>
                    </div>

                    {/* ACTION SECTION */}
                    <div className="flex items-center gap-2 ml-auto">
                      <button className="w-8 h-8 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-lg border border-white/5 text-white/30 hover:text-white" title="Sync">
                        <RefreshCw size={14} />
                      </button>
                      <button className="w-8 h-8 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-lg border border-white/5 text-white/30 hover:text-primary" title="Edit">
                        <Settings2 size={14} />
                      </button>
                      <button className="h-8 px-4 bg-red-500/5 hover:bg-red-500/20 border border-red-500/20 text-red-500 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all">
                        Sever
                      </button>
                    </div>
                  </div>
                </motion.div>
              )) : (
                <div className="h-40 rounded-3xl border border-dashed border-white/5 flex flex-col items-center justify-center gap-3 text-white/10">
                   <ActivitySquare size={32} />
                   <p className="text-[9px] font-black uppercase tracking-[0.3em]">No Active Intelligence Vectors</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* ULTRA-SLIM FOOTER */}
      <footer className="h-8 border-t border-white/5 px-6 flex items-center justify-between text-[7px] font-black uppercase tracking-[0.3em] text-white/10 bg-black/30">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5"><div className="w-1 h-1 rounded-full bg-emerald-500" /> Matrix: Operational</div>
          <div className="font-['JetBrains_Mono']">Link v4.12</div>
        </div>
        <div>Central Command &copy; 2026 Alpha</div>
      </footer>
    </div>
  );
};

export default APIManagement;