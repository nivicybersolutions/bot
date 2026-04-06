import { useState, useEffect } from "react";
import { FileText, Search, Filter, User, LogIn, AlertTriangle, Key, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { motion } from "framer-motion";

const iconMap = { search: Search, login: LogIn, alert: AlertTriangle, api: Key };

const AuditLogs = () => {
  const [liveLogs, setLiveLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const { data, error } = await supabase
          .from('search_history')
          .select('*, profiles(full_name)')
          .order('created_at', { ascending: false })
          .limit(20);

        if (data) {
          const transformed = data.map(log => ({
            action: "Search Query",
            user: log.profiles?.full_name || "Unknown User",
            details: `${log.module}: ${log.query}`,
            mac: "A4:83:E7:2B:1F:01", // Placeholder until device tracking is live
            ip: "192.168.1.1",
            time: new Date(log.created_at).toLocaleTimeString(),
            type: "search"
          }));
          setLiveLogs(transformed);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();
  }, []);
  return (
    <div className="space-y-4 w-full h-full">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 bg-secondary/30 rounded-full px-4 py-2 border border-white/5 focus-within:border-primary/40 transition-all">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input placeholder="Search logs..." className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-48 border-none focus:ring-0" />
          </div>
          <button className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-secondary/30 border border-white/5 text-xs text-foreground hover:bg-secondary transition-all active:scale-95"><Filter className="w-3 h-3" /> Filter</button>
        </div>

        <div className="bg-[#0a0a0a]/40 backdrop-blur-xl rounded-3xl border border-white/5 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["", "Action", "User", "Details", "MAC", "IP", "Time"].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto mb-2" />
                    <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Pulling Secure Audit Stream...</p>
                  </td>
                </tr>
              ) : liveLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <p className="text-xs text-muted-foreground uppercase font-bold">No logs found in secure node</p>
                  </td>
                </tr>
              ) : (
                liveLogs.map((l, i) => {
                  const Icon = iconMap[l.type as keyof typeof iconMap] || FileText;
                  return (
                    <motion.tr 
                      key={i} 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.03 }}
                      className="border-b border-border last:border-0 hover:bg-secondary/50"
                    >
                      <td className="px-4 py-3"><Icon className={`w-3.5 h-3.5 ${l.type === "alert" ? "text-warning" : "text-muted-foreground"}`} /></td>
                      <td className="px-4 py-3 text-xs text-foreground font-medium">{l.action}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{l.user}</td>
                      <td className="px-4 py-3 text-[10px] text-muted-foreground max-w-xs truncate">{l.details}</td>
                      <td className="px-4 py-3 text-[10px] font-mono text-muted-foreground">{l.mac}</td>
                      <td className="px-4 py-3 text-[10px] font-mono text-muted-foreground">{l.ip}</td>
                      <td className="px-4 py-3 text-[10px] text-muted-foreground">{l.time}</td>
                    </motion.tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AuditLogs;
