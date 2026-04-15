import { useState, useEffect } from "react";
import { FileText, Search, User, LogIn, AlertTriangle, Key, Loader2, CheckCircle, XCircle, Database, Shield, Globe, Clock, ArrowUpRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { motion } from "framer-motion";

const iconMap = { search: Search, login: LogIn, alert: AlertTriangle, api: Key };

const AuditLogs = () => {
  const [liveLogs, setLiveLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const res = await fetch('/api/admin/system-logs');
        
        if (!res.ok) {
          const errBody = await res.text();
          setError(`API returned ${res.status}: ${errBody}`);
          return;
        }

        const json = await res.json();
        
        if (json.error) {
          setError(json.details || json.error);
          return;
        }

        if (json.data) {
          const transformed = json.data.map((log: any) => ({
            action: "Search Query",
            user: log.profiles?.full_name || "Unknown Agent",
            role: log.profiles?.role || "Operational Unit",
            details: `${log.module}: ${log.query}`,
            mac: "A4:83:E7:2B:1F:01", 
            ip: "192.168.1.1",
            fullDate: new Date(log.created_at).toLocaleDateString(),
            time: new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            type: "search",
            status: log.status
          }));
          setLiveLogs(transformed);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to connect to audit endpoint');
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();
  }, []);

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
      <div className="flex items-center justify-between mb-8 px-2">
        <div className="flex items-center gap-5">
           <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_30px_rgba(99,102,241,0.1)]">
              <Shield className="w-7 h-7 text-indigo-400" />
           </div>
           <div>
              <h1 className="text-2xl font-black text-white uppercase tracking-tight">Audit Mainframe</h1>
              <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.4em] mt-1.5 opacity-40">Tactical Event Monitoring & Interaction Matrix</p>
           </div>
        </div>
        <div className="flex items-center gap-4">
           <div className="hidden lg:flex items-center gap-3 bg-white/[0.03] border border-white/[0.05] rounded-2xl px-5 py-3 focus-within:border-indigo-500/30 transition-all">
             <Search className="w-4 h-4 text-muted-foreground" />
             <input placeholder="Filter Matrix..." className="bg-transparent text-[11px] text-white placeholder:text-muted-foreground/30 outline-none w-56 font-bold tracking-widest uppercase" />
           </div>
           <button onClick={downloadLogs} className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-white/5 border border-white/10 text-[10px] font-black uppercase tracking-widest text-white hover:bg-white/10 transition-all active:scale-95 shadow-lg">
             <Database className="w-4 h-4 text-indigo-400" /> Export Dossier
           </button>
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
