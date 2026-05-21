import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useCallback } from "react";
import { 
  MonitorSmartphone, CheckCircle, XCircle, AlertTriangle, 
  Link2Off, RefreshCw, Loader2, User, Cpu, ShieldAlert, 
  Zap, Box, Activity, Unplug, Clock, Trash2, Check, X
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

const MACBinding = () => {
  const lastRefreshed = useAppRefresh();


  const [requests, setRequests] = useState<any[]>([]);
  const [bindings, setBindings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: "", message: "", onConfirm: () => {} });

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const { data: requestsData, error: reqError } = await supabase
        .from('unbinding_requests')
        .select('*')
        .order('requested_at', { ascending: false });

      if (reqError) throw reqError;
      
      const userIds = [...new Set((requestsData || []).map(r => r.user_id))];
      let profileMap: Record<string, any> = {};
      
      if (userIds.length > 0) {
        const { data: pData } = await supabase.from('profiles').select('id, full_name, email, role').in('id', userIds);
        pData?.forEach(p => profileMap[p.id] = p);
      }

      setRequests((requestsData || []).map(r => ({
        ...r,
        profiles: profileMap[r.user_id]
      })));
    } catch (err: any) {
      console.warn("Unbinding Queue Standby:", err.message);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchBindings = async () => {
    try {
      const { data: devicesData, error: devError } = await supabase
        .from('devices')
        .select('*');

      if (devError) throw devError;
      
      const userIds = [...new Set((devicesData || []).map(d => d.user_id))];
      let profileMap: Record<string, any> = {};
      
      if (userIds.length > 0) {
        const { data: pData } = await supabase.from('profiles').select('id, full_name, email, role, is_admin').in('id', userIds);
        pData?.forEach(p => profileMap[p.id] = p);
      }

      const allBindings = (devicesData || []).map(d => ({
        ...d,
        profiles: profileMap[d.user_id]
      }));

      setBindings(allBindings.filter(b => !b.profiles?.is_admin));
    } catch (err: any) {
      console.error("Failed to fetch active bindings:", err);
    }
  };

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([fetchRequests(), fetchBindings()]);
    } catch (err) {
      console.error("Refresh cycle failed:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll, lastRefreshed]);

  const resolveRequest = async (requestId: string, userId: string, status: 'approved' | 'rejected') => {
    const toastId = toast.loading(`${status === 'approved' ? 'CLEARING' : 'REJECTING'} HARDWARE BINDING...`);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`/api/admin/unbinding/${status}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token || ''}`
        },
        body: JSON.stringify({ requestId, userId })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      toast.success(`REQUEST ${status.toUpperCase()}: ${status === 'approved' ? 'Hardware Unbound' : 'Request Dismissed'}`, { id: toastId });
      refreshAll();
    } catch (err: any) {
      toast.error(`RESOLUTION FAILED: ${err.message}`, { id: toastId });
    }
  };

  const handleManualUnbind = async (userId: string, name: string) => {
    const targetName = name || "IDENT_UNKNOWN";
    setConfirmConfig({
      isOpen: true,
      title: "SIGNAL_REVOCATION",
      message: `Unbind hardware for identity: ${targetName}?`,
      onConfirm: async () => {
        const toastId = toast.loading("Unbinding node access...");
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const res = await fetch('/api/admin/unbind-direct', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session?.access_token || ''}`
            },
            body: JSON.stringify({ userId })
          });
          const data = await res.json();
          if (data.error) throw new Error(data.error);

          toast.success(`DEVICE UNBOUND: ${targetName} may sign in again to bind a new node.`, { id: toastId });
          refreshAll();
        } catch (err: any) {
          toast.error(`REVOCATION FAILED: ${err.message}`, { id: toastId });
        }
        setConfirmConfig(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const filteredBindings = (bindings || []).filter(b => {
    const query = searchQuery.toLowerCase();
    const name = b.profiles?.full_name?.toLowerCase() || "";
    const email = b.profiles?.email?.toLowerCase() || "";
    const mac = b.mac_address?.toLowerCase() || "";
    
    return name.includes(query) || email.includes(query) || mac.includes(query);
  });

  return (
    <div className="space-y-12 w-full h-full pb-20 no-scrollbar">
      {/* REQUEST QUEUE SECTION */}
      <section className="animate-fade-in">
        <div className="flex items-center justify-between mb-8 px-2">
           <div className="flex items-center gap-6">
              <div className="w-14 h-14 rounded-[1.25rem] bg-amber-500/10 flex items-center justify-center border border-amber-500/20 shadow-[0_0_30px_rgba(245,158,11,0.1)]">
                 <Unplug className="w-7 h-7 text-amber-500" />
              </div>
              <div>
                 <h1 className="text-2xl font-black text-white uppercase tracking-tight">Access Recovery Matrix</h1>
                 <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.4em] mt-1.5 opacity-40">Hardware Unbinding Request Queue</p>
              </div>
           </div>
           <button onClick={refreshAll} className="w-12 h-12 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-[1.25rem] text-muted-foreground hover:text-white transition-all border border-white/5">
             <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
           </button>
        </div>

        <div className="grid grid-cols-1 gap-4">
           {loading ? (
              <div className="py-20 text-center glass-panel">
                 <Loader2 className="w-10 h-10 animate-spin text-amber-500 mx-auto mb-4 opacity-40" />
                 <p className="text-[9px] font-black uppercase tracking-[0.5em] text-muted-foreground opacity-30">Scanning Secure Channels...</p>
              </div>
           ) : requests.length === 0 ? (
              <div className="py-20 text-center glass-panel">
                 <ShieldAlert className="w-10 h-10 text-destructive/20 mx-auto mb-4" />
                 <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-30">Zero active unbinding requests in queue</p>
              </div>
           ) : requests.map((req, i) => (
             <motion.div 
               key={req.id}
               initial={{ opacity: 0, y: 10 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ delay: i * 0.05 }}
               className="bg-[#1a1a24]/60 border border-white/5 rounded-[1.5rem] p-6 flex flex-col md:flex-row items-center justify-between gap-6 hover:border-white/10 transition-all group shadow-2xl"
             >
                <div className="flex items-center gap-6">
                   <div className="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/[0.05] flex items-center justify-center group-hover:border-amber-500/30 transition-all">
                      <User className="w-6 h-6 text-muted-foreground group-hover:text-amber-500" />
                   </div>
                   <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-tight">{req.profiles?.full_name || 'IDENT_UNKNOWN'}</h3>
                      <div className="flex items-center gap-3 mt-1">
                         <span className="text-[10px] font-black text-primary uppercase tracking-widest">{req.profiles?.email}</span>
                         <div className="w-1 h-1 rounded-full bg-white/20" />
                         <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">{req.profiles?.role}</span>
                      </div>
                   </div>
                </div>

                <div className="flex flex-col items-center md:items-start gap-1 p-4 bg-black/40 rounded-2xl border border-white/5">
                   <div className="flex items-center gap-2">
                      <Clock size={12} className="text-zinc-500" />
                      <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest">TRANSMITTED: {new Date(req.requested_at).toLocaleString()}</span>
                   </div>
                   <div className="flex items-center gap-2">
                      <Activity size={12} className="text-zinc-500" />
                      <div className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-tighter ${
                         req.status === 'pending' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 
                         req.status === 'approved' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 
                         'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                      }`}>
                         {req.status}
                      </div>
                   </div>
                </div>

                <div className="flex items-center gap-3">
                   {req.status === 'pending' ? (
                     <>
                        <button 
                          onClick={() => resolveRequest(req.id, req.user_id, 'approved')}
                          className="h-12 px-6 rounded-2xl bg-amber-500 text-black text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all flex items-center gap-2 shadow-[0_0_20px_rgba(245,158,11,0.2)]"
                        >
                           <Check size={14} /> Clear Hardware
                        </button>
                        <button 
                          onClick={() => resolveRequest(req.id, req.user_id, 'rejected')}
                          className="h-12 px-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-[10px] font-black uppercase tracking-widest hover:bg-rose-500 hover:text-white transition-all flex items-center gap-2"
                        >
                           <X size={14} /> Dismiss
                        </button>
                     </>
                   ) : (
                     <div className="text-[9px] font-black text-zinc-500 uppercase tracking-[0.2em] px-6">
                        RESOLUTION COMPLETED
                     </div>
                   )}
                </div>
             </motion.div>
           ))}
        </div>
      </section>

      {/* ACTIVE BINDINGS SECTION */}
      <section className="animate-fade-in">
        <div className="flex flex-col md:flex-row items-center justify-between mb-8 px-2 gap-6">
           <div className="flex items-center gap-6">
              <div className="w-14 h-14 rounded-[1.25rem] bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_30px_rgba(99,102,241,0.1)]">
                 <MonitorSmartphone className="w-7 h-7 text-indigo-400" />
              </div>
              <div>
                 <h1 className="text-2xl font-black text-white uppercase tracking-tight">Operational Device Bindings</h1>
                 <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.4em] mt-1.5 opacity-40">Active Hardware-Identity Mappings</p>
              </div>
           </div>
           
           <div className="relative w-full md:w-80">
              <input 
                type="text"
                placeholder="Search Identity or MAC..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3 text-xs font-black uppercase tracking-widest focus:border-indigo-500/50 outline-none transition-all"
              />
           </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
           {loading ? (
              <div className="py-20 text-center glass-panel">
                 <Loader2 className="w-10 h-10 animate-spin text-indigo-400 mx-auto mb-4 opacity-40" />
                 <p className="text-[9px] font-black uppercase tracking-[0.5em] text-muted-foreground opacity-30">Indexing Active Devices...</p>
              </div>
           ) : filteredBindings.length === 0 ? (
              <div className="py-20 text-center glass-panel">
                 <Box className="w-10 h-10 text-muted-foreground/20 mx-auto mb-4" />
                 <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-30">No active hardware bindings found</p>
              </div>
           ) : filteredBindings.map((bind, i) => (
             <motion.div 
               key={bind.id}
               initial={{ opacity: 0, scale: 0.98 }}
               animate={{ opacity: 1, scale: 1 }}
               transition={{ delay: i * 0.03 }}
               className="bg-[#0c0c0c]/40 border border-white/5 rounded-3xl p-5 md:p-6 grid grid-cols-1 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto] gap-5 md:gap-8 items-center group hover:border-indigo-500/20 transition-all"
             >
                <div className="flex items-center gap-4 min-w-0">
                   <div className="w-12 h-12 shrink-0 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center justify-center group-hover:bg-indigo-500/5 transition-all">
                      <User className="w-5 h-5 text-zinc-500 group-hover:text-indigo-400" />
                   </div>
                   <div className="min-w-0 text-left">
                      <h4 className="text-sm font-black text-white uppercase tracking-tight truncate">{bind.profiles?.full_name}</h4>
                      <p className="text-[9px] text-indigo-400 font-black uppercase tracking-widest mt-0.5 truncate">{bind.profiles?.role}</p>
                   </div>
                </div>

                <div className="flex flex-col gap-1.5 p-4 bg-indigo-500/[0.03] rounded-2xl border border-indigo-500/10 min-w-0 md:justify-self-stretch">
                   <span className="text-[8px] font-black text-indigo-400 uppercase tracking-[0.3em] shrink-0">Hardware Hash</span>
                   <code className="text-[11px] sm:text-xs font-mono text-zinc-300 font-bold tracking-tight break-all leading-relaxed">{bind.mac_address}</code>
                </div>

                <button 
                  onClick={() => handleManualUnbind(bind.user_id, bind.profiles?.full_name)}
                  className="h-12 px-5 md:px-6 rounded-2xl bg-white/5 hover:bg-rose-500/10 text-zinc-500 hover:text-rose-500 border border-white/5 hover:border-rose-500/20 text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 group/btn shrink-0 justify-self-stretch md:justify-self-end"
                >
                   <Link2Off size={14} className="group-hover/btn:rotate-12 transition-transform shrink-0" /> Unbind Device
                </button>
             </motion.div>
           ))}
        </div>
      </section>
      {/* NEURAL CONFIRMATION MATRIX */}
      <AnimatePresence>
        {confirmConfig.isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-[#111118] border border-white/10 rounded-[2.5rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)]"
            >
              <div className="p-8 text-center">
                 <div className="w-20 h-20 rounded-3xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto mb-6 shadow-[0_0_40px_rgba(244,63,94,0.1)]">
                    <Unplug className="w-10 h-10 text-rose-500" />
                 </div>
                 <h2 className="text-xl font-black text-white uppercase tracking-tighter mb-2">{confirmConfig.title}</h2>
                 <p className="text-xs text-zinc-400 font-medium leading-relaxed mb-10 px-4">
                   {confirmConfig.message}
                   <br />
                   <span className="text-[10px] text-rose-500/60 font-black uppercase tracking-widest mt-2 block">Warning: This action is irreversible</span>
                 </p>

                 <div className="flex flex-col gap-3">
                    <button 
                      onClick={confirmConfig.onConfirm}
                      className="h-14 w-full rounded-2xl bg-rose-500 text-white text-[11px] font-black uppercase tracking-[0.2em] hover:bg-rose-600 transition-all shadow-[0_0_30px_rgba(244,63,94,0.3)]"
                    >
                       Confirm Unbind
                    </button>
                    <button 
                      onClick={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
                      className="h-14 w-full rounded-2xl bg-white/5 text-zinc-400 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-white/10 hover:text-white transition-all"
                    >
                       Abort Command
                    </button>
                 </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MACBinding;
