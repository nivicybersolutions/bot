import { useState, useEffect } from "react";
import { FileText, Search, Filter, User, LogIn, AlertTriangle, Key, Loader2, CheckCircle, XCircle } from "lucide-react";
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
          console.error('[AuditLogs] API Error:', res.status, errBody);
          setError(`API returned ${res.status}: ${errBody}`);
          return;
        }

        const json = await res.json();
        
        if (json.error) {
          console.error('[AuditLogs] Server Error:', json.error, json.details);
          setError(json.details || json.error);
          return;
        }

        if (json.data) {
          const transformed = json.data.map((log: any) => ({
            action: "Search Query",
            user: log.profiles?.full_name || "Unknown User",
            details: `${log.module}: ${log.query}`,
            mac: "A4:83:E7:2B:1F:01", // Placeholder until device tracking is live
            ip: "192.168.1.1",
            time: new Date(log.created_at).toLocaleTimeString(),
            type: "search",
            status: log.status
          }));
          setLiveLogs(transformed);
        }
      } catch (err: any) {
        console.error('[AuditLogs] Fetch Error:', err);
        setError(err.message || 'Failed to connect to audit endpoint');
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();
  }, []);
  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
      <div className="flex items-center justify-between mb-4 px-2">
        <div>
           <h1 className="text-2xl font-black text-foreground uppercase tracking-tight flex items-center gap-3">
             <FileText className="w-8 h-8 text-indigo-400" /> Audit Mainframe
           </h1>
           <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1 opacity-50">System-wide event monitoring and access transparency</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 bg-white/5 rounded-2xl px-4 py-2 border border-white/5 focus-within:border-primary/40 transition-all mr-2">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input placeholder="Search audit stream..." className="bg-transparent text-[10px] text-foreground placeholder:text-muted-foreground outline-none w-48 border-none focus:ring-0 uppercase font-bold" />
          </div>
          <button className="flex items-center gap-2 px-5 py-2 rounded-xl glass-panel-subtle border border-white/10 text-[10px] font-black uppercase tracking-widest text-foreground hover:bg-white/5 transition-all">
            <Filter className="w-3.5 h-3.5 text-indigo-400" /> Filter
          </button>
        </div>
      </div>

      <div className="glass-panel-subtle rounded-[2.5rem] border border-white/5 bg-black/10 overflow-hidden relative">
        {/* Table Header simulation */}
        <div className="grid grid-cols-12 px-8 py-4 border-b border-white/5 bg-white/[0.02] text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground hidden md:grid">
          <div className="col-span-1 text-center">Type</div>
          <div className="col-span-2">Protocol</div>
          <div className="col-span-2">Authority</div>
          <div className="col-span-3">Execution Details</div>
          <div className="col-span-2 text-center">Node Address</div>
          <div className="col-span-2 text-right">Handshake</div>
        </div>

        <div className="divide-y divide-white/[0.03]">
          {loading ? (
             <div className="py-20 text-center">
                <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-4" />
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Synchronizing Audit Matrix...</p>
             </div>
          ) : error ? (
             <div className="py-20 text-center">
                <AlertTriangle className="w-10 h-10 text-destructive mx-auto mb-4" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-destructive mb-2">Audit Stream Fault</p>
                <p className="text-[9px] font-mono text-muted-foreground max-w-md mx-auto break-all px-4">{error}</p>
             </div>
          ) : liveLogs.length === 0 ? (
             <div className="py-20 text-center opacity-40">
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Zero interaction vectors detected</p>
             </div>
          ) : (
            liveLogs.map((l, i) => {
              const Icon = iconMap[l.type as keyof typeof iconMap] || FileText;
              return (
                <motion.div 
                  key={i} 
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.03 }}
                  className="grid grid-cols-1 md:grid-cols-12 px-8 py-5 items-center hover:bg-white/[0.02] transition-colors group relative"
                >
                  <div className="col-span-1 flex justify-center mb-2 md:mb-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-colors ${l.status === 'success' ? 'bg-success/10 border-success/20' : l.status === 'failed' ? 'bg-destructive/10 border-destructive/20' : 'bg-white/5 border-white/10 group-hover:border-primary/20'}`}>
                      {l.status === "success" ? (
                        <CheckCircle className="w-4 h-4 text-success" />
                      ) : l.status === "failed" ? (
                        <XCircle className="w-4 h-4 text-destructive" />
                      ) : (
                        <Icon className="w-4 h-4 text-zinc-500 group-hover:text-primary transition-colors" />
                      )}
                    </div>
                  </div>
                  
                  <div className="col-span-2 mb-1 md:mb-0">
                    <p className={`text-[10px] font-black uppercase tracking-widest ${l.status === 'success' ? 'text-success/90' : l.status === 'failed' ? 'text-destructive/90' : 'text-white'}`}>{l.action}</p>
                    <div className="flex md:hidden items-center gap-2 mt-1">
                       <span className="text-[8px] font-bold uppercase text-muted-foreground">{l.user}</span>
                    </div>
                  </div>

                  <div className="col-span-2 hidden md:block">
                    <p className="text-[10px] font-bold text-muted-foreground tracking-tight">{l.user}</p>
                  </div>

                  <div className="col-span-3 mb-2 md:mb-0">
                    <p className="text-[10px] font-mono font-bold text-foreground opacity-80 group-hover:opacity-100 transition-opacity truncate pr-4">{l.details}</p>
                  </div>

                  <div className="col-span-2 text-center hidden md:block">
                    <p className="text-[9px] font-mono text-zinc-500 group-hover:text-zinc-400 transition-colors">{l.mac}</p>
                    <p className="text-[8px] font-mono text-zinc-700">{l.ip}</p>
                  </div>

                  <div className="col-span-2 text-right">
                    <p className="text-[10px] font-black text-muted-foreground uppercase opacity-40 group-hover:opacity-100 transition-opacity whitespace-nowrap">{l.time}</p>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default AuditLogs;
