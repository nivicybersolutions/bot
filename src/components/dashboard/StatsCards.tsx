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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {stats.map((stat) => (
        <div key={stat.label} className="bg-card rounded-xl p-4 border border-border card-hover">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-muted-foreground">{stat.label}</span>
            <stat.icon className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xl font-bold text-foreground">{stat.value}</p>
              <p className={`text-[10px] mt-0.5 font-medium ${stat.up ? "text-success" : "text-destructive"}`}>{stat.change}</p>
            </div>
            <div className="w-16 h-8">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stat.sparkline.map((v, i) => ({ v }))}>
                  <defs>
                    <linearGradient id={`spark-${stat.label}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6c63ff" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#6c63ff" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="v" stroke="#6c63ff" fill={`url(#spark-${stat.label})`} strokeWidth={1.5} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
