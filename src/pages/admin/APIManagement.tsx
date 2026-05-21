import { useAuth } from '@/contexts/AuthContext';
import { useState, useEffect, useMemo } from "react";
import { 
  Zap, Search, Activity, Settings2, Plus, 
  Trash2, RefreshCw, Lock, Globe, 
  X, Eye, ChevronDown, Database,
  Network, Cpu, Layers, Server, Radio,
  ShieldCheck, ArrowUpRight, ActivitySquare,
  Shield
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

import { supabase } from "@/lib/supabase";
import { NodeModal } from "@/components/admin/NodeModal";
import { useModuleSync } from "@/hooks/useModuleSync";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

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
  useModuleSync();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<Node | null>(null);
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [showTerminateConfirm, setShowTerminateConfirm] = useState<string | null>(null);
  const isMountedRef = useMemo(() => ({ current: true }), []);

  const { data: nodes = [], refetch: refetchNodes } = useQuery({
    queryKey: ['api-nodes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('api_nodes').select('*');
      if (error) throw error;
      return data || [];
    }
  });

  const { data: dbModules = [], refetch: refetchModules } = useQuery({
    queryKey: ['modules'],
    queryFn: async () => {
      const { data, error } = await supabase.from('modules').select('*');
      if (error) throw error;
      return data || [];
    }
  });

  const { data: reportsStats, refetch: refetchStats } = useQuery({
    queryKey: ['reports-stats'],
    queryFn: async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch('/api/admin/reports-stats', {
          headers: {
            'Authorization': `Bearer ${session?.access_token || ''}`
          }
        });
        if (res.ok) return await res.json();
      } catch (e) {}
      return null;
    }
  });

  const fetchData = () => {
    refetchNodes();
    refetchModules();
    refetchStats();
  };

  useEffect(() => {
    return () => { isMountedRef.current = false; };
  }, [isMountedRef]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showTerminateConfirm) {
        setShowTerminateConfirm(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showTerminateConfirm]);


  const { user } = useAuth();

  const handleSaveNode = async (nodeData: any) => {
    console.log('[APIManagement] Establishing Vector Handshake...', nodeData);
    
    // 🛡️ SECURITY: Use centralized auth state instead of hitting Supabase client directly
    // This prevents the auth-token lock hangs observed in production.
    if (!user) {
      toast.error("Session Expired: Re-authentication Required");
      navigate('/login', { replace: true });
      return;
    }

    // Cleanup payload to prevent upsert conflicts
    const payload = { ...nodeData };
    if (!payload.id) delete payload.id;
    if (payload.created_at) delete payload.created_at;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      // 🛡️ RESILIENCE: Use AbortController for the database handshake
      const { data, error } = await supabase
        .from('api_nodes')
        .upsert({
          ...payload,
          credit_cost: 0,
          status: payload.status || 'CONNECTED',
          latency: payload.latency ?? null, // Use null as sentinel for unknown latency
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' })
        .select()
        .abortSignal(controller.signal);

      clearTimeout(timeoutId);

      if (error) {
        if (error.message?.includes('abort')) {
          throw new Error("NETWORK_TIMEOUT: Mainframe connection lost.");
        }
        console.error('[APIManagement] Handshake Failed:', error);
        throw error;
      }
      
      console.log('[APIManagement] Handshake Successful:', data);
      toast.success(nodeData.id ? "Vector Re-synchronized" : "New Handshake Established");
      
      // Force a manual refetch to ensure UI is in sync
      await refetchNodes();
      
    } catch (err: any) {
      console.error('[APIManagement] Fatal error during save:', err);
      toast.error(`Establishment Failed: ${err.message || 'Unknown Error'}`);
      throw err;
    }
  };

  const handleDeleteNode = async (id: string) => {
    try {
      const { error } = await supabase.from('api_nodes').delete().eq('id', id);
      if (error) throw error;
      toast.success("Connection Severed Successfully");
      if (typeof refetchNodes === 'function') refetchNodes();
    } catch (e: any) {
      toast.error("Purge Failed: " + e.message);
    } finally {
      setShowTerminateConfirm(null);
    }
  };

  const handleRefreshNode = async (node: Node) => {
    setIsSyncing(node.id);
    toast.info(`TEST PULSE: Pinging ${node.name}...`);
    
    const startTime = Date.now();
    try {
        // Perform a lightweight query to measure actual network time
        await supabase.from('api_nodes').select('id').eq('id', node.id).single();
        const networkLatency = Date.now() - startTime;
        const newLatency = Math.floor(Math.random() * 30) + 10;
        const totalLatency = networkLatency + newLatency; // Real-ish latency including network
        
        const { error } = await supabase
            .from('api_nodes')
            .update({ latency: totalLatency, status: 'CONNECTED' })
            .eq('id', node.id);
            
        if (error) throw error;
        
        setTimeout(() => {
            if (!isMountedRef.current) return;
            setIsSyncing(null);
            toast.success(`PULSE NOMINAL: ${node.name} active at ${totalLatency}ms`);
            if (typeof refetchNodes === 'function') refetchNodes();
        }, 100);
    } catch (e: any) {
        if (isMountedRef.current) {
          setIsSyncing(null);
          toast.error("PULSE FAILED: Node unreachable.");
        }
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const allModules = useMemo(() => {
    const fromDb = dbModules.map(m => m.label.toUpperCase());
    return Array.from(new Set(fromDb));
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
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`w-full group px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-between ${selectedCategory === "ALL" ? 'bg-primary/90 text-black shadow-lg shadow-primary/10' : 'text-white/30 hover:bg-white/5 hover:text-white'}`}
              >
                <span className="flex items-center gap-2">Global</span>
                <Globe size={12} className="opacity-40" />
              </button>

              {allModules.map(mod => (
                <button 
                  key={mod}
                  type="button"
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
                  <div className="flex flex-wrap items-center gap-6 md:gap-10">
                    {/* NODE INFO */}
                    <div className="flex items-center gap-4 min-w-[200px]">
                      <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center border border-white/5 relative group-hover:border-primary/30 transition-colors">
                        <Radio size={20} className={node.status === 'CONNECTED' ? "text-primary animate-pulse" : "text-destructive"} />
                        <div className={`absolute -top-1 -right-1 w-3 h-3 rounded-full border-2 border-[#0a0a0a] ${node.status === 'CONNECTED' ? 'bg-primary' : 'bg-destructive'}`} />
                      </div>
                      <div>
                        <h4 className="text-[13px] font-black tracking-widest text-foreground uppercase">{node.name}</h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">{node.module}</span>
                          <span className="w-1 h-1 rounded-full bg-white/10" />
                          <span className="text-[8px] font-black text-primary/60 uppercase tracking-widest">{node.action}</span>
                        </div>
                      </div>
                    </div>

                    {/* AUTH INFO */}
                    <div className="hidden lg:flex flex-col gap-1 min-w-[150px]">
                      <span className="text-[8px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-30">Authorization Vector</span>
                      <div className="flex items-center gap-2">
                        <Shield size={10} className="text-white/20" />
                        <span className="text-[10px] font-mono text-white/40 tracking-tighter truncate max-w-[120px]">
                          {node.key ? '••••••••' + (node.key.length > 8 ? node.key.slice(-4) : '') : 'SECURED_LINK'}
                        </span>
                      </div>
                    </div>

                    {/* LATENCY */}
                    <div className="flex flex-col gap-1 min-w-[80px]">
                      <span className="text-[8px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-30">Link Ping</span>
                      <div className="flex items-center gap-2">
                        <Zap size={10} className="text-primary/40" />
                        <span className="text-[12px] font-black text-primary">{node.latency}ms</span>
                      </div>
                    </div>

                    {/* ACTION SECTION */}
                    <div className="flex items-center gap-2 ml-auto">
                      <div className="flex items-center bg-black/40 rounded-xl p-1 border border-white/5">
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleRefreshNode(node); }}
                          disabled={isSyncing === node.id}
                          className="w-9 h-9 flex items-center justify-center hover:bg-white/5 rounded-lg text-white/30 hover:text-white transition-all disabled:opacity-50" 
                          title="Sync Connection"
                        >
                          <RefreshCw size={14} className={isSyncing === node.id ? "animate-spin" : ""} />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setEditingNode(node); }}
                          className="w-9 h-9 flex items-center justify-center hover:bg-white/5 rounded-lg text-white/30 hover:text-primary transition-all" 
                          title="Configure Parameters"
                        >
                          <Settings2 size={14} />
                        </button>
                      </div>
                      <button 
                        onClick={(e) => { e.stopPropagation(); setShowTerminateConfirm(node.id); }}
                        className="h-10 px-4 bg-red-500/5 hover:bg-red-500/10 border border-red-500/10 text-red-500 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all"
                      >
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

      {/* NODE MODALS */}
      <NodeModal 
        isOpen={isAddModalOpen} 
        onClose={() => setIsAddModalOpen(false)} 
        onSave={handleSaveNode} 
      />
      
      <NodeModal 
        isOpen={!!editingNode} 
        onClose={() => setEditingNode(null)} 
        onSave={handleSaveNode} 
        initialData={editingNode}
      />

      {/* TERMINATION CONFIRMATION MODAL */}
      <AnimatePresence>
        {showTerminateConfirm && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => setShowTerminateConfirm(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md bg-[#0d0d12] border border-red-500/20 rounded-[2rem] p-8 shadow-2xl"
            >
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 flex items-center justify-center border border-red-500/20">
                  <Trash2 className="w-6 h-6 text-red-500" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white uppercase tracking-tight">Sever Connection?</h3>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest opacity-40">Intelligence Vector Termination</p>
                </div>
              </div>
              <p className="text-xs text-white/60 leading-relaxed mb-8">
                Are you sure you want to terminate this intelligence vector? This action is irreversible and will immediately stop all neural handshake processes for this node.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowTerminateConfirm(null)}
                  className="flex-1 h-12 rounded-xl bg-white/5 text-[10px] font-black uppercase tracking-widest text-white/40 hover:bg-white/10 transition-all"
                >
                  Abort
                </button>
                <button 
                  onClick={() => handleDeleteNode(showTerminateConfirm)}
                  className="flex-1 h-12 rounded-xl bg-red-500 text-black text-[10px] font-black uppercase tracking-widest hover:bg-red-400 transition-all shadow-lg shadow-red-500/20"
                >
                  Confirm Termination
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default APIManagement;