import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { Activity, CheckCircle, XCircle, Wallet, TrendingUp, Bell, Zap } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow } from "date-fns";
import avatar from "@/assets/avatar.png";

const recentActivity = [
  { label: "Phone Intel query", status: "success", time: "2m" },
  { label: "Email breach lookup", status: "success", time: "15m" },
  { label: "PAN lookup failed", status: "failed", time: "1h" },
  { label: "Vehicle trace", status: "success", time: "2h" },
  { label: "GST advanced query", status: "success", time: "5h" },
  { label: "Director phone search", status: "success", time: "6h" },
];

export function RightPanel() {
  const { user, profile, isLoading: authLoading } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [liveActivity, setLiveActivity] = useState<any[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<any[]>([]);
  const [stats, setStats] = useState({ today: 0, success: 100, spent: 0 });

  const fetchStats = async () => {
    if (!profile?.id) return;
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      let query = supabase
        .from('search_history')
        .select('created_at, status, cost');

      if (!profile.is_admin) {
        query = query.eq('user_id', profile.id);
      }

      const { data } = await query;
      
      if (data) {
        const todaySearches = data.filter(s => new Date(s.created_at) >= todayStart).length;
        const successCount = data.filter(s => s.status === 'success').length;
        const totalSpent = data.reduce((acc, curr) => acc + (curr.cost || 0), 0);
        const rate = data.length > 0 ? (successCount / data.length) * 100 : 100;

        setStats({
          today: todaySearches,
          success: rate,
          spent: totalSpent
        });
      }
    } catch (e) {}
  };

  const fetchNotifications = async () => {
    if (!profile?.is_admin) return;
    try {
      const { data } = await supabase
        .from('admin_notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);
      if (data) setAdminNotifications(data);
    } catch (e) {}
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      const { error } = await supabase
        .from('admin_notifications')
        .update({ read: true })
        .eq('id', id);
      if (!error) {
        setAdminNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
        toast.success("Notification marked as read");
      }
    } catch (e) {}
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [profile]);

  useEffect(() => {
    const fetchRecent = async () => {
      try {
        if (profile?.role === 'digital_forensic' || profile?.department?.startsWith('L') || window.location.pathname.includes('/admin')) {
          const res = await fetch('/api/admin/system-logs');
          const json = await res.json();
          if (json.data) {
            setLiveActivity(json.data.slice(0, 6).map((d: any) => ({
              label: `${d.profiles?.full_name?.split(' ')[0]}: ${d.module}`,
              status: d.status === 'success' ? "success" : "failed",
              time: new Date(d.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            })));
          }
        } else {
          const { data } = await supabase
            .from('search_history')
            .select('module, query, created_at, status')
            .order('created_at', { ascending: false })
            .limit(6);
          
          if (data) {
            setLiveActivity(data.map(d => ({
              label: `${d.module}: ${d.query}`,
              status: d.status === 'success' ? "success" : "failed",
              time: new Date(d.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            })));
          }
        }
      } catch (err) {
        console.warn("Activity fetch error", err);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchRecent();
    fetchStats();
    const interval = setInterval(() => {
      fetchRecent();
      fetchStats();
    }, 30000); // Auto-refresh every 30s
    return () => clearInterval(interval);
  }, [profile]);

  if (isLoading || authLoading) {
    return (
      <div className="w-[220px] flex-shrink-0 flex flex-col gap-3 h-full">
        {/* User Card Skeleton */}
        <div className="glass-panel flex-shrink-0 rounded-[1.5rem] p-3 flex flex-col gap-3">
          <div className="flex gap-2.5">
            <Skeleton className="w-8 h-8 rounded-full bg-white/10" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-3 w-3/4 bg-white/10" />
              <Skeleton className="h-2 w-1/2 bg-white/10" />
            </div>
          </div>
          <Skeleton className="h-8 w-full rounded-xl bg-white/10" />
        </div>

        {/* Activity Card Skeleton */}
        <div className="glass-panel rounded-[1.5rem] flex-1 flex flex-col p-3 overflow-hidden">
          <Skeleton className="h-3 w-1/3 mb-4 bg-white/10" />
          <div className="flex-1 space-y-3">
            {[1, 2, 3, 4, 5, 6].map(i => (
               <Skeleton key={i} className="h-6 w-full rounded-md bg-white/10" />
            ))}
          </div>
          <div className="space-y-2 mt-auto pt-3">
             <Skeleton className="h-7 w-full rounded-lg bg-white/5" />
             <Skeleton className="h-7 w-full rounded-lg bg-white/5" />
             <Skeleton className="h-7 w-full rounded-lg bg-white/5" />
          </div>
        </div>

        {/* Alerts & Bottom Skeletons */}
        <Skeleton className="glass-panel flex-shrink-0 rounded-[1.5rem] h-[75px] w-full bg-white/5" />
        <Skeleton className="glass-panel flex-shrink-0 rounded-[1.5rem] h-[55px] w-full bg-white/5" />
      </div>
    );
  }

  return (
    <div className="w-[220px] flex-shrink-0 flex flex-col gap-3 h-full">
      {/* User / credits card */}
      <div className="glass-panel rounded-2xl p-3">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-full overflow-hidden border border-primary/30 shadow-[0_0_10px_rgba(182,230,206,0.2)] bg-generic-gradient flex items-center justify-center">
            {profile?.full_name ? (
              <span className="text-[12px] font-bold text-black uppercase tracking-tighter">{profile.full_name.charAt(0)}</span>
            ) : avatar ? (
              <img src={avatar} alt={"User"} className="w-full h-full object-cover" />
            ) : (
              <span className="text-[10px] font-bold text-black">U</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-foreground truncate">{profile?.full_name || profile?.email || "System User"}</p>
            <p className="text-[9px] text-muted-foreground">L{profile?.level || 1} • {profile?.role?.replace(/_/g, " ") || "Operator"}</p>
          </div>
        </div>
        <button 
          onClick={() => toast.success("Opening wallet top-up portal...")}
          className="w-full flex items-center gap-2 bg-secondary hover:bg-secondary/80 transition-colors rounded-xl px-3 py-2 cursor-pointer"
        >
          <Wallet className="w-3 h-3 text-primary" />
          <span className="text-[11px] font-bold text-foreground">₹{profile?.credits?.toLocaleString() || "0"}</span>
          <span className="text-[9px] text-muted-foreground ml-auto">credits</span>
        </button>
      </div>

      {/* Activity list card */}
      <div className="glass-panel rounded-2xl flex-1 flex flex-col overflow-hidden">
        <div className="px-3 pt-3 pb-2 flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-primary" />
          <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Activity</h4>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {liveActivity.length === 0 ? (
             <div className="px-4 py-8 text-center text-[10px] text-muted-foreground uppercase font-bold tracking-tighter opacity-40">No activity yet</div>
          ) : liveActivity.map((a, i) => (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              key={i} 
              onClick={() => toast.info(`Viewing details for ${a.label}`)}
              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-secondary cursor-pointer transition-colors"
            >
              <div className="flex-shrink-0">
                {a.status === "success" ? (
                  <CheckCircle className="w-3.5 h-3.5 text-success" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-destructive" />
                )}
              </div>
              <span className="text-[10px] text-foreground truncate flex-1">{a.label}</span>
              <span className="text-[9px] text-muted-foreground flex-shrink-0">{a.time}</span>
            </motion.div>
          ))}
        </div>

        {/* Quick stats */}
        <div className="px-2 pb-2 space-y-1">
          <button onClick={() => toast.info(`You have executed ${stats.today} intelligence searches today.`)} className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-all border border-transparent hover:border-primary/20">
            <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest">Today</span>
            <span className="text-[10px] font-black text-foreground">{stats.today} searches</span>
          </button>
          <button onClick={() => toast.info(`Current system reliability at ${stats.success.toFixed(1)}%.`)} className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-all border border-transparent hover:border-success/20">
            <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest">Success</span>
            <span className="text-[10px] font-black text-success">{stats.success.toFixed(1)}%</span>
          </button>
          <button onClick={() => toast.info(`Total bandwidth consumption: ₹${stats.spent}`)} className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 transition-all border border-transparent hover:border-warning/20">
            <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest">Spent</span>
            <span className="text-[10px] font-black text-warning">₹{stats.spent}</span>
          </button>
        </div>
      </div>

      {/* Notifications card */}
      <div className="glass-panel rounded-2xl p-3 flex-shrink-0 flex flex-col overflow-hidden max-h-[250px]">
        <div className="flex items-center gap-1.5 mb-2 px-1">
          <Bell className="w-3 h-3 text-primary" />
          <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Alerts</h4>
          {adminNotifications.filter(n => !n.read).length > 0 && (
            <span className="ml-auto w-4 h-4 rounded-full bg-destructive flex items-center justify-center text-[8px] font-bold text-white shadow-[0_0_5px_rgba(239,68,68,0.4)]">
              {adminNotifications.filter(n => !n.read).length}
            </span>
          )}
        </div>
        
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 cyber-scroll">
          {adminNotifications.length === 0 ? (
            <div className="px-3 py-6 text-center">
               <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest opacity-40">No priority alerts</p>
            </div>
          ) : adminNotifications.map((n) => (
            <div 
              key={n.id} 
              onClick={() => handleMarkAsRead(n.id)}
              className={`p-2 rounded-xl border transition-all cursor-pointer group ${n.read ? 'bg-black/20 border-white/5 opacity-60' : 'bg-destructive/5 border-destructive/20 hover:border-destructive/40'}`}
            >
              <div className="flex items-center justify-between mb-1">
                 <span className={`text-[8px] font-black uppercase tracking-widest ${n.read ? 'text-zinc-500' : 'text-destructive'}`}>{n.type?.replace(/_/g, ' ')}</span>
                 <span className="text-[7px] text-zinc-600 font-mono">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true }).replace('about ', '')}</span>
              </div>
              <p className={`text-[9px] leading-tight font-bold ${n.read ? 'text-zinc-400' : 'text-white'}`}>{n.node_name}</p>
              <p className="text-[8px] text-muted-foreground line-clamp-2 mt-1 decoration-destructive/20 group-hover:underline underline-offset-4">{n.reason}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom card */}
      <motion.button 
        whileHover={{ scale: 1.02 }}
        onClick={() => toast.success("System routing is nominal. All nodes active.")}
        className="glass-panel rounded-2xl p-3 text-left hover:bg-white/10 transition-colors cursor-pointer block border-success/20 overflow-hidden group"
      >
        <div className="flex items-center gap-2 mb-1">
          <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse shadow-[0_0_10px_#10b981]" />
          <span className="text-[10px] font-bold text-foreground uppercase tracking-widest">System Node</span>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-[9px] text-success font-black tracking-tighter uppercase">Status: Nominal</p>
          <div className="flex gap-0.5">
            {[1, 2, 3].map(i => (
              <motion.div 
                key={i}
                animate={{ height: [4, 8, 4] }}
                transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                className="w-0.5 bg-success/40 rounded-full"
              />
            ))}
          </div>
        </div>
      </motion.button>
    </div>
  );
}