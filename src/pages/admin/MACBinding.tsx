import { useState, useEffect } from "react";
import { MonitorSmartphone, CheckCircle, XCircle, AlertTriangle, Link2Off, RefreshCw, Loader2, User, Cpu, ShieldAlert } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

const MACBinding = () => {
  const [deviceList, setDeviceList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDevices = async () => {
    try {
      setLoading(true);
      // RECTIFIED: Explicitly fetching devices and mapping identities to avoid join-matrix failures
      const { data: devices, error: deviceError } = await supabase
        .from('devices')
        .select('*')
        .order('created_at', { ascending: false });

      if (deviceError) throw deviceError;

      if (devices && devices.length > 0) {
        // Fetch matching profiles in bulk for neatness
        const userIds = devices.map(d => d.user_id);
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name, role, department')
          .in('id', userIds);

        // Merge logic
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
          // DELETE the record entirely so the next login triggers a 'First Login Binding'
          const { error: deleteError } = await supabase
            .from('devices')
            .delete()
            .eq('id', id);
          if (deleteError) throw deleteError;
          toast.success("HARDWARE VECTOR PURGED: Next login will establish fresh binding.");
          fetchDevices();
          return;
      }

      const updates: any = { status: newStatus };
      const { error } = await supabase
        .from('devices')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      
      toast.success(`NODE STATUS: Device matrix updated to ${newStatus.toUpperCase()}`);
      fetchDevices();
    } catch (err: any) {
      toast.error(err.message || "Hardware command rejected.");
    }
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
             <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 shadow-[0_0_20px_rgba(182,230,206,0.1)]">
                <MonitorSmartphone className="w-6 h-6 text-primary" />
             </div>
             <div>
                <h1 className="text-xl font-black text-foreground uppercase tracking-tight">Hardware Node Binding</h1>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.3em] mt-1 opacity-60">Managing Managed Device Integrity Matrix</p>
             </div>
          </div>
          <button onClick={fetchDevices} className="p-3 bg-secondary/50 hover:bg-secondary rounded-2xl text-muted-foreground transition-all border border-white/5">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="bg-card/40 rounded-[2.5rem] border border-white/5 overflow-hidden shadow-2xl backdrop-blur-md">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/5 bg-secondary/20">
                  {["Agent Identity", "MAC Address Vector", "Security Status", "Registered On", "Command Actions"].map((h) => (
                    <th key={h} className="text-[10px] text-muted-foreground font-black uppercase tracking-[0.2em] px-8 py-5">
                      {h === "MAC Address Vector" ? "Hardware Interface ID" : h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-32 text-center">
                       <div className="relative inline-block mb-4">
                          <Cpu className="w-10 h-10 animate-pulse text-primary opacity-20" />
                          <div className="absolute inset-0 flex items-center justify-center">
                             <div className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                          </div>
                       </div>
                       <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Synchronizing Hardware Spectrum...</p>
                    </td>
                  </tr>
                ) : deviceList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-32 text-center">
                         <div className="mb-4 opacity-20"><ShieldAlert className="w-10 h-10 mx-auto" /></div>
                         <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-50">Zero hardware nodes detected in mainframe</p>
                      </td>
                    </tr>
                ) : deviceList.map((d, i) => (
                  <motion.tr 
                    key={d.id} 
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    transition={{ delay: i * 0.05 }}
                    className="hover:bg-white/5 transition-colors group"
                  >
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-4">
                         <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center border border-white/5">
                            <User className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                         </div>
                         <div>
                            <p className="text-xs text-foreground font-black uppercase tracking-tight">{d.profile?.full_name || 'Matrix Identity Lost'}</p>
                            <p className="px-2 py-0.5 rounded-md bg-white/5 border border-white/5 text-[8px] text-muted-foreground font-black uppercase tracking-widest mt-1 w-fit">{d.profile?.role || 'UNIT UNKNOWN'}</p>
                         </div>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex flex-col gap-1">
                        <code className="text-[11px] font-mono px-4 py-2 rounded-xl bg-black border border-white/5 text-primary tracking-widest shadow-inner w-fit">
                          {d.mac_address || '— (UNBOUND)'}
                        </code>
                        <span className="text-[8px] text-muted-foreground font-black uppercase tracking-tighter ml-1 opacity-40">Persistence Vector Locked</span>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <span className={`text-[10px] px-4 py-1.5 rounded-full font-black uppercase tracking-[0.15em] border flex items-center gap-2 w-fit ${
                        d.status === "active" || d.status === "approved" ? "bg-success/10 text-success border-success/20" : 
                        d.status === "pending" ? "bg-warning/10 text-warning border-warning/20" : 
                        "bg-destructive/10 text-destructive border-destructive/20"
                      }`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${
                             d.status === 'active' || d.status === 'approved' ? 'bg-success animate-pulse' : 
                             d.status === 'pending' ? 'bg-warning' : 'bg-destructive'
                        }`} />
                        {d.status}
                      </span>
                    </td>
                    <td className="px-8 py-5 text-[10px] text-muted-foreground font-black uppercase opacity-60">
                        {new Date(d.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex gap-2.5">
                        {(d.status === "pending" || d.status === "inactive") && (
                          <button onClick={() => handleAction(d.id, "active")} className="px-5 py-2 rounded-xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:brightness-110 shadow-lg transition-all">Establish Link</button>
                        )}
                        
                        {(d.status === "active" || d.status === "approved") && (
                          <>
                            <button onClick={() => handleAction(d.id, "pending", true)} className="flex items-center gap-2 px-5 py-2 rounded-xl bg-white/5 border border-white/10 text-muted-foreground hover:text-white hover:bg-white/10 text-[10px] font-black uppercase tracking-widest transition-all">
                              <Link2Off className="w-4 h-4" /> Unbind Node
                            </button>
                            <button onClick={() => handleAction(d.id, "blocked")} className="px-5 py-2 rounded-xl border border-destructive/30 text-destructive text-[10px] font-black uppercase tracking-widest hover:bg-destructive hover:text-white transition-all shadow-sm">Sever Node</button>
                          </>
                        )}

                        {d.status === "blocked" && (
                          <button onClick={() => handleAction(d.id, "active")} className="px-5 py-2 rounded-xl bg-success/10 text-success border border-success/20 text-[10px] font-black uppercase tracking-widest hover:bg-success hover:text-black transition-all">Restore Node</button>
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
