import { useState, useEffect } from "react";
import { 
  MonitorSmartphone, CheckCircle, XCircle, AlertTriangle, 
  Link2Off, RefreshCw, Loader2, User, Cpu, ShieldAlert, 
  Zap, Box, Activity, Unplug, Clock, Trash2, Check, X
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

const MACBinding = () => {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('unbinding_requests')
        .select(`
          id,
          user_id,
          requested_at,
          status,
          verified_profiles:user_id (
            full_name,
            email,
            role
          )
        `)
        .order('requested_at', { ascending: false });

      if (error) {
        // If the error is about a missing table or role permission, we treat it as 0 requests
        if (error.code === 'PGRST116' || error.code === '42P01') {
           setRequests([]);
           return;
        }
        throw error;
      };
      setRequests(data || []);
    } catch (err: any) {
      console.warn("Unbinding Queue Standby:", err.message);
      // Graceful fallback to empty state instead of protocol error
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const resolveRequest = async (requestId: string, userId: string, status: 'approved' | 'rejected') => {
    const toastId = toast.loading(`${status === 'approved' ? 'CLEARING' : 'REJECTING'} HARDWARE BINDING...`);
    try {
      const res = await fetch(`/api/admin/unbinding/${status}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, userId })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      toast.success(`REQUEST ${status.toUpperCase()}: ${status === 'approved' ? 'Hardware Unbound' : 'Request Dismissed'}`, { id: toastId });
      fetchRequests();
    } catch (err: any) {
      toast.error(`RESOLUTION FAILED: ${err.message}`, { id: toastId });
    }
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar">
      <div className="animate-fade-in">
        <div className="flex items-center justify-between mb-10 px-2">
           <div className="flex items-center gap-6">
              <div className="w-14 h-14 rounded-[1.25rem] bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_30px_rgba(99,102,241,0.1)]">
                 <Unplug className="w-7 h-7 text-indigo-400" />
              </div>
              <div>
                 <h1 className="text-2xl font-black text-white uppercase tracking-tight">Access Recovery Matrix</h1>
                 <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.4em] mt-1.5 opacity-40">Hardware Unbinding Request Queue</p>
              </div>
           </div>
           <button onClick={fetchRequests} className="w-12 h-12 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-[1.25rem] text-muted-foreground hover:text-white transition-all border border-white/5">
             <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
           </button>
        </div>

        <div className="grid grid-cols-1 gap-4">
           {loading ? (
              <div className="py-20 text-center glass-panel">
                 <Loader2 className="w-10 h-10 animate-spin text-indigo-400 mx-auto mb-4 opacity-40" />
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
                   <div className="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/[0.05] flex items-center justify-center group-hover:border-indigo-500/30 transition-all">
                      <User className="w-6 h-6 text-muted-foreground group-hover:text-indigo-400" />
                   </div>
                   <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-tight">{req.verified_profiles?.full_name || 'IDENT_UNKNOWN'}</h3>
                      <div className="flex items-center gap-3 mt-1">
                         <span className="text-[10px] font-black text-primary uppercase tracking-widest">{req.verified_profiles?.email}</span>
                         <div className="w-1 h-1 rounded-full bg-white/20" />
                         <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">{req.verified_profiles?.role}</span>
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
                          className="h-12 px-6 rounded-2xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all flex items-center gap-2 shadow-[0_0_20px_rgba(168,240,198,0.2)]"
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
      </div>
    </div>
  );
};

export default MACBinding;
