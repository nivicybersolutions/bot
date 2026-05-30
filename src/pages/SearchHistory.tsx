import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect } from "react";
import { Clock, CheckCircle, XCircle, Filter, History as HistoryIcon, Search, Loader2 } from "lucide-react";
import { CyberLoader } from "@/components/ui/CyberLoader";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";

interface HistoryRecord {
  id: string;
  query: string;
  module: string;
  action: string;
  case_id: string | null;
  cost: number;
  status: string;
  created_at: string;
  latency: number | null;
  ip_address?: string | null;
  mac_address?: string | null;
}

const maskTarget = (query: string) => {
  if (!query) return '***';
  
  // Email pattern
  if (query.includes('@') && query.includes('.')) {
    const lastAt = query.lastIndexOf('@');
    const u = query.slice(0, lastAt);
    const domain = query.slice(lastAt + 1);
    return u.length > 2 ? `${u.substring(0, 2)}***@${domain}` : `***@${domain}`;
  }
  
  // UPI ID
  if (query.includes('@')) {
    const lastAt = query.lastIndexOf('@');
    const handle = query.slice(0, lastAt);
    const provider = query.slice(lastAt + 1);
    if (handle.length <= 2) {
      return (handle[0] || '*') + '***@' + provider;
    }
    return `${handle.substring(0, 2)}***@${provider}`;
  }

  // Phone Number
  const cleanPhone = query.replace(/\D/g, '');
  const isPhone = (cleanPhone.length === 10 || cleanPhone.length === 12) && /^\+?\d+$/.test(query.trim());
  if (isPhone) {
    const visibleStart = cleanPhone.length === 12 ? 5 : 3;
    const visibleEnd = 2;
    const maskedLength = Math.max(0, cleanPhone.length - visibleStart - visibleEnd);
    return cleanPhone.substring(0, visibleStart) + 'X'.repeat(maskedLength) + cleanPhone.substring(cleanPhone.length - visibleEnd);
  }

  // Vehicle Number (Typical Indian Format: DL 01 AB 1234)
  if (/^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,2}\s?\d{4}$/i.test(query)) {
    const clean = query.replace(/\s/g, '');
    return `${clean.substring(0, 4)}***${clean.substring(clean.length - 2)}`;
  }
  
  if (query.length > 6) {
    return query.substring(0, 3) + '****' + query.substring(query.length - 2);
  }
  return query.substring(0, 2) + '***';
}

const SearchHistory = () => {
  const lastRefreshed = useAppRefresh();


  const { user, profile } = useAuth();
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHistory = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('search_history')
        .select('*');

      // ALWAYS filter to the current user's history
      query = query.eq('user_id', user.id);

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      setHistory(data || []);
    } catch (err: any) {
      toast.error("Failed to fetch history: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [lastRefreshed]);

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 px-2">
        <div>
           <h1 className="text-2xl font-black text-foreground uppercase tracking-tight flex items-center gap-3">
             <HistoryIcon className="w-8 h-8 text-primary" /> Intelligence Logs
           </h1>
           <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1 opacity-50">Historical query matrix and execution vectors</p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mr-2">{history.length} Nodes Indexed</p>
          <button 
            onClick={fetchHistory}
            className="flex items-center gap-2 px-5 py-2 rounded-xl glass-panel-subtle border border-white/10 text-[10px] font-black uppercase tracking-widest text-foreground hover:bg-white/5 transition-all"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> : <Filter className="w-3.5 h-3.5 text-primary" />} 
            {loading ? 'Refreshing...' : 'Refresh Matrix'}
          </button>
        </div>
      </div>

      <div className="glass-panel-subtle rounded-[2.5rem] border border-white/5 bg-black/10 overflow-hidden relative min-h-[400px]">
        {/* Table Header simulation */}
        <div className="grid grid-cols-12 px-8 py-4 border-b border-white/5 bg-white/[0.02] text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground hidden md:grid">
          <div className="col-span-1">Status</div>
          <div className="col-span-3">Query Target</div>
          <div className="col-span-4">Intelligence Module</div>
          <div className="col-span-2 text-center">Case ID</div>
          <div className="col-span-1 text-center">Cost</div>
          <div className="col-span-1 text-right whitespace-nowrap">Timestamp</div>
        </div>

        <div className="divide-y divide-white/[0.03]">
          <AnimatePresence>
            {loading && history.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 w-full">
                <CyberLoader label="Accessing Audit Stream..." />
              </div>
            ) : history.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
                <Search className="w-12 h-12 text-muted-foreground opacity-20" />
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white">No query signatures detected</p>
                  <p className="text-[8px] font-bold uppercase tracking-widest text-muted-foreground mt-1">Initiate a handshake to populate the history logs</p>
                </div>
              </div>
            ) : (
              history.map((s, i) => (
                <motion.div 
                  key={s.id} 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.02 }}
                  className="grid grid-cols-1 md:grid-cols-12 px-8 py-5 items-center hover:bg-white/[0.02] transition-colors group relative border-l-2 border-transparent hover:border-primary/40"
                >
                  
                  {/* Status */}
                  <div className="col-span-1 mb-2 md:mb-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${s.status === "success" ? "bg-success/10 text-success" : s.status === "no_data" ? "bg-amber-500/10 text-amber-500" : "bg-destructive/10 text-destructive"}`} title={s.status.toUpperCase()}>
                      {s.status === "success" ? <CheckCircle className="w-4 h-4" /> : s.status === "no_data" ? <Filter className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                    </div>
                  </div>

                  {/* Query */}
                  <div className="col-span-3 mb-2 md:mb-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-mono font-bold text-foreground tracking-tight group-hover:text-primary transition-colors">{maskTarget(s.query)}</p>
                      {s.ip_address === 'telegram' && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-[8px] font-black uppercase tracking-widest inline-flex items-center gap-1 shrink-0">
                          Telegram
                        </span>
                      )}
                    </div>
                    <div className="flex md:hidden items-center gap-2 mt-1">
                       <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">{s.module} / {s.action}</span>
                    </div>
                  </div>

                  {/* Module */}
                  <div className="col-span-4 mb-2 md:mb-0 hidden md:block">
                    <p className="text-[10px] font-black uppercase text-white tracking-widest leading-none mb-1">{s.module} / {s.action}</p>
                    <p className="text-[8px] font-bold uppercase text-muted-foreground tracking-tighter opacity-60">execution pathway: {s.action.toLowerCase().replace(/\s/g, '_')}</p>
                  </div>

                  {/* Case ID */}
                  <div className="col-span-2 text-center mb-2 md:mb-0">
                    <span className={`px-2.5 py-1 rounded-md text-[9px] font-mono font-bold tracking-tighter ${s.case_id ? "bg-primary/5 text-primary border border-primary/10" : "text-zinc-600 border border-transparent"}`}>
                      {s.case_id || "NO_CASE_ID"}
                    </span>
                  </div>

                  {/* Credits */}
                  <div className={`col-span-1 text-center font-mono font-black text-xs mb-2 md:mb-0 ${s.cost > 0 ? "text-destructive" : "text-zinc-500"}`}>
                    {s.cost > 0 ? `-${s.cost}` : "0"}
                  </div>

                  {/* Time + Latency */}
                  <div className="col-span-1 text-right whitespace-nowrap text-[9px] font-bold text-muted-foreground uppercase opacity-60">
                    <div className="flex flex-col items-end">
                       <div className="flex items-center gap-1.5">
                         {formatDistanceToNow(new Date(s.created_at), { addSuffix: true }).toUpperCase()} <Clock className="w-3 h-3" />
                       </div>
                       {s.latency && <span className="text-[8px] text-zinc-500 font-mono mt-0.5">{s.latency}MS</span>}
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default SearchHistory;

