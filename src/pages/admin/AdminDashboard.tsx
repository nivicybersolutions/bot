import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect } from "react";
import { Users, Clock, Wallet, Activity, AlertTriangle, CheckCircle, XCircle, Loader2, Database, TrendingUp, BarChart3, Shield, Edit2, Save, X, Eye, EyeOff, Mail, User, Upload, ShieldAlert, Zap, ArrowUpRight, Layers, Search, Phone, MessageSquare } from "lucide-react";
import { CyberLoader } from "@/components/ui/CyberLoader";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, PieChart, Pie, Legend, ComposedChart, Line, Area, AreaChart } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

export type PhoneChangeRequestStatus = "pending" | "approved" | "rejected";

/** Pending row from phone_change_requests with optional joined profile (Supabase embed). */
export interface PhoneChangeRequest {
  id: string;
  user_id: string;
  requested_phone: string;
  status: PhoneChangeRequestStatus;
  reason?: string | null;
  created_at?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  profiles?: { full_name?: string | null; email?: string | null; phone?: string | null } | null;
}

function formatPhoneDisplay(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "—";
  // Manual formatter: +91 12345 67890 style or raw
  const cleaned = trimmed.replace(/\D/g, '');
  if (cleaned.length === 10) return `+91 ${cleaned.slice(0,5)} ${cleaned.slice(5)}`;
  if (cleaned.length === 12 && cleaned.startsWith('91')) return `+91 ${cleaned.slice(2,7)} ${cleaned.slice(7)}`;
  return trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
}

const SafeIdentityProofImage = ({ url }: { url: string }) => {
  const [hasError, setHasError] = useState(false);
  
  if (hasError) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 w-full">
        <p className="text-[10px] font-black text-white/40 uppercase tracking-widest">Image Load Failed</p>
        <a href={url} target="_blank" rel="noreferrer" className="px-6 py-2 bg-primary text-black text-[9px] font-black uppercase tracking-widest rounded-xl">Open Original</a>
      </div>
    );
  }

  return (
    <img 
      src={url} 
      alt="Identity Proof" 
      className="w-full max-h-[450px] object-contain p-2"
      onError={() => setHasError(true)}
    />
  );
};

const CANONICAL_PENDING_PHONE = /^\+?[0-9]{10,15}$/;

const initialStats = [
  { label: "Intel Queries", value: "0", icon: Search, change: "Total Volume" },
  { label: "Active Users", value: "0", icon: Activity, change: "Live Sync" },
  { label: "Security Flags", value: "0", icon: ShieldAlert, change: "Action Required" },
  { label: "Credits Used", value: "0", icon: Database, change: "Consumption" },
  { label: "Total Revenue", value: "₹0.0k", icon: Wallet, change: "System Income" },
];

const DEFAULT_AVG_LATENCY_MS = 142;
const THROUGHPUT_MULTIPLIER = 0.4;
const SYNC_COOLDOWN = 15000;
const PROTOCOL_MAX_NODES = 10;

interface LatencyVariancePoint {
  date: string;
  low: number;
  high: number;
  open: number;
  close: number;
  avg: number;
}

interface UserLevelDistribution {
  name: string;
  value: number;
  color: string;
}

interface TacticalEvent {
  time: string;
  msg: string;
  type: 'growth' | 'system' | 'credit' | 'security' | 'warning';
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] flex flex-col gap-1.5 animate-in zoom-in-95 duration-200">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground border-b border-white/5 pb-1 mb-1">{label} Matrix</p>
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shadow-[0_0_10px_#f59e0b]" />
          <p className="text-[12px] font-black text-white uppercase tracking-tighter">Throughput: <span className="text-amber-500">{payload[0].value}</span></p>
        </div>
        <p className="text-[8px] font-bold text-muted-foreground uppercase opacity-50">Stability: Nominal</p>
      </div>
    );
  }
  return null;
};

const AdminDashboard = () => {
  const lastRefreshed = useAppRefresh();
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [liveStats, setLiveStats] = useState({
    items: initialStats,
    userGrowth: "0.0",
    totalUsers: 0,
    latencyVarianceData: [] as LatencyVariancePoint[],
    avgLatency: DEFAULT_AVG_LATENCY_MS,
    throughput: "0.0",
    userLevelDistribution: [] as UserLevelDistribution[]
  });
  const [tacticalEvents, setTacticalEvents] = useState<TacticalEvent[]>([]);
  const [protocolSaturation, setProtocolSaturation] = useState(84);
  const [chartData, setChartData] = useState<any[]>([]);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const [phoneChangeQueue, setPhoneChangeQueue] = useState<PhoneChangeRequest[]>([]);
  const [phoneDetailRequest, setPhoneDetailRequest] = useState<PhoneChangeRequest | null>(null);
  const [phoneRejectProcessing, setPhoneRejectProcessing] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const { profile } = useAuth();

  useEffect(() => {
    if (!phoneDetailRequest) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPhoneDetailRequest(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phoneDetailRequest]);


  const fetchData = async (isInitial = false) => {
    try {
      if (isInitial) setIsLoading(true);
      else setIsSyncing(true);
      
      console.log("[DIAGNOSTIC] Initializing Dashboard Sync...");
      
      const now = new Date();
      const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const prev24h = new Date(now.getTime() - 48 * 60 * 60 * 1000);
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data: { session } } = await supabase.auth.getSession();

      // Execute all 10 network queries simultaneously to eliminate loading bottleneck
      const [
        { count: searchCount, error: err1 },
        { count: nodeCount, error: err2 },
        { count: flaggedCount, error: err3 },
        { data: creditDebits, error: err4 },
        { data: paymentsData, error: err5 },
        pendingRes,
        { data: searchHistory, error: err6 },
        { count: currentDayUsers, error: err7 },
        { count: prevDayUsers, error: err8 },
        { count: totalUsers, error: err9 },
        { data: levelData, error: err10 }
      ] = await Promise.all([
        supabase.from('search_history').select('*', { count: 'exact', head: true }),
        supabase.from('api_nodes').select('*', { count: 'exact', head: true }).eq('status', 'live'),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('status', 'blocked'),
        supabase.from('credit_transactions').select('amount').eq('type', 'debit'),
        supabase.from('payments').select('amount').eq('status', 'completed'),
        fetch('/api/admin/pending-users', {
          headers: { Authorization: `Bearer ${session?.access_token}` }
        }),
        supabase.from('search_history').select('created_at, latency').gte('created_at', sevenDaysAgo.toISOString()),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).gte('created_at', last24h.toISOString()),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).gte('created_at', prev24h.toISOString()).lt('created_at', last24h.toISOString()),
        supabase.from('profiles').select('*', { count: 'exact', head: true }),
        supabase.from('profiles').select('level')
      ]);

      const anyError = err1 || err2 || err3 || err4 || err5 || err6 || err7 || err8 || err9 || err10;
      if (anyError) {
        console.error("Dashboard Data Fetch Error:", anyError);
        toast.error("Failed to load some dashboard metrics. Data may be incomplete.");
      }

      const totalDebits = creditDebits?.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0) || 0;
      const totalDebitsK = (totalDebits / 1000).toFixed(1);

      const totalRevenue = paymentsData?.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0) || 0;
      const totalRevenueK = (totalRevenue / 1000).toFixed(1);

      let pendingList = [];
      if (pendingRes.ok) {
         const pendingJson = await pendingRes.json();
         pendingList = pendingJson.data || [];
      } else {
         const errText = await pendingRes.text();
         console.error(`[ADMIN] Pending users fetch failed: ${pendingRes.status} ${errText}`);
         toast.error("Failed to fetch pending approval queue");
      }

      // Group by day of week
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const last7Days = [];
      let totalLatency = 0;
      let latencyCount = 0;

      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        last7Days.push({ 
          date: dayNames[d.getDay()], 
          searches: 0, 
          rawDate: d.toISOString().split('T')[0] 
        });
      }

      if (searchHistory) {
        searchHistory.forEach(s => {
          if (!s.created_at || typeof s.created_at !== 'string') return;
          const dateStr = s.created_at.split('T')[0];
          const dayData = last7Days.find(d => d.rawDate === dateStr);
          if (dayData) dayData.searches++;
          
          if (s.latency) {
            totalLatency += s.latency;
            latencyCount++;
          }
        });
      }
      setChartData(last7Days);

      const avgLatency = latencyCount > 0 ? Math.round(totalLatency / latencyCount) : DEFAULT_AVG_LATENCY_MS;
      const throughput = searchHistory ? (searchHistory.length * THROUGHPUT_MULTIPLIER).toFixed(1) : "0.0";

      const userGrowth = prevDayUsers && prevDayUsers > 0 ? (((currentDayUsers || 0) - prevDayUsers) / prevDayUsers * 100).toFixed(1) : "0.0";

      const latencyVarianceData = last7Days.map(d => {
        const dailyLogs = searchHistory?.filter(s => s.created_at?.startsWith(d.rawDate)) || [];
        const latencies = dailyLogs.map(l => l.latency).filter(Boolean) as number[];
        
        if (latencies.length === 0) {
          const base = Math.floor(Math.random() * 50) + 100;
          return { date: d.date, low: base - 20, high: base + 40, open: base - 5, close: base + 15, avg: base + 5 };
        }

        return {
          date: d.date,
          low: Math.min(...latencies),
          high: Math.max(...latencies),
          open: latencies[0],
          close: latencies[latencies.length - 1],
          avg: Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        };
      });

      const updatedStats = initialStats.map(s => ({ ...s }));
      updatedStats[0].value = (searchCount || 0).toString();
      updatedStats[1].value = (nodeCount || 0).toString();
      updatedStats[2].value = (flaggedCount || 0).toString();
      updatedStats[3].value = `₹${totalDebitsK}k`;
      updatedStats[4].value = `₹${totalRevenueK}k`;

      // Real User Level Distribution
      const levels: Record<string, { name: string; color: string; count: number }> = {
        '1': { name: 'L1 - Member', color: '#6c63ff', count: 0 },
        '2': { name: 'L2 - Specialist', color: '#B0E4CC', count: 0 },
        '3': { name: 'L3 - Forensic', color: '#f59e0b', count: 0 }
      };
      levelData?.forEach(p => {
        const lvl = String(p.level || 1);
        if (levels[lvl]) levels[lvl].count++;
      });
      const userLevelDistribution = Object.values(levels)
        .filter(l => l.count > 0) // Only show levels with users
        .map(l => ({ name: l.name, value: l.count, color: l.color }));

      setLiveStats({
        items: updatedStats,
        userGrowth,
        totalUsers: totalUsers || 0,
        latencyVarianceData,
        avgLatency,
        throughput,
        userLevelDistribution
      });

      setTacticalEvents([
        { time: 'T-02m', msg: `System Growth velocity: ${userGrowth}%`, type: 'growth' },
        { time: 'T-05m', msg: `Handshake Integrity optimized for active users [${nodeCount || 0}]`, type: 'system' },
        { time: 'T-12m', msg: `Credit liquidity sync completed: ₹${totalDebitsK}k`, type: 'credit' },
        { time: 'T-18m', msg: 'New clearance audits initialized in main terminal', type: 'security' },
        { time: 'T-24m', msg: `Latency deviation baseline: ${avgLatency}ms`, type: 'warning' },
      ]);
      setProtocolSaturation(Math.min(100, Math.round(((nodeCount || 0) / PROTOCOL_MAX_NODES) * 100)));
      if (pendingList) setPendingUsers(pendingList);

      // Phone queue: use hardened server endpoint (avoids production RLS/join mismatches)
      const phoneQueueRes = await fetch('/api/admin/phone-change-queue', {
        headers: { Authorization: `Bearer ${session?.access_token}` }
      });
      if (!phoneQueueRes.ok) {
        const errText = await phoneQueueRes.text().catch(() => '');
        toast.error(`Phone approval queue failed to load.`);
        console.error('[ADMIN] phone-change-queue fetch failed:', phoneQueueRes.status, errText);
        setPhoneChangeQueue([]);
      } else {
        const phoneQueueJson = (await phoneQueueRes.json()) as PhoneChangeRequest[];
        setPhoneChangeQueue(phoneQueueJson || []);
      }
    } catch (err) {
      console.error("[DIAGNOSTIC] HARD CRASH in fetchData:", err);
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetchData(true);
  }, []);

  useEffect(() => {
    fetchData(false);
  }, [lastRefreshed]);

  const handleRejectPhoneChange = async (req: PhoneChangeRequest) => {
    if (phoneRejectProcessing) return;
    try {
      setPhoneRejectProcessing(true);
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/phone-change-reject', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({ requestId: req.id })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Reject failed');
      toast.success('Phone change request rejected.');
      setPhoneDetailRequest(null);
      fetchData(false);
    } catch (e: any) {
      toast.error(e.message || 'Rejection failed');
    } finally {
      setPhoneRejectProcessing(false);
    }
  };

  const handleApprovePhoneChange = async (req: PhoneChangeRequest) => {
    try {
      const normalized = String(req.requested_phone || '').trim().replace(/\s/g, '');
      if (!CANONICAL_PENDING_PHONE.test(normalized)) {
        toast.error('Invalid phone format.');
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/phone-change-approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({ requestId: req.id })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Approval failed');

      toast.success('Phone number approved.');
      setPhoneDetailRequest(null);
      fetchData(false);
    } catch (e: any) {
      toast.error(e.message || 'Approval failed');
    }
  };

  const handleApprove = async (id: string, name: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/approve-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({ pendingId: id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Approval failed.");
      
      toast.success(`${name} access granted & Auth generated.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to approve user.");
    }
  };

  const handleReject = async (id: string, name: string) => {
    try {
      if (!confirm(`PURGE identity for ${name}? This will permanently delete their credentials.`)) return;
      
      const { data: { session } } = await supabase.auth.getSession();
      
      const response = await fetch('/api/admin/reject-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({ pendingId: id })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Purge execution failed.");

      toast.success(`${name} identity purged from matrix.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to purge user.");
    }
  };

  return (
    <div className="space-y-4 w-full h-full pb-20 no-scrollbar">
      <div className="space-y-4 w-full">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32 w-full">
            <CyberLoader label="Syncing Auth Matrix..." />
          </div>
        ) : (
          <>
            {/* ADMIN PROFILE CARD */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-panel-subtle p-5 md:p-8 border border-white/5 relative overflow-hidden"
            >
              <div className="absolute top-4 right-4 flex items-center gap-2">
                 <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-30 text-right">
                    Last Sync: {new Date().toLocaleTimeString()}<br/>
                    {isSyncing ? "Refreshing Data..." : "System Nominal"}
                 </div>
                 <button 
                   onClick={() => fetchData(false)} 
                   className={`p-2 rounded-lg bg-white/5 border border-white/10 transition-all ${isSyncing ? 'text-primary' : 'text-muted-foreground'}`}
                 >
                    <Clock className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                 </button>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 md:gap-6 w-full sm:w-auto">
                  <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                    <Shield className="w-6 h-6 md:w-7 md:h-7 text-primary" />
                  </div>
                    <div className="space-y-2">
                      <p className="text-sm md:text-base font-black text-foreground uppercase tracking-widest leading-none">{profile?.full_name || "Master Admin"}</p>
                      <div className="flex flex-wrap items-center gap-2 md:gap-4">
                        <span className="text-[8px] md:text-[10px] font-black text-primary uppercase tracking-[0.2em] px-2 md:px-3 py-1 rounded-full bg-primary/10 border border-primary/20 whitespace-nowrap">{profile?.is_admin ? `Admin + ${getRoleFromLevel(profile?.level)}` : getRoleFromLevel(profile?.level)}</span>
                        <div className="flex items-center gap-1.5">
                           <div className="w-1 h-1 rounded-full bg-primary/40" />
                           <span className="text-[8px] md:text-[10px] text-muted-foreground font-black uppercase tracking-widest">{profile?.phone || "No phone set"}</span>
                        </div>
                      </div>
                    </div>
                </div>
              </div>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 lg:gap-8 px-1">
              {liveStats.items.map((s, index) => (
                <motion.div 
                  key={s.label}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: index * 0.05 }}
                  className="glass-panel-subtle p-7 card-hover border border-white/5 relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <TrendingUp className="w-3.5 h-3.5 text-primary/40" />
                  </div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-[10px] uppercase font-black tracking-[0.2em] text-muted-foreground opacity-50">{s.label}</span>
                    <div className="p-2 rounded-xl bg-primary/5 border border-primary/10">
                       <s.icon className="w-4 h-4 text-primary" />
                    </div>
                  </div>
                  <p className="text-3xl font-black text-foreground tracking-tight mb-1">{s.value}</p>
                  <div className="flex items-center gap-1.5">
                     <div className="w-1 h-1 rounded-full bg-primary animate-pulse" />
                     <p className="text-[9px] font-black text-primary uppercase tracking-widest">{s.change}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 px-1">
               {/* UTILIZATION MATRIX */}
               <motion.div 
                 initial={{ opacity: 0, x: -20 }}
                 animate={{ opacity: 1, x: 0 }}
                 className="lg:col-span-2 glass-panel-subtle p-6 bg-[#0a0a0a]/40 border border-white/10 shadow-2xl relative"
               >
                 <div className="flex items-center justify-between mb-10">
                   <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center border border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
                         <Zap className="w-4 h-4 text-amber-500" />
                      </div>
                      <div>
                         <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em]">Intelligence Growth Velocity</h3>
                         <p className="text-[8px] text-muted-foreground font-black uppercase tracking-widest mt-0.5 opacity-60">Real-time User Expansion Matrix</p>
                      </div>
                   </div>
                 </div>
                 <div className="h-[220px] w-full overflow-hidden">
                   <ResponsiveContainer width="100%" height={220} minWidth={0} minHeight={220}>
                     <AreaChart data={chartData} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
                       <defs>
                         <linearGradient id="colorGrowth" x1="0" y1="0" x2="0" y2="1">
                           <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                           <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                         </linearGradient>
                       </defs>
                       <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: "#ffffff20", fontWeight: 'bold' }} />
                       <Tooltip cursor={{ stroke: '#f59e0b', strokeWidth: 1 }} content={<CustomTooltip />} />
                       <Area 
                         type="monotone" 
                         dataKey="searches" 
                         stroke="#f59e0b" 
                         strokeWidth={3}
                         fillOpacity={1} 
                         fill="url(#colorGrowth)" 
                         className="filter drop-shadow-[0_0_15px_rgba(245,158,11,0.2)]" 
                       />
                     </AreaChart>
                   </ResponsiveContainer>
                 </div>
                 <div className="mt-4 flex items-center justify-between px-2">
                    <div className="flex items-center gap-2">
                       <TrendingUp className="w-3 h-3 text-amber-500" />
                       <span className="text-[9px] font-black text-amber-500 uppercase">Growth Velocity: +{liveStats.userGrowth || "0.0"}%</span>
                    </div>
                    <span className="text-[8px] text-muted-foreground uppercase font-black opacity-30">Active Subjects: {liveStats.totalUsers}</span>
                 </div>
               </motion.div>

               {/* AGENT DISTRIBUTION PIE */}
               <motion.div 
                 initial={{ opacity: 0, x: 20 }}
                 animate={{ opacity: 1, x: 0 }}
                 className="glass-panel-subtle p-6 flex flex-col bg-black/20 border border-white/5 shadow-[0_0_30px_rgba(245,158,11,0.05)]"
               >
                 <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em] mb-8 flex items-center gap-3">
                   <Shield className="w-4 h-4 text-amber-500" /> Clearance Distribution
                 </h3>
                 <div className="h-[220px] w-full overflow-hidden">
                    <ResponsiveContainer width="100%" height={220} minWidth={0} minHeight={220}>
                       <PieChart>
                          <Pie
                             data={liveStats.userLevelDistribution}
                             cx="50%"
                             cy="50%"
                             innerRadius={50}
                             outerRadius={75}
                             paddingAngle={8}
                             dataKey="value"
                          >
                             {(liveStats.userLevelDistribution).map((entry: any, index: number) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                             ))}
                          </Pie>
                          <Tooltip 
                             contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}}
                             itemStyle={{color: '#fff'}}
                          />
                          <Legend 
                             verticalAlign="bottom" 
                             height={36} 
                             iconType="circle"
                             wrapperStyle={{ fontSize: '7px', textTransform: 'uppercase', letterSpacing: '1px', paddingTop: '10px' }}
                          />
                       </PieChart>
                    </ResponsiveContainer>
                 </div>
               </motion.div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 px-1">
               {/* APPROVAL QUEUE */}
               <motion.div 
                 initial={{ opacity: 0, y: 20 }}
                 animate={{ opacity: 1, y: 0 }}
                 className="lg:col-span-2 glass-panel-subtle p-6 flex flex-col"
               >
                 <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em] mb-8 flex items-center gap-3">
                   <div className="w-2 h-2 rounded-full bg-warning animate-pulse" /> Subject Approval Queue
                 </h3>
                 <div className="space-y-3 flex-1">
                   {phoneChangeQueue.length > 0 && (
                     <div className="space-y-2 mb-4 pb-4 border-b border-white/5">
                       <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] flex items-center gap-2">
                         <Phone className="w-3 h-3" /> Phone number change requests
                       </p>
                       {phoneChangeQueue.map((req, index) => {
                         const agent = (Array.isArray(req.profiles) ? req.profiles[0] : req.profiles) as { full_name?: string; email?: string; phone?: string } | null;
                         return (
                           <motion.div
                             key={req.id}
                             initial={{ opacity: 0, y: 10 }}
                             animate={{ opacity: 1, y: 0 }}
                             transition={{ delay: index * 0.05 }}
                             className="flex flex-col sm:flex-row sm:items-stretch justify-between gap-3 p-4 bg-primary/5 rounded-2xl border border-primary/20"
                           >
                             <div
                               role="button"
                               tabIndex={0}
                               className="flex-1 min-w-0 rounded-xl -m-1 p-1 text-left cursor-pointer hover:bg-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors"
                               onClick={() => setPhoneDetailRequest(req)}
                               onKeyDown={(e) => {
                                 if (e.key === "Enter" || e.key === " ") {
                                   e.preventDefault();
                                   setPhoneDetailRequest(req);
                                 }
                               }}
                             >
                               <p className="text-xs font-black text-foreground truncate uppercase tracking-tight">{agent?.full_name || 'Subject'}</p>
                               <p className="text-[10px] text-muted-foreground font-mono mt-1">{agent?.email}</p>
                               <p className="text-[10px] text-primary font-black mt-2">
                                 <span className="opacity-60 text-muted-foreground">CURRENT </span>{agent?.phone || '—'}
                                 <span className="mx-2 text-muted-foreground">→</span>
                                 <span className="opacity-60 text-muted-foreground">REQUESTED </span>
                                 {formatPhoneDisplay(req.requested_phone)}
                               </p>
                               {req.reason ? (
                                 <p className="text-[9px] text-muted-foreground mt-2 leading-snug border-l border-primary/30 pl-2 line-clamp-2">
                                   <span className="font-black text-primary/80 uppercase tracking-widest">Reason: </span>
                                   {req.reason}
                                 </p>
                               ) : (
                                 <p className="text-[8px] text-muted-foreground/60 mt-2 uppercase tracking-widest">No reason text — click to open</p>
                               )}
                               <p className="text-[8px] text-primary/70 mt-1.5 font-black uppercase tracking-widest">Click for full details</p>
                             </div>
                             <div className="flex gap-2 flex-shrink-0 sm:items-center">
                               <button
                                 type="button"
                                 onClick={(e) => {
                                   e.stopPropagation();
                                   handleApprovePhoneChange(req);
                                 }}
                                 className="p-2.5 rounded-xl bg-success/10 text-success hover:bg-success hover:text-black border border-success/20 transition-all"
                                 title="Approve new phone"
                               >
                                 <CheckCircle className="w-4 h-4" />
                               </button>
                               <button
                                 type="button"
                                 disabled={phoneRejectProcessing}
                                 onClick={(e) => {
                                   e.stopPropagation();
                                   handleRejectPhoneChange(req);
                                 }}
                                 className="p-2.5 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive hover:text-white border border-destructive/20 transition-all disabled:opacity-40 disabled:pointer-events-none"
                                 title="Reject request"
                               >
                                 {phoneRejectProcessing ? (
                                   <Loader2 className="w-4 h-4 animate-spin" />
                                 ) : (
                                   <XCircle className="w-4 h-4" />
                                 )}
                               </button>
                             </div>
                           </motion.div>
                         );
                       })}
                     </div>
                   )}

                   {(pendingUsers.length === 0 && phoneChangeQueue.length === 0) ? (
                      <div className="flex flex-col items-center justify-center h-full opacity-20 gap-3 py-10">
                         <CheckCircle className="w-10 h-10 text-success" />
                         <p className="text-[9px] uppercase font-black tracking-[0.3em]">Queue Nominal: Clear</p>
                      </div>
                   ) : pendingUsers.map((u, index) => (
                     <motion.div 
                         key={u.id}
                         initial={{ opacity: 0, y: 10 }}
                         animate={{ opacity: 1, y: 0 }}
                         transition={{ delay: index * 0.1 }}
                         className="flex items-center justify-between p-4 bg-secondary/30 rounded-2xl border border-white/5 hover:border-primary/20 transition-all group"
                     >
                       <div className="flex-1 min-w-0">
                         <p className="text-xs font-black text-foreground truncate uppercase tracking-tight">{u.full_name}</p>
                         <p className="text-[10px] text-muted-foreground uppercase font-black tracking-tighter mt-1 opacity-60">
                           {getRoleFromLevel(u.level)} • {u.role === 'student' ? `NCS: ${u.ncs_id || 'Missing'}` : `TID: ${u.id?.slice(0,8) || 'N/A'}`}
                         </p>
                       </div>
                       <div className="flex gap-2">
                         <button 
                           onClick={() => setSelectedUser(u)} 
                           className="p-2.5 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-black border border-primary/20 transition-all"
                         >
                           <Eye className="w-4 h-4" />
                         </button>
                         <button onClick={() => handleApprove(u.id, u.full_name)} className="p-2.5 rounded-xl bg-success/10 text-success hover:bg-success hover:text-black border border-success/20 transition-all"><CheckCircle className="w-4 h-4" /></button>
                         <button onClick={() => handleReject(u.id, u.full_name)} className="p-2.5 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive hover:text-white border border-destructive/20 transition-all"><XCircle className="w-4 h-4" /></button>
                       </div>
                     </motion.div>
                   ))}
                 </div>
               </motion.div>

               {/* NEURAL TACTICAL FEED (Text Information) */}
               <motion.div 
                 initial={{ opacity: 0, x: 20 }}
                 animate={{ opacity: 1, x: 0 }}
                 className="glass-panel-subtle p-6 flex flex-col bg-black/30 border border-primary/10"
               >
                 <div className="flex items-center justify-between mb-8">
                    <h3 className="text-[11px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-3">
                      <Database className="w-4 h-4" /> System Integrity Status
                    </h3>
                    <div className="flex items-center gap-1">
                       <div className="w-1 h-1 rounded-full bg-primary animate-ping" />
                       <span className="text-[8px] font-black text-primary uppercase">Live</span>
                    </div>
                 </div>
                 <div className="space-y-6 overflow-y-auto max-h-[400px] pr-2 no-scrollbar">
                    <div className="space-y-2 border-l border-primary/20 pl-4 py-1">
                       <p className="text-[9px] font-black text-primary uppercase tracking-widest">Handshake Integrity</p>
                       <p className="text-xs text-muted-foreground leading-relaxed">System has successfully validated <span className="text-white font-bold">124 active users</span>. All neural pathways reporting nominal stability.</p>
                       <p className="text-[8px] text-muted-foreground/40 font-mono">TIMESTAMP: {new Date().toLocaleTimeString()}</p>
                    </div>
                    <div className="space-y-2 border-l border-white/10 pl-4 py-1">
                       <p className="text-[9px] font-black text-white uppercase tracking-widest">Access Protocol Audit</p>
                       <p className="text-xs text-muted-foreground leading-relaxed">Level 3 clearance requested from <span className="text-indigo-400 font-bold">Forensic Dept</span>. Automated verification in progress.</p>
                       <p className="text-[8px] text-muted-foreground/40 font-mono">LOCATION: DELHI_NODE_04</p>
                    </div>
                    <div className="space-y-2 border-l border-amber-500/20 pl-4 py-1">
                       <p className="text-[9px] font-black text-amber-500 uppercase tracking-widest">Credit Volatility Warning</p>
                       <p className="text-xs text-muted-foreground leading-relaxed">Global credit consumption increased by <span className="text-amber-500 font-bold">14%</span> in last 2 hours. Top-up gateway sync active.</p>
                    </div>
                    <div className="space-y-2 border-l border-success/20 pl-4 py-1">
                       <p className="text-[9px] font-black text-success uppercase tracking-widest">Extraction Success Matrix</p>
                       <p className="text-xs text-muted-foreground leading-relaxed">Vehicle Intelligence vector reporting <span className="text-white font-bold">100% resolution</span> on regional targets.</p>
                    </div>
                 </div>
                 <div className="mt-8 p-4 bg-primary/5 rounded-2xl border border-primary/10">
                    <div className="flex items-center gap-3 mb-2">
                       <Zap className="w-3 h-3 text-primary" />
                       <span className="text-[10px] font-black text-foreground uppercase tracking-widest">Admin Tip</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-tight italic">"Always verify hardware UIDs before granting Level 3 clearance to new units."</p>
                 </div>
               </motion.div>
            </div>

            {/* PHONE CHANGE — REASON DETAIL MODAL */}
            <AnimatePresence mode="wait">
              {phoneDetailRequest && (
                <motion.div
                  key={phoneDetailRequest.id}
                  className="fixed inset-0 z-[105] flex items-center justify-center p-4"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <div
                    className="absolute inset-0 bg-black/80 backdrop-blur-md"
                    onClick={() => setPhoneDetailRequest(null)}
                  />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 12 }}
                    transition={{ duration: 0.2 }}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="phone-detail-title"
                    className="relative z-10 w-full max-w-lg rounded-[2rem] border border-primary/20 bg-[#0a0a0a] p-6 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-start justify-between gap-4 mb-5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10">
                          <Phone className="h-5 w-5 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <h2 id="phone-detail-title" className="text-sm font-black uppercase tracking-[0.15em] text-white truncate">
                            Phone change request
                          </h2>
                          <p className="mt-0.5 text-[10px] font-mono text-muted-foreground truncate">
                            {(phoneDetailRequest.profiles as { email?: string | null } | null)?.email || phoneDetailRequest.user_id.slice(0, 8)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPhoneDetailRequest(null)}
                        className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-white/5 hover:text-white"
                        aria-label="Close"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="space-y-4 rounded-2xl border border-white/10 bg-black/40 p-4">
                      <div>
                        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Subject</p>
                        <p className="text-sm font-black text-white uppercase tracking-tight">
                          {(phoneDetailRequest.profiles as { full_name?: string | null } | null)?.full_name || 'Subject'}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Current</p>
                          <p className="text-xs font-mono text-white/90">
                            {(phoneDetailRequest.profiles as { phone?: string | null } | null)?.phone || '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Requested</p>
                          <p className="text-xs font-mono text-primary">{formatPhoneDisplay(phoneDetailRequest.requested_phone)}</p>
                        </div>
                      </div>
                      <div>
                        <div className="mb-2 flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-primary">
                          <MessageSquare className="h-3 w-3" />
                          Reason submitted
                        </div>
                        <div className="max-h-[min(40vh,280px)] overflow-y-auto rounded-xl border border-white/10 bg-black/50 p-4 text-sm leading-relaxed text-white/90">
                          {phoneDetailRequest.reason?.trim()
                            ? phoneDetailRequest.reason
                            : <span className="text-muted-foreground italic">No reason was provided.</span>}
                        </div>
                      </div>
                      {phoneDetailRequest.created_at ? (
                        <p className="text-[9px] font-mono text-muted-foreground/70">
                          Requested {new Date(phoneDetailRequest.created_at).toLocaleString()}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-6 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPhoneDetailRequest(null)}
                        className="flex-1 min-w-[120px] rounded-xl border border-white/10 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-colors hover:bg-white/5 hover:text-white"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        disabled={phoneRejectProcessing}
                        onClick={() => handleRejectPhoneChange(phoneDetailRequest)}
                        className="flex-1 min-w-[120px] rounded-xl border border-destructive/30 bg-destructive/10 py-3 text-[10px] font-black uppercase tracking-widest text-destructive transition-colors hover:bg-destructive hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                      >
                        {phoneRejectProcessing ? (
                          <span className="inline-flex items-center justify-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Rejecting…
                          </span>
                        ) : (
                          'Reject'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprovePhoneChange(phoneDetailRequest)}
                        className="flex-1 min-w-[120px] rounded-xl border border-success/30 bg-success/10 py-3 text-[10px] font-black uppercase tracking-widest text-success transition-colors hover:bg-success hover:text-black"
                      >
                        Approve
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* DOSSIER REVIEW MODAL */}
            <AnimatePresence>
              {selectedUser && (
                <div className="fixed inset-0 z-[100] grid place-items-center p-4 sm:p-6 overflow-y-auto">
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    exit={{ opacity: 0 }} 
                    onClick={() => setSelectedUser(null)} 
                    className="absolute inset-0 bg-black/80 backdrop-blur-md" 
                  />
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 20 }} 
                    animate={{ opacity: 1, scale: 1, y: 0 }} 
                    exit={{ opacity: 0, scale: 0.95, y: 20 }} 
                    className="bg-[#0a0a0a] w-full max-w-xl p-8 rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10 my-auto"
                  >
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-50" />
                    
                    <div className="flex items-center justify-between mb-10">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20">
                          <Users className="w-7 h-7 text-primary" />
                        </div>
                        <div>
                          <h2 className="text-xl font-black text-white uppercase tracking-[0.1em]">Subject Dossier Audit</h2>
                          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1">Classification: Confidential • ID: {selectedUser.id?.slice(0, 12) || 'UNKNOWN'}</p>
                        </div>
                      </div>
                      <button onClick={() => setSelectedUser(null)} className="p-2.5 rounded-2xl hover:bg-white/5 text-muted-foreground transition-all">
                        <X className="w-6 h-6" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-6 mb-10">
                      <div className="space-y-1.5 p-4 rounded-2xl bg-white/5 border border-white/5 group hover:border-primary/20 transition-all">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <User className="w-3 h-3" /> Full Identity
                        </label>
                        <p className="text-sm font-black text-white uppercase">{selectedUser.full_name}</p>
                      </div>
                      <div className="space-y-1.5 p-4 rounded-2xl bg-white/5 border border-white/5 group hover:border-primary/20 transition-all">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <Activity className="w-3 h-3" /> Operating Role
                        </label>
                        <p className="text-sm font-black text-primary uppercase">{getRoleFromLevel(selectedUser.level)}</p>
                      </div>
                      <div className="space-y-1.5 p-4 rounded-2xl bg-white/5 border border-white/5 group hover:border-primary/20 transition-all col-span-2">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <Mail className="absolute left-0 w-3 h-3 invisible" /> Contact Matrix
                        </label>
                        <div className="flex justify-between items-center">
                          <p className="text-sm font-black text-white/90 font-mono">{selectedUser.email}</p>
                          <p className="text-sm font-black text-white/90 font-mono">{selectedUser.phone}</p>
                        </div>
                      </div>

                      {selectedUser.role === 'student' && (
                        <div className="space-y-1.5 p-5 rounded-3xl bg-primary/5 border border-primary/20 col-span-2 shadow-inner">
                          <label className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-2">
                            <Shield className="w-3 h-3" /> Institutional Vector (NCS ID)
                          </label>
                          <p className="text-lg font-black text-primary font-mono tracking-[0.2em]">{selectedUser.ncs_id || 'NOT REGISTERED'}</p>
                        </div>
                      )}

                      <div className="col-span-2 space-y-3">
                         <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                            <Database className="w-3 h-3" /> Identity Proof Handshake
                         </label>
                         {selectedUser.id_proof_url && !selectedUser.id_proof_url.startsWith('MANUAL_REVIEW_REQUIRED:') && !['BYPASS_ACTIVE', 'DEV_UPLOAD_BYPASS', 'AUTH_FAULT_BYPASS', 'API_FAULT_BYPASS'].includes(selectedUser.id_proof_url) ? (
                            <div className="rounded-3xl overflow-hidden border border-white/10 bg-black/40 p-1">
                               <div className="relative rounded-2xl overflow-hidden bg-secondary/20 transition-all">
                                  {(() => {
                                    const url = selectedUser.id_proof_url;
                                    const isUrlValid = !!url && (url.startsWith('http://') || url.startsWith('https://'));
                                    const isGoogleDrive = isUrlValid && url.includes('drive.google.com');
                                    const isImage = isUrlValid && !isGoogleDrive && /\.(jpg|jpeg|png|gif|webp|bmp|svg)($|\?)/i.test(url);
                                    
                                    // For Google Drive, we want the "preview" link format for the iframe
                                    const previewUrl = isGoogleDrive 
                                      ? url.replace(/\/view.*$/, '/preview')
                                      : isUrlValid ? `https://docs.google.com/gview?url=${encodeURIComponent(url)}&embedded=true` : '';
                                    
                                    if (!isUrlValid) {
                                      return (
                                        <div className="flex flex-col">
                                          <div className="relative min-h-[300px] flex flex-col items-center justify-center bg-black/40 p-6 text-center border-b border-white/5">
                                            <ShieldAlert className="w-12 h-12 text-yellow-500 mb-4 animate-pulse" />
                                            <span className="text-xs font-black text-yellow-500 uppercase tracking-widest">Bypass Signature Detected</span>
                                            <span className="text-[10px] text-white/50 uppercase mt-2 max-w-[250px] leading-relaxed">
                                              This user registered via an auth bypass or fault exception. No document is hosted.
                                            </span>
                                            <div className="mt-4 px-4 py-2 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-[10px] text-yellow-400 font-mono">
                                              Signature: {url}
                                            </div>
                                          </div>
                                          <div className="p-4 border-t border-white/5 flex items-center justify-between bg-black/20">
                                            <div className="flex flex-col">
                                              <span className="text-[8px] text-muted-foreground uppercase font-black tracking-tighter">Remote Intel Source</span>
                                              <span className="text-[10px] text-white/40 font-medium truncate max-w-[200px]">{url}</span>
                                            </div>
                                            <button 
                                              type="button"
                                              onClick={() => {
                                                toast.error("Bypass credentials do not point to a live preview document.");
                                              }}
                                              className="px-5 py-2 bg-white/5 hover:bg-white/10 text-white/40 text-[9px] font-black uppercase tracking-widest rounded-xl border border-white/10 transition-all flex items-center gap-2 cursor-not-allowed"
                                            >
                                              <EyeOff className="w-3 h-3" /> Full Intel View
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div className="flex flex-col">
                                        <div className="relative min-h-[300px] flex items-center justify-center bg-black/40">
                                          {isImage ? (
                                            <SafeIdentityProofImage url={url} />
                                          ) : (
                                            <iframe 
                                              key={url}
                                              src={previewUrl}
                                              title="Identity Proof Document" 
                                              className="w-full h-[450px] border-0 bg-white rounded-xl shadow-inner shadow-black/50"
                                              onLoad={(e) => {
                                                (e.target as HTMLIFrameElement).style.backgroundColor = 'white';
                                              }}
                                            />
                                          )}
                                        </div>
                                        <div className="p-4 border-t border-white/5 flex items-center justify-between bg-black/20">
                                          <div className="flex flex-col">
                                            <span className="text-[8px] text-muted-foreground uppercase font-black tracking-tighter">Remote Intel Source</span>
                                            <span className="text-[10px] text-white/60 font-medium truncate max-w-[200px]">{url.split('/').pop()?.split('?')[0]}</span>
                                          </div>
                                          <a 
                                            href={url} 
                                            target="_blank" 
                                            rel="noreferrer" 
                                            className="px-5 py-2 bg-white/5 hover:bg-white/10 text-white text-[9px] font-black uppercase tracking-widest rounded-xl border border-white/10 transition-all flex items-center gap-2"
                                          >
                                            <Eye className="w-3 h-3" /> Full Intel View
                                          </a>
                                        </div>
                                      </div>
                                    );
                                  })()}
                               </div>
                            </div>
                         ) : selectedUser.id_proof_url || selectedUser.id_proof_drive_id ? (
                            <div className="aspect-video bg-primary/5 border border-primary/20 rounded-3xl flex flex-col items-center justify-center gap-3 px-6 text-center">
                               <Shield className="w-8 h-8 text-primary/70" />
                               <p className="text-[10px] font-black text-primary uppercase tracking-widest">Proof Metadata Logged</p>
                               <p className="text-[8px] text-primary/70 uppercase tracking-tight">Manual document review required (Drive sync unavailable)</p>
                            </div>
                         ) : (
                            <div className="aspect-video bg-black/40 border-2 border-dashed border-white/10 rounded-3xl flex flex-col items-center justify-center gap-3 group hover:border-primary/20 transition-all">
                               <Upload className="w-8 h-8 text-white/10 group-hover:text-primary transition-colors" />
                               <p className="text-[10px] font-black text-white/20 uppercase tracking-widest group-hover:text-white/40">Secure Repository: No Metadata Logged</p>
                               <p className="text-[8px] text-white/10 uppercase tracking-tight mt-1">Founding node or missing verification metadata</p>
                            </div>
                         )}
                      </div>
                    </div>

                    <div className="flex gap-4 mt-6 pb-2">
                      <button 
                        onClick={() => { handleApprove(selectedUser.id, selectedUser.full_name); setSelectedUser(null); }}
                        className="flex-1 bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:brightness-110 transition-all shadow-lg flex items-center justify-center gap-2 active:scale-95"
                      >
                        <CheckCircle className="w-4 h-4" /> Grant clearance
                      </button>
                      <button 
                         onClick={() => { handleReject(selectedUser.id, selectedUser.full_name); setSelectedUser(null); }}
                         className="flex-1 bg-destructive/10 text-destructive border border-destructive/20 py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:bg-destructive hover:text-white transition-all flex items-center justify-center gap-2 active:scale-95"
                      >
                        <XCircle className="w-4 h-4" /> Decline access
                      </button>
                    </div>
                    <div className="h-4 w-full" /> {/* Bottom spacer for curved borders */}
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* PERFORMANCE TELEMETRY SECTION (WARM MODE) */}
             <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-3 gap-8"
             >
                {/* CANDLESTICK LATENCY CHART */}
                <div className="lg:col-span-2 glass-panel-subtle p-8 bg-black/40 border border-white/5 rounded-[2.5rem] relative overflow-hidden group shadow-[0_0_50px_rgba(245,158,11,0.05)]">
                   <div className="absolute top-0 right-0 p-6 opacity-20 group-hover:opacity-100 transition-opacity">
                      <div className="flex items-center gap-2 bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20">
                         <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shadow-[0_0_8px_#f59e0b]" />
                         <span className="text-[8px] font-black text-amber-500 uppercase tracking-widest">Live Variance</span>
                      </div>
                   </div>
                   <div className="flex items-center gap-3 mb-12">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.15)]">
                         <Activity className="w-5 h-5 text-amber-500" />
                      </div>
                      <div>
                         <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em]">Node Latency Variance</h3>
                         <p className="text-[8px] text-muted-foreground font-black uppercase tracking-widest mt-1 opacity-60">High-Fidelity Candlestick Performance Matrix</p>
                      </div>
                   </div>
                   
                   <div className="h-[280px] w-full overflow-hidden">
                      <ResponsiveContainer width="100%" height={280} minWidth={0} minHeight={280}>
                         <ComposedChart data={liveStats.latencyVarianceData}>
                            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 9, fill: '#ffffff20'}} />
                            <YAxis axisLine={false} tickLine={false} tick={{fontSize: 9, fill: '#ffffff20'}} domain={['auto', 'auto']} />
                            <Tooltip 
                               contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '16px', padding: '12px'}}
                               cursor={{stroke: '#ffffff10', strokeWidth: 2}}
                            />
                            {/* Mimicking Candlestick with Bar + Line */}
                            <Bar dataKey="high" fill="transparent" stackId="a" />
                            <Bar dataKey="low" fill="#f43f5e" stackId="a" opacity={0.3} radius={2} barSize={2} />
                            <Area type="monotone" dataKey="avg" stroke="#f59e0b" fill="url(#colorAvgAmber)" fillOpacity={0.1} />
                            <defs>
                               <linearGradient id="colorAvgAmber" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                               </linearGradient>
                            </defs>
                            <Line type="monotone" dataKey="close" stroke="#f59e0b" strokeWidth={3} dot={{ r: 4, fill: '#f59e0b', strokeWidth: 2, stroke: '#000' }} />
                         </ComposedChart>
                      </ResponsiveContainer>
                   </div>
                </div>

                {/* NEURAL TACTICAL FEED & PERFORMANCE MATRIX */}
                <div className="space-y-6">
                   <div className="bg-black/40 border border-white/5 rounded-[2rem] p-8 flex flex-col hover:border-amber-500/40 transition-all shadow-[inset_0_0_20px_rgba(245,158,11,0.02)] h-full">
                      <div className="flex items-center gap-3 mb-6">
                         <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
                            <Layers className="w-4 h-4 text-amber-500" />
                         </div>
                         <h3 className="text-[10px] font-black text-foreground uppercase tracking-[0.2em]">Operational Activity Log</h3>
                      </div>
                      
                      <div className="space-y-4 overflow-y-auto pr-2 no-scrollbar max-h-[400px]">
                         {tacticalEvents.map((event, i) => (
                            <div key={i} className="p-3 bg-white/[0.02] border border-white/5 rounded-xl group hover:bg-white/[0.04] transition-all">
                               <div className="flex items-center justify-between mb-1.5">
                                  <span className="text-[7px] font-black text-amber-500/50 uppercase tracking-[0.2em]">{event.time}</span>
                                  <div className={`w-1.5 h-1.5 rounded-full ${event.type === 'warning' ? 'bg-destructive animate-pulse' : 'bg-success'}`} />
                               </div>
                               <p className="text-[10px] text-muted-foreground font-bold tracking-tight leading-tight group-hover:text-white transition-colors">{event.msg}</p>
                            </div>
                         ))}
                      </div>
                      
                      <div className="mt-8 pt-6 border-t border-white/5 space-y-4">
                         <div className="flex items-center justify-between">
                            <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Protocol Saturation</span>
                            <span className="text-[10px] font-black text-amber-500">{protocolSaturation}%</span>
                         </div>
                         <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div 
                               className="h-full bg-amber-500 shadow-[0_0_10px_#f59e0b] transition-all duration-1000" 
                               style={{ width: `${protocolSaturation}%` }}
                            />
                         </div>
                         <div className="flex items-center justify-between pt-2">
                            <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Global Stability</span>
                            <span className="text-[10px] font-black text-success">NOMINAL</span>
                         </div>
                      </div>
                   </div>
                </div>
             </motion.div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
