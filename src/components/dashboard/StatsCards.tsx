import { Search, Activity, Wallet, Clock } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

const stats = [
  { label: "Total Searches", value: "2,847", change: "+17%", up: true, icon: Search, sparkline: [20, 40, 30, 50, 45, 60, 55] },
  { label: "Active Modules", value: "16", change: "All online", up: true, icon: Activity, sparkline: [16, 16, 15, 16, 16, 16, 16] },
  { label: "Credits Balance", value: "₹4,230", change: "-8%", up: false, icon: Wallet, sparkline: [50, 45, 48, 42, 38, 44, 40] },
  { label: "Avg Response", value: "1.2s", change: "-24%", up: true, icon: Clock, sparkline: [20, 18, 22, 15, 12, 14, 12] },
];

export function StatsCards() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-2">
      {stats.map((stat, index) => (
        <div key={stat.label} className="glass-panel-subtle rounded-[2rem] p-5 border border-white/5 card-hover relative overflow-hidden group">
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.15em] opacity-60 group-hover:opacity-100 transition-opacity">{stat.label}</span>
              <div className="w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center border border-white/5">
                <stat.icon className="w-4 h-4 text-primary" />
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
          
          {/* Subtle Background Glow */}
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-3xl -mr-8 -mt-8 pointer-events-none" />
        </div>
      ))}
    </div>
  );
}