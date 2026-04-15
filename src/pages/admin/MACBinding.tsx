import { useState, useEffect } from "react";
import { MonitorSmartphone, CheckCircle, XCircle, AlertTriangle, Link2Off, RefreshCw, Loader2, User, Cpu, ShieldAlert, Zap, Box, Activity } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

const MACBinding = () => {
  const [deviceList, setDeviceList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDevices = async () => {
    try {
      setLoading(true);
      const { data: devices, error: deviceError } = await supabase
        .from('devices')
        .select('*')
        .order('created_at', { ascending: false });

      if (deviceError) throw deviceError;

      if (devices && devices.length > 0) {
        const userIds = devices.map(d => d.user_id);
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name, role, department')
          .in('id', userIds);

        const merged = devices.map(d => ({
          ...d,
          profile: profiles?.find(p => p.id === d.user_id)
        }));
        setDeviceList(merged);
      } else {
        setDeviceList([]);
      }
    } catch (err: any) {
      console.error("Hardware Matrix Failure:", err);
      toast.error("Handshake Failed: Resource not synchronized.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  const handleAction = async (id: string, newStatus: string, clearMac: boolean = false) => {
    try {
      if (clearMac) {
          const { error: deleteError } = await supabase.from('devices').delete().eq('id', id);
          if (deleteError) throw deleteError;
          toast.success("HARDWARE VECTOR PURGED");
          fetchDevices();
          return;
      }

      const { error } = await supabase.from('devices').update({ status: newStatus }).eq('id', id);
      if (error) throw error;
      
      toast.success(`NODE STATUS UPDATED: ${newStatus.toUpperCase()}`);
      fetchDevices();
    } catch (err: any) {
      toast.error(err.message || "Hardware command rejected.");
    }
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar">
      <div className="animate-fade-in">
        <div className="flex items-center justify-between mb-10 px-2">
          <div className="flex items-center gap-6">
             <div className="w-14 h-14 rounded-[1.25rem] bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_30px_rgba(99,102,241,0.1)]">
                <MonitorSmartphone className="w-7 h-7 text-indigo-400" />
             </div>
             <div>
                <h1 className="text-2xl font-black text-white uppercase tracking-tight">Node Binding Registry</h1>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.4em] mt-1.5 opacity-40">Identity-Hardware Integrity Synchronization Matrix</p>
             </div>
          </div>
          <button onClick={fetchDevices} className="w-12 h-12 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-[1.25rem] text-muted-foreground hover:text-white transition-all border border-white/5">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="glass-panel overflow-hidden border border-white/[0.03] shadow-2xl bg-black/20">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-white/[0.02] border-b border-white/[0.05]">
                  <th className="px-8 py-6 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Target Identity</th>
                  <th className="px-8 py-6 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Static Hardware Map</th>
                  <th className="px-8 py-6 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-center">Protocol Status</th>
                  <th className="px-8 py-6 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-center">Established</th>
                  <th className="px-8 py-6 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-right">Directive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.03]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-32 text-center">
                       <Loader2 className="w-10 h-10 animate-spin text-indigo-400 mx-auto mb-4 opacity-40" />
                       <p className="text-[9px] font-black uppercase tracking-[0.5em] text-muted-foreground opacity-30">Recalibrating Node Frequencies...</p>
                    </td>
                  </tr>
                ) : deviceList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-32 text-center">
                         <ShieldAlert className="w-10 h-10 text-destructive/20 mx-auto mb-4" />
                         <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-30">Zero hardware vectors mapped to the matrix</p>
                      </td>
                    </tr>
                ) : deviceList.map((d, i) => (
                  <motion.tr 
                    key={d.id} 
                    initial={{ opacity: 0, x: -10 }} 
                    animate={{ opacity: 1, x: 0 }} 
                    transition={{ delay: i * 0.04 }}
                    className="group hover:bg-white/[0.01] transition-all"
                  >
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                         <div className="w-11 h-11 rounded-2xl bg-white/[0.03] border border-white/[0.05] flex items-center justify-center group-hover:border-indigo-500/30 transition-all shadow-inner">
                            <User className="w-4 h-4 text-muted-foreground group-hover:text-indigo-400 transition-colors" />
                         </div>
                         <div>
                            <p className="text-xs font-black text-white uppercase tracking-tight">{d.profile?.full_name || 'IDENTITY PURGED'}</p>
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mt-1 opacity-50">{d.profile?.role || 'DELETED_NODE'}</p>
                         </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col gap-1.5">
                        <code className="text-[11px] font-mono font-bold text-indigo-300 bg-indigo-500/5 px-3 py-1.5 rounded-lg border border-indigo-500/10 w-fit">
                          {d.mac_address || 'UNBOUND'}
                        </code>
                        <span className="text-[8px] font-black text-muted-foreground/30 uppercase tracking-tighter ml-1">UID: {d.id.slice(0, 8)}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex justify-center">
                        <div className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest flex items-center gap-2 border shadow-sm ${
                          d.status === "active" || d.status === "approved" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : 
                          d.status === "pending" ? "bg-amber-500/10 text-amber-400 border-amber-500/20" : 
                          "bg-rose-500/10 text-rose-400 border-rose-500/20"
                        }`}>
                          <div className={`w-1.5 h-1.5 rounded-full ${
                               d.status === 'active' || d.status === 'approved' ? 'bg-emerald-400 animate-pulse' : 
                               d.status === 'pending' ? 'bg-amber-400' : 'bg-rose-400'
                          }`} />
                          {d.status === 'active' ? 'Secured' : d.status}
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-center">
                        <p className="text-[10px] font-black text-muted-foreground uppercase opacity-40 tabular-nums font-mono">
                          {new Date(d.created_at).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex justify-end gap-3">
                        {(d.status === "pending" || d.status === "inactive") && (
                          <button onClick={() => handleAction(d.id, "active")} className="h-9 px-6 rounded-xl bg-indigo-500 text-white text-[10px] font-black uppercase tracking-widest hover:brightness-110 shadow-lg shadow-indigo-500/20 transition-all flex items-center gap-2">
                             Establish Link
                          </button>
                        )}
                        
                        {(d.status === "active" || d.status === "approved") && (
                          <>
                            <button onClick={() => handleAction(d.id, "pending", true)} className="h-9 px-5 rounded-xl bg-white/5 border border-white/10 text-muted-foreground hover:text-white hover:bg-white/10 text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2">
                              <Link2Off className="w-3.5 h-3.5" /> Unbind
                            </button>
                            <button onClick={() => handleAction(d.id, "blocked")} className="h-9 px-5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[10px] font-black uppercase tracking-widest hover:bg-rose-500 hover:text-white transition-all flex items-center gap-2">
                               Sever Node
                            </button>
                          </>
                        )}

                        {d.status === "blocked" && (
                          <button onClick={() => handleAction(d.id, "active")} className="h-9 px-6 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-black uppercase tracking-widest hover:bg-emerald-500 hover:text-white transition-all">
                             Restore Identity
                          </button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MACBinding;
