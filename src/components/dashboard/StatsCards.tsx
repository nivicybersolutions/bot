import { Search, Phone, Mail, Car, Shield, Activity, Wallet, Clock } from "lucide-react";

const stats = [
  { label: "Total Searches", value: "2,847", change: "+17%", up: true, icon: Search },
  { label: "Active Modules", value: "16", change: "All online", up: true, icon: Activity },
  { label: "Credits Balance", value: "₹4,230", change: "-8%", up: false, icon: Wallet },
  { label: "Avg Response", value: "1.2s", change: "-24%", up: true, icon: Clock },
];

export function StatsCards() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="glass-card rounded-xl p-5 hover:glow-primary transition-all duration-300 group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">{stat.label}</span>
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
              <stat.icon className="w-4 h-4 text-primary" />
            </div>
          </div>
          <p className="text-2xl font-bold text-foreground font-display tracking-wide">{stat.value}</p>
          <p className={`text-xs mt-1 font-medium ${stat.up ? "text-success" : "text-destructive"}`}>
            {stat.change}
          </p>
        </div>
      ))}
    </div>
  );
}
