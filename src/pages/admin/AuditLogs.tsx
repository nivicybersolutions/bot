import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useMemo } from "react";
import { FileText, Search, User, LogIn, AlertTriangle, Key, Loader2, CheckCircle, XCircle, Database, Shield, Globe, Clock, ArrowUpRight, Activity, Zap, SlidersHorizontal, X, HelpCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface AuditLogItem {
  profiles?: { full_name?: string; role?: string } | null;
  module: string;
  query: string;
  mac_address?: string | null;
  ip_address?: string | null;
  created_at: string;
  status: string;
  result_summary?: { preview?: string } | null;
}

interface UserProfile {
  id: string;
  full_name?: string;
  role?: string;
  level?: number;
}

interface TransformedLog {
  id: string;
  action: string;
  user: string;
  role: string;
  module: string;
  query: string;
  details: string;
  mac: string;
  ip: string;
  fullDate: string;
  time: string;
  type: string;
  status: string;
  errorMsg: string | null;
  /** ISO timestamp for date-range filtering */
  created_iso: string;
}

const iconMap = { search: Search, login: LogIn, alert: AlertTriangle, api: Key };

const AUDIT_PAGE_SIZE = 100;
const SEARCH_HELP =
  "Protocol, unit, role, tactical / query, MAC, IP, status, YYYY-MM-DD… (multi-word = all terms must match).";

const AuditLogs = () => {
  const lastRefreshed = useAppRefresh();


  const [selectedLog, setSelectedLog] = useState<TransformedLog | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "failed">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [auditPage, setAuditPage] = useState(0);

  const { data: logsData, isLoading: loading, error: queryError } = useQuery({
    queryKey: ['audit-logs', auditPage],
    queryFn: async () => {
      const from = auditPage * AUDIT_PAGE_SIZE;
      const to = from + AUDIT_PAGE_SIZE - 1;
      const { data, error } = await supabase
        .from('search_history')
        .select('id, user_id, module, query, mac_address, ip_address, created_at, status, result_summary')
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      const userIds = [...new Set((data || []).map(l => l.user_id).filter(Boolean))];
      let profileMap: Record<string, UserProfile | undefined> = {};
      
      if (userIds.length > 0) {
        const { data: pData, error: pError } = await supabase.from('profiles').select('id, full_name, role, level').in('id', userIds);
        if (pError) {
          console.error('[AuditLogs] profiles fetch failed:', pError);
        } else {
          pData?.forEach(p => { profileMap[p.id] = p; });
        }
      }

      return data.map((log: any) => {
        const parsedDate = new Date(log.created_at);
        const isValidDate = !isNaN(parsedDate.getTime());
        return {
          id: log.id,
          action: "Search Query",
          user: profileMap[log.user_id]?.full_name || "Unknown Agent",
          role: getRoleFromLevel(profileMap[log.user_id]?.level),
          module: log.module || "",
          query: log.query,
          details: `${log.module || ""}: ${log.query}`,
          mac: log.mac_address || "UNKNOWN-NODE",
          ip: log.ip_address || "127.0.0.1",
          fullDate: isValidDate ? parsedDate.toLocaleDateString() : "—",
          time: isValidDate ? parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : "—",
          type: "search",
          status: log.status,
          errorMsg: log.status === 'failed' ? log.result_summary?.preview : null,
          created_iso: log.created_at || ""
        };
      });
    },
    refetchInterval: 30000,
    staleTime: 10000,
  });

  const liveLogs = logsData || [];
  const error = (queryError as any)?.message || null;

  const dateRangeInvalid = useMemo(() => {
    if (!dateFrom || !dateTo) return false;
    const fromT = new Date(`${dateFrom}T00:00:00.000Z`).getTime();
    const toT = new Date(`${dateTo}T23:59:59.999Z`).getTime();
    return !Number.isNaN(fromT) && !Number.isNaN(toT) && fromT > toT;
  }, [dateFrom, dateTo]);

  const filteredLogs = useMemo(() => {
    if (dateRangeInvalid) return [];
    return liveLogs.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;

      if (dateFrom || dateTo) {
        const t = new Date(l.created_iso).getTime();
        if (Number.isNaN(t)) return false;
        if (dateFrom) {
          const fromT = new Date(`${dateFrom}T00:00:00.000Z`).getTime();
          if (t < fromT) return false;
        }
        if (dateTo) {
          const toT = new Date(`${dateTo}T23:59:59.999Z`).getTime();
          if (t > toT) return false;
        }
      }

      const q = auditSearch.trim().toLowerCase();
      if (!q) return true;

      const statusLabel =
        l.status === "success" ? "synchronized success operational ok" : "failed handshake error anomaly";
      const haystack = [
        l.action,
        l.status,
        statusLabel,
        l.user,
        l.role,
        l.module,
        l.query,
        l.details,
        l.mac,
        l.ip,
        l.fullDate,
        l.time,
        l.created_iso,
        l.errorMsg || "",
      ]
        .join(" ")
        .toLowerCase();

      const tokens = q.split(/\s+/).filter(Boolean);
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [liveLogs, auditSearch, statusFilter, dateFrom, dateTo, dateRangeInvalid]);

  const syncCode = useMemo(() => Math.random().toString(36).substring(7).toUpperCase(), []);
  
  const stats = useMemo(() => {
    const counts = filteredLogs.reduce((acc, l) => {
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
  }, [filteredLogs]);

  const downloadLogs = () => {
    if (filteredLogs.length === 0) return;
    const headers = ["Handshake", "Protocol", "Authority", "Details", "Node Address", "Status"];
    const rows = filteredLogs.map(l => [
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
    <>
      <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8 px-2">
         {/* STATUS SUMMARY CHART */}
         <div className="lg:col-span-1 glass-panel-subtle p-6 bg-black/20 flex flex-col items-center justify-center relative overflow-hidden">
            <div className="absolute top-0 left-0 p-3">
               <Activity className="w-3.5 h-3.5 text-indigo-400 opacity-40" />
            </div>
            <div className="w-full h-32">
               <ResponsiveContainer width="100%" height={128} minWidth={0}>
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
         <div className="lg:col-span-3 glass-panel-subtle p-6 md:p-8 bg-indigo-500/5 border border-indigo-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 group">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 md:gap-6">
               <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_30px_rgba(99,102,241,0.15)] group-hover:scale-105 transition-transform">
                  <Zap className="w-6 h-6 md:w-7 md:h-7 text-indigo-400 animate-pulse" />
               </div>
               <div>
                  <div className="flex items-center gap-3">
                     <h2 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">Handshake Integrity</h2>
                     <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 text-[7px] md:text-[8px] font-black uppercase tracking-widest">L3 Monitored</span>
                  </div>
                  <p className="text-[9px] md:text-[10px] text-muted-foreground leading-relaxed mt-2 max-w-xl">
                     Neural pathways: <span className="text-white font-bold">{filteredLogs.length}</span> vector{filteredLogs.length !== 1 ? "s" : ""} match current filters
                     {liveLogs.length !== filteredLogs.length ? (
                       <span className="text-muted-foreground/80"> ({liveLogs.length} loaded)</span>
                     ) : null}.{" "}
                     {stats.failed > 0 
                        ? `Warning: ${stats.failed} handshake anomalies in this view.` 
                        : filteredLogs.length > 0 ? "No failed handshakes in this view." : "Adjust filters or search to widen the stream."}
                  </p>
               </div>
            </div>
            <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start w-full sm:w-auto gap-2 border-t sm:border-t-0 border-white/5 pt-4 sm:pt-0">
               <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping" />
                  <span className="text-[8px] md:text-[9px] font-black text-indigo-400 uppercase tracking-[0.2em]">Matrix Live</span>
               </div>
               <p className="text-[7px] md:text-[8px] text-muted-foreground/40 font-mono italic">SYNC_CODE: {syncCode}</p>
            </div>
         </div>
      </div>

      <div className="mx-2 glass-panel-subtle border border-white/[0.06] rounded-2xl p-4 md:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-end gap-3 xl:gap-4">
          <div className="flex-1 min-w-0">
            <label className="text-[8px] font-black uppercase tracking-[0.25em] text-muted-foreground flex items-center gap-2 mb-2">
              <SlidersHorizontal className="w-3 h-3 text-indigo-400" /> Advanced matrix search
            </label>
            <span id="audit-search-help-desc" className="sr-only">
              {SEARCH_HELP}
            </span>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Protocol, unit, IP, MAC, status, date…"
                className={`w-full bg-black/40 border border-white/10 rounded-xl pl-10 py-2.5 text-[11px] font-mono text-white placeholder:text-muted-foreground/40 outline-none focus:border-indigo-500/40 focus:ring-1 focus:ring-indigo-500/20 ${auditSearch ? "pr-[4.5rem]" : "pr-10"}`}
                aria-describedby="audit-search-help-desc"
              />
              <button
                type="button"
                id="audit-search-help"
                title={SEARCH_HELP}
                aria-label="Search syntax help"
                className={`absolute top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-white/10 ${auditSearch ? "right-9" : "right-2"}`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
              {auditSearch ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setAuditSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 md:gap-3">
            <div className="space-y-1">
              <span className="text-[7px] font-black uppercase tracking-widest text-muted-foreground block pl-0.5">Protocol / status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-[10px] font-black uppercase tracking-widest text-white outline-none focus:border-indigo-500/40 min-w-[140px]"
              >
                <option value="all">All statuses</option>
                <option value="success">Success only</option>
                <option value="failed">Failed only</option>
              </select>
            </div>
            <div className="space-y-1">
              <span className="text-[7px] font-black uppercase tracking-widest text-muted-foreground block pl-0.5">Handshake from</span>
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => setDateFrom(e.target.value)}
                className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-[10px] font-mono text-white outline-none focus:border-indigo-500/40 w-full min-w-[140px]"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[7px] font-black uppercase tracking-widest text-muted-foreground block pl-0.5">Handshake to</span>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
                className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-[10px] font-mono text-white outline-none focus:border-indigo-500/40 w-full min-w-[140px]"
              />
            </div>
            <button
              type="button"
              onClick={() => { setAuditSearch(""); setStatusFilter("all"); setDateFrom(""); setDateTo(""); setAuditPage(0); }}
              className="self-end md:self-auto mt-auto px-4 py-2 rounded-xl border border-white/10 text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-white hover:bg-white/5 transition-colors"
            >
              Reset filters
            </button>
          </div>
        </div>
        <p className="text-[8px] text-muted-foreground/70 font-mono flex flex-wrap items-center gap-3">
          <span>
            Matching rows: <span className="text-indigo-300">{filteredLogs.length}</span> / {liveLogs.length}
            {dateRangeInvalid ? (
              <span className="text-rose-400 ml-2">(invalid date range)</span>
            ) : null}
          </span>
          <span className="text-muted-foreground/50">
            Dates use UTC day boundaries (stored timestamps compared as UTC).
          </span>
        </p>
        <div className="flex items-center gap-2 mt-2">
          <button
            type="button"
            disabled={auditPage <= 0 || loading}
            onClick={() => setAuditPage((p) => Math.max(0, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-white/10 text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-white disabled:opacity-40"
          >
            Previous page
          </button>
          <span className="text-[9px] font-mono text-muted-foreground">Page {auditPage + 1}</span>
          <button
            type="button"
            disabled={loading || (liveLogs.length < AUDIT_PAGE_SIZE)}
            onClick={() => setAuditPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-white/10 text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-white disabled:opacity-40"
          >
            Next page
          </button>
        </div>
      </div>

      <div className="glass-panel overflow-hidden border border-white/[0.03] shadow-2xl bg-black/20 mx-2">
        {/* DESKTOP TABLE VIEW */}
        <div className="hidden md:block overflow-x-auto">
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
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-24 text-center">
                     <p className="text-[10px] font-black uppercase tracking-[0.35em] text-muted-foreground">No vectors match your filters</p>
                     <p className="text-[9px] text-muted-foreground/60 mt-2">Try clearing search or widening the date range.</p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l, i) => (
                  <motion.tr 
                    key={l.id} 
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.02 }}
                    onClick={() => { setSelectedLog(l); setIsModalOpen(true); }}
                    className="group hover:bg-white/[0.05] transition-all cursor-pointer"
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
                          <p className="text-[8px] font-mono text-indigo-300/90 uppercase tracking-tight mt-0.5 truncate max-w-[200px]" title={l.module}>
                            {l.module || "— protocol —"}
                          </p>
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
                       <div className="flex items-center gap-2">
                         <p className="text-[11px] font-mono font-bold text-white/70 group-hover:text-white transition-colors truncate max-w-[280px]">
                           {l.details}
                         </p>
                         {l.ip === 'telegram' && (
                           <span className="px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-[8px] font-black uppercase tracking-widest inline-flex items-center gap-1 shrink-0">
                             Telegram
                           </span>
                         )}
                       </div>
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

        {/* MOBILE CARD VIEW */}
        <div className="md:hidden p-4 space-y-4">
          {loading ? (
            <div className="py-20 text-center text-muted-foreground">
               <Loader2 className="w-8 h-8 animate-spin text-indigo-400 mx-auto mb-4" />
               <p className="text-[8px] font-black uppercase tracking-widest opacity-40">Syncing Matrix...</p>
            </div>
          ) : liveLogs.length === 0 ? (
            <div className="py-20 text-center opacity-40">
               <p className="text-[8px] font-black uppercase tracking-widest">No Interaction Vectors</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground">
               <p className="text-[8px] font-black uppercase tracking-widest">No matches for current filters</p>
            </div>
          ) : (
            filteredLogs.map((l, i) => (
              <motion.div 
                key={i} 
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                onClick={() => { setSelectedLog(l); setIsModalOpen(true); }}
                className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 active:bg-white/[0.08] transition-all relative overflow-hidden"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
                      l.status === 'success' ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-rose-500/10 border-rose-500/20'
                    }`}>
                      {l.status === "success" ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <XCircle className="w-3.5 h-3.5 text-rose-400" />}
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-white uppercase">{l.action}</p>
                      <p className="text-[7px] font-mono text-indigo-300/80 truncate max-w-[180px]" title={l.module}>{l.module}</p>
                      <p className="text-[7px] font-black text-muted-foreground uppercase opacity-40">{l.time} • {l.fullDate}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-white">{l.user}</p>
                    <p className="text-[7px] uppercase font-black text-primary/60 tracking-widest">{l.role}</p>
                  </div>
                </div>
                <div className="pl-11 py-2 border-l border-white/5">
                    <div className="flex items-center gap-2">
                       <p className="text-[10px] font-mono text-white/60 truncate">{l.details}</p>
                       {l.ip === 'telegram' && (
                         <span className="px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-[8px] font-black uppercase tracking-widest inline-flex items-center gap-1 shrink-0">
                           Telegram
                         </span>
                       )}
                    </div>
                 </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </div>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        {selectedLog && (
          <DialogContent className={`bg-[#0a0a0a]/95 backdrop-blur-2xl text-white rounded-[2.5rem] max-w-md p-8 overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] border ${selectedLog.status === 'failed' ? 'border-rose-500/20' : 'border-emerald-500/20'}`}>
            <DialogHeader className="mb-6">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${selectedLog.status === 'failed' ? 'bg-rose-500/10 border-rose-500/20 shadow-[0_0_15px_rgba(244,63,94,0.1)]' : 'bg-emerald-500/10 border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.1)]'}`}>
                  {selectedLog.status === 'failed' ? <XCircle className="w-6 h-6 text-rose-500" /> : <CheckCircle className="w-6 h-6 text-emerald-500" />}
                </div>
                <div>
                  <DialogTitle className="text-lg font-black uppercase tracking-tight">
                    Audit Entry Details
                  </DialogTitle>
                  <DialogDescription className={`text-[10px] uppercase font-bold tracking-widest ${selectedLog.status === 'failed' ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {selectedLog.status === 'failed' ? 'Failed Handshake' : 'Synchronized'}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4">
              <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                <p className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em] mb-1">Operator</p>
                <p className="text-sm font-bold text-white">{selectedLog.user}</p>
                <p className="text-[10px] text-muted-foreground">{selectedLog.role}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                  <p className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em] mb-1">Timestamp</p>
                  <p className="text-xs font-bold text-white">{selectedLog.fullDate}</p>
                  <p className="text-[10px] text-muted-foreground">{selectedLog.time}</p>
                </div>
                <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                  <p className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em] mb-1">Node Details</p>
                  <p className="text-xs font-mono font-bold text-indigo-300 truncate" title={selectedLog.mac}>{selectedLog.mac}</p>
                  <p className="text-[10px] font-mono text-muted-foreground truncate" title={selectedLog.ip}>{selectedLog.ip}</p>
                </div>
              </div>

              <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                <p className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em] mb-1">Protocol (module)</p>
                <p className="text-sm font-mono font-bold text-indigo-300 break-all">{selectedLog.module || "—"}</p>
              </div>

              <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                <p className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em] mb-1">Module Vector</p>
                <p className="text-sm font-mono font-bold text-white/90 break-all">{selectedLog.details}</p>
              </div>

              {selectedLog.status === 'failed' && selectedLog.errorMsg && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl">
                  <p className="text-[9px] font-black uppercase text-rose-500/70 tracking-[0.2em] mb-1">Error Trace</p>
                  <p className="text-xs font-mono text-rose-400 break-all whitespace-pre-wrap">
                    {selectedLog.errorMsg.length > 200 
                      ? `${selectedLog.errorMsg.substring(0, 200)}... [TRUNCATED]` 
                      : selectedLog.errorMsg}
                  </p>
                </div>
              )}
            </div>

            <DialogFooter className="mt-8">
              <Button 
                onClick={() => setIsModalOpen(false)}
                className="w-full px-6 py-4 h-auto rounded-2xl bg-white/5 text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all border border-white/10"
              >
                Close Record
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
};

export default AuditLogs;
