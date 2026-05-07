import { useState, useEffect } from "react";
import { Gift, Users, AlertTriangle, TrendingUp, Loader2, Shield, Wallet, Clock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { motion } from "framer-motion";

interface ReferralLog {
  id: string;
  referrer_user_id: string;
  referred_user_id: string;
  referral_code_used: string;
  reward_given_to_referrer: number;
  reward_given_to_referred_user: number;
  created_at: string;
  referrer_name: string;
  referrer_email: string;
  referred_name: string;
  referred_email: string;
}

interface TopReferrer {
  id: string;
  name: string;
  email: string;
  count: number;
  credits: number;
}

interface SuspiciousUser {
  user_id: string;
  name: string;
  email: string;
  referrals_in_24h: number;
}

const ReferralManagement = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<{
    total_referrals: number;
    total_rewards_distributed: number;
    top_referrers: TopReferrer[];
    suspicious_activity: SuspiciousUser[];
    referral_logs: ReferralLog[];
  } | null>(null);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/referrals', {
        headers: { 'Authorization': `Bearer ${session?.access_token}` }
      });
      if (!res.ok) throw new Error('Failed to fetch referral data');
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      console.error('[ReferralAdmin] Fetch error:', err);
      toast.error("Failed to load referral data.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Gift className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white uppercase tracking-[0.15em]">Referral Intelligence</h2>
            <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">Referral network tracking & reward audit</p>
          </div>
        </div>
        <button
          onClick={fetchData}
          className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-[10px] font-bold uppercase tracking-widest text-muted-foreground hover:text-white"
        >
          Refresh
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Referrals", value: data?.total_referrals || 0, icon: Users, color: "text-primary" },
          { label: "Rewards Distributed", value: `${data?.total_rewards_distributed || 0} CC`, icon: Wallet, color: "text-amber-500" },
          { label: "Top Referrers", value: data?.top_referrers?.length || 0, icon: TrendingUp, color: "text-primary" },
          { label: "Suspicious Activity", value: data?.suspicious_activity?.length || 0, icon: AlertTriangle, color: data?.suspicious_activity?.length ? "text-destructive" : "text-muted-foreground" },
        ].map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-panel-subtle p-5 border border-white/5 relative overflow-hidden group"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] uppercase font-black tracking-[0.2em] text-muted-foreground opacity-60">{stat.label}</span>
              <div className="p-2 rounded-xl bg-primary/5 border border-primary/10">
                <stat.icon className={`w-4 h-4 ${stat.color}`} />
              </div>
            </div>
            <p className="text-2xl font-black text-foreground">{stat.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Top Referrers */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel-subtle p-6 border border-white/5"
        >
          <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" /> Top Referrers
          </h3>
          <div className="space-y-3">
            {(data?.top_referrers || []).length === 0 ? (
              <div className="flex flex-col items-center py-10 opacity-30">
                <Users className="w-8 h-8 mb-2" />
                <p className="text-[9px] uppercase font-black tracking-[0.3em]">No referral data</p>
              </div>
            ) : (
              data?.top_referrers.map((r, i) => (
                <div key={r.id} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/5 hover:border-primary/20 transition-all group">
                  <div className="flex items-center gap-3">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-black ${
                      i === 0 ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' :
                      i === 1 ? 'bg-primary/10 text-primary border border-primary/20' :
                      'bg-white/5 text-muted-foreground border border-white/10'
                    }`}>
                      #{i + 1}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-primary transition-colors">{r.name}</p>
                      <p className="text-[8px] text-muted-foreground font-mono">{r.email}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-black text-primary">{r.count} refs</p>
                    <p className="text-[8px] text-muted-foreground">+{r.credits} CC</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>

        {/* Suspicious Activity */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel-subtle p-6 border border-white/5"
        >
          <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-destructive" /> Suspicious Activity
          </h3>
          <div className="space-y-3">
            {(data?.suspicious_activity || []).length === 0 ? (
              <div className="flex flex-col items-center py-10 opacity-30">
                <Shield className="w-8 h-8 text-success mb-2" />
                <p className="text-[9px] uppercase font-black tracking-[0.3em] text-success">All Clear</p>
                <p className="text-[8px] text-muted-foreground mt-1">No suspicious referral patterns detected</p>
              </div>
            ) : (
              data?.suspicious_activity.map((s) => (
                <div key={s.user_id} className="p-4 rounded-xl bg-destructive/5 border border-destructive/20">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-3 h-3 text-destructive" />
                    <p className="text-xs font-black text-destructive uppercase">{s.name}</p>
                  </div>
                  <p className="text-[9px] text-muted-foreground">{s.email}</p>
                  <p className="text-[10px] text-destructive font-bold mt-1">
                    {s.referrals_in_24h} referrals in last 24 hours
                  </p>
                </div>
              ))
            )}
          </div>
        </motion.div>

        {/* Referral Config Info */}
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel-subtle p-6 border border-primary/10 bg-black/30"
        >
          <h3 className="text-[11px] font-black text-primary uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
            <Gift className="w-4 h-4" /> Reward Configuration
          </h3>
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5">
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Referrer Reward</p>
              <p className="text-xl font-black text-primary">+50 Credits</p>
              <p className="text-[8px] text-muted-foreground mt-1">Awarded when referred user is approved</p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5">
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">New User Bonus</p>
              <p className="text-xl font-black text-primary">+25 Credits</p>
              <p className="text-[8px] text-muted-foreground mt-1">Welcome bonus for using a referral code</p>
            </div>
            <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
              <p className="text-[9px] font-black text-primary uppercase tracking-widest mb-1">Security Rules</p>
              <ul className="text-[9px] text-muted-foreground space-y-1.5 mt-2">
                <li className="flex items-center gap-2"><Shield className="w-2.5 h-2.5 text-primary flex-shrink-0" /> Self-referrals blocked</li>
                <li className="flex items-center gap-2"><Shield className="w-2.5 h-2.5 text-primary flex-shrink-0" /> Duplicate rewards prevented</li>
                <li className="flex items-center gap-2"><Shield className="w-2.5 h-2.5 text-primary flex-shrink-0" /> Atomic transaction processing</li>
                <li className="flex items-center gap-2"><AlertTriangle className="w-2.5 h-2.5 text-amber-500 flex-shrink-0" /> {">"}5 referrals/24h flagged</li>
              </ul>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Referral Logs Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel-subtle p-6 border border-white/5"
      >
        <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
          <Clock className="w-4 h-4 text-primary" /> Referral Transaction Logs
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left text-[9px] font-black text-muted-foreground uppercase tracking-widest py-3 px-3">Referrer</th>
                <th className="text-left text-[9px] font-black text-muted-foreground uppercase tracking-widest py-3 px-3">Referred User</th>
                <th className="text-left text-[9px] font-black text-muted-foreground uppercase tracking-widest py-3 px-3">Code Used</th>
                <th className="text-right text-[9px] font-black text-muted-foreground uppercase tracking-widest py-3 px-3">Referrer Reward</th>
                <th className="text-right text-[9px] font-black text-muted-foreground uppercase tracking-widest py-3 px-3">User Bonus</th>
                <th className="text-right text-[9px] font-black text-muted-foreground uppercase tracking-widest py-3 px-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {(data?.referral_logs || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-[10px] text-muted-foreground uppercase tracking-widest opacity-40">
                    No referral transactions recorded
                  </td>
                </tr>
              ) : (
                data?.referral_logs.map((log) => (
                  <tr key={log.id} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-3">
                      <p className="text-xs font-bold text-white">{log.referrer_name}</p>
                      <p className="text-[8px] text-muted-foreground font-mono">{log.referrer_email}</p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-xs font-bold text-white">{log.referred_name}</p>
                      <p className="text-[8px] text-muted-foreground font-mono">{log.referred_email}</p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-xs font-mono font-black text-primary/70 bg-primary/5 px-2 py-1 rounded">{log.referral_code_used}</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="text-xs font-black text-primary">+{log.reward_given_to_referrer}</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="text-xs font-black text-primary/70">+{log.reward_given_to_referred_user}</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="text-[10px] text-muted-foreground">{new Date(log.created_at).toLocaleDateString()}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
};

export default ReferralManagement;
