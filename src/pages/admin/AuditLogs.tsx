import { useState, useEffect, useMemo } from "react";
import { FileText, Search, User, LogIn, AlertTriangle, Key, Loader2, CheckCircle, XCircle, Database, Shield, Globe, Clock, ArrowUpRight, Activity, Zap } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { motion } from "framer-motion";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

const iconMap = { search: Search, login: LogIn, alert: AlertTriangle, api: Key };

const AuditLogs = () => {
  const [liveLogs, setLiveLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const fetchLogs = async (signal?: AbortSignal): Promise<boolean> => {
      try {
        const { data, error } = await supabase
          .from('search_history')
          .select('*, profiles(full_name, role)')
          .order('created_at', { ascending: false })
          .limit(500);

        if (signal?.aborted) return true;

        if (error) {
          setError(error.message);
          return false;
        }

        if (data) {
          const transformed = data.map((log: any) => ({
            action: "Search Query",
            user: log.profiles?.full_name || "Unknown Agent",
            role: log.profiles?.role || "Operational Unit",
            details: `${log.module}: ${log.query}`,
            mac: log.mac_address || "UNKNOWN-NODE", 
            ip: log.ip_address || "127.0.0.1",
            fullDate: new Date(log.created_at).toLocaleDateString(),
            time: new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            type: "search",
            status: log.status
          }));
          setLiveLogs(transformed);
          return true;
        }
        return false;
      } catch (err: any) {
        if (signal?.aborted) return true;
        setError(err.message || 'Failed to connect to audit endpoint');
        return false;
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchLogs(controller.signal);
    let errorCount = 0;
    const interval = setInterval(async () => {
      const success = await fetchLogs(controller.signal);
      if (!success) {
        errorCount++;
        if (errorCount > 3) clearInterval(interval);
      }
    }, 10000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, []);

  const syncCode = useMemo(() => Math.random().toString(36).substring(7).toUpperCase(), []);
  
  const stats = useMemo(() => {
    const counts = liveLogs.reduce((acc, l) => {
      if (l.status === 'success') acc.success++;
      else if (l.status === 'failed') acc.failed++;
      return acc;
    }, { success: 0, failed: 0 });

    return {
      ...counts,
      data: [
        { name: 'Success', value: counts.success, color: '#10b981' },
        { name: 'Failed', value: counts.failed, color: '#f43f5e' }
      ]
    };
  }, [liveLogs]);

  const downloadLogs = () => {
    if (liveLogs.length === 0) return;
    const headers = ["Handshake", "Protocol", "Authority", "Details", "Node Address", "Status"];
    const rows = liveLogs.map(l => [
      `${l.fullDate} ${l.time}`,
      l.action,
      l.user,
      l.details.replace(/,/g, '|'),
      l.mac,
      l.status
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n" 
      + rows.map(e => e.join(",")).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `AUDIT_REPORT_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8 px-2">
         {/* STATUS SUMMARY CHART */}
         <div className="lg:col-span-1 glass-panel-subtle p-6 bg-black/20 flex flex-col items-center justify-center relative overflow-hidden">
            <div className="absolute top-0 left-0 p-3">
               <Activity className="w-3.5 h-3.5 text-indigo-400 opacity-40" />
            </div>
            <div className="w-full h-32">
               <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                     <Pie
                        data={stats.data}
                        innerRadius={30}
                        outerRadius={45}
                        paddingAngle={5}
                        dataKey="value"
                     >
                        {stats.data.map((entry, index) => (
                           <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                     </Pie>
                     <Tooltip 
                        contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '8px', fontSize: '8px'}}
                     />
                  </PieChart>
               </ResponsiveContainer>
            </div>
            <div className="flex gap-4 mt-2">
               <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Success</span>
               </div>
               <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Failed</span>
               </div>
            </div>
         </div>

         {/* TACTICAL ALERT BANNER */}
         <div className="lg:col-span-3 glass-panel-subtle p-8 bg-indigo-500/5 border border-indigo-500/10 flex items-center justify-between group">
            <div className="flex items-center gap-6">
               <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_30px_rgba(99,102,241,0.15)] group-hover:scale-105 transition-transform">
                  <Zap className="w-7 h-7 text-indigo-400 animate-pulse" />
               </div>
               <div>
                  <div className="flex items-center gap-3">
                     <h2 className="text-xl font-black text-white uppercase tracking-tight">Handshake Integrity</h2>
                     <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 text-[8px] font-black uppercase tracking-widest">L3 Monitored</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-relaxed mt-2 max-w-xl">
                     Neural pathways are currently processing <span className="text-white font-bold">{liveLogs.length} recent interaction vectors</span>. 
                     {stats.failed > 0 
                        ? ` Warning: ${stats.failed} handshake anomalies detected in the last cycle.` 
                        : " System reporting 100% operational consistency across all nodes."}
                  </p>
               </div>
            </div>
            <div className="flex flex-col items-end gap-2">
               <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping" />
                  <span className="text-[9px] font-black text-indigo-400 uppercase tracking-[0.2em]">Matrix Live</span>
               </div>
               <p className="text-[8px] text-muted-foreground/40 font-mono italic">SYNC_CODE: {syncCode}</p>
            </div>
         </div>
      </div>

      <div className="glass-panel overflow-hidden border border-white/[0.03] shadow-2xl bg-black/20">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-white/[0.02] border-b border-white/[0.05]">
                <th className="px-8 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Protocol / status</th>
                <th className="px-8 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Authorized Unit</th>
                <th className="px-8 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Tactical Details</th>
                <th className="px-8 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-center">Node Map</th>
                <th className="px-8 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-right">Handshake</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.03]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-32 text-center text-muted-foreground">
                     <Loader2 className="w-10 h-10 animate-spin text-indigo-400 mx-auto mb-4" />
                     <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Synchronizing Audit Stream...</p>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="py-32 text-center">
                     <AlertTriangle className="w-10 h-10 text-destructive mx-auto mb-4" />
                     <p className="text-[10px] font-black uppercase text-destructive tracking-widest">{error}</p>
                  </td>
                </tr>
              ) : liveLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-32 text-center opacity-40">
                     <p className="text-[10px] font-black uppercase tracking-[0.4em]">Zero Interaction Vectors Tracked</p>
                  </td>
                </tr>
              ) : (
                liveLogs.map((l, i) => (
                  <motion.tr 
                    key={i} 
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.02 }}
                    className="group hover:bg-white/[0.01] transition-all cursor-default"
                  >
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-4">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all ${
                          l.status === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.05)]' : 
                          l.status === 'failed' ? 'bg-rose-500/10 border-rose-500/20 shadow-[0_0_15px_rgba(244,63,94,0.05)]' : 
                          'bg-white/5 border-white/10'
                        }`}>
                          {l.status === "success" ? (
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          )}
                        </div>
                        <div>
                          <p className="text-[11px] font-black text-white uppercase tracking-tight">{l.action}</p>
                          <p className={`text-[8px] font-black uppercase tracking-widest mt-0.5 ${l.status === 'success' ? 'text-emerald-500/80' : 'text-rose-500/80'}`}>
                            {l.status === 'success' ? 'Synchronized' : 'Failed Handshake'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                       <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-indigo-500/5 border border-white/5 flex items-center justify-center text-muted-foreground group-hover:text-indigo-400 transition-colors">
                             <User className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <p className="text-xs font-black text-white uppercase tracking-tight">{l.user}</p>
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mt-0.5 opacity-40">{l.role}</p>
                          </div>
                       </div>
                    </td>
                    <td className="px-8 py-5">
                       <p className="text-[11px] font-mono font-bold text-white/70 group-hover:text-white transition-colors truncate max-w-[280px]">
                         {l.details}
                       </p>
                    </td>
                    <td className="px-8 py-5 text-center">
                       <div className="flex flex-col items-center gap-1 opacity-40 group-hover:opacity-100 transition-opacity">
                          <code className="text-[10px] font-mono text-indigo-300">{l.mac}</code>
                          <div className="flex items-center gap-1.5 mt-0.5">
                             <Globe className="w-2.5 h-2.5 text-muted-foreground" />
                             <span className="text-[8px] font-mono font-bold text-muted-foreground">{l.ip}</span>
                          </div>
                       </div>
                    </td>
                    <td className="px-8 py-5 text-right">
                       <div className="flex flex-col items-end gap-1">
                          <p className="text-[11px] font-black text-white/90 tabular-nums uppercase">{l.time}</p>
                          <div className="flex items-center gap-2 opacity-30">
                             <Clock className="w-2.5 h-2.5" />
                             <span className="text-[8px] font-black tracking-widest uppercase">{l.fullDate}</span>
                          </div>
                       </div>
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AuditLogs;
