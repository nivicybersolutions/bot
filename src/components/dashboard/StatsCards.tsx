import { useState, useEffect } from "react";
import { Search, Activity, Wallet, Clock, Loader2 } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";

export function StatsCards() {

  const { user, profile } = useAuth();
  const [liveStats, setLiveStats] = useState([
    { label: "Total Searches", value: "...", change: "---", up: true, icon: Search, sparkline: [0, 0, 0, 0, 0, 0, 0] },
    { label: "Active Modules", value: "16", change: "ALL_ACTIVE", up: true, icon: Activity, sparkline: [16, 16, 16, 16, 16, 16, 16] },
    { label: "Credits Balance", value: "...", change: "---", up: false, icon: Wallet, sparkline: [0, 0, 0, 0, 0, 0, 0] },
    { label: "Avg Response", value: "...", change: "---", up: true, icon: Clock, sparkline: [0, 0, 0, 0, 0, 0, 0] },
  ]);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    if (!user || !profile) return;
    
    try {
      // 1. Total Searches (IDENTITY FILTERED)
      let countQuery = supabase.from('search_history').select('*', { count: 'exact', head: true });
      if (!profile.is_admin) {
        countQuery = countQuery.eq('user_id', user.id);
      }
      const { count: searchCount } = await countQuery;

      // 2. Latency / Response (IDENTITY FILTERED)
      let latencyQuery = supabase.from('search_history').select('latency').not('latency', 'is', null);
      if (!profile.is_admin) {
        latencyQuery = latencyQuery.eq('user_id', user.id);
      }
      const { data: latencyData } = await latencyQuery;
      
      const avgLatency = latencyData?.length 
        ? (latencyData.reduce((acc, curr) => acc + (curr.latency || 0), 0) / latencyData.length).toFixed(1)
        : "0.0";

      // 3. Update Stats Array
      setLiveStats([
        { 
          label: "Total Searches", 
          value: (searchCount || 0).toLocaleString(), 
          change: "REGISTERED", 
          up: true, 
          icon: Search, 
          sparkline: [20, 40, 30, 50, 45, 60, 55] 
        },
        { 
          label: "Active Modules", 
          value: "16", 
          change: "All online", 
          up: true, 
          icon: Activity, 
          sparkline: [16, 16, 15, 16, 16, 16, 16] 
        },
        { 
          label: "Credits Balance", 
          value: `₹${(profile.credits || 0).toLocaleString()}`, 
          change: profile.credits > 1000 ? "SAFE" : "LOW", 
          up: profile.credits > 1000, 
          icon: Wallet, 
          sparkline: [50, 45, 48, 42, 38, 44, 40] 
        },
        { 
          label: "Avg Response", 
          value: `${avgLatency}ms`, 
          change: "REALTIME", 
          up: true, 
          icon: Clock, 
          sparkline: [20, 18, 22, 15, 12, 14, 12] 
        },
      ]);
    } catch (err) {
      console.error("Stats Fetch Error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 60000); // 1-minute telemetry refresh
    return () => clearInterval(interval);
  }, [user, profile]);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-2">
      {liveStats.map((stat, index) => (
        <div key={stat.label} className="glass-panel-subtle rounded-[2rem] p-5 border border-white/5 card-hover relative overflow-hidden group">
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.15em] opacity-60 group-hover:opacity-100 transition-opacity">{stat.label}</span>
              <div className="w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center border border-white/5">
                {loading && stat.value === "..." ? <Loader2 className="w-4 h-4 text-primary animate-spin" /> : <stat.icon className="w-4 h-4 text-primary" />}
              </div>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-black text-foreground tracking-tighter leading-none mb-1.5">{stat.value}</p>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${stat.up ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                    {stat.change}
                  </span>
                  <span className="text-[8px] text-muted-foreground uppercase font-black tracking-widest opacity-40">VS_PREV</span>
                </div>
              </div>
              <div className="w-16 h-8 opacity-50 group-hover:opacity-100 transition-opacity">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stat.sparkline.map((v) => ({ v }))}>
                    <defs>
                      <linearGradient id={`spark-${index}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey="v" stroke="hsl(var(--primary))" fill={`url(#spark-${index})`} strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-3xl -mr-8 -mt-8 pointer-events-none" />
        </div>
      ))}
    </div>
  );
}