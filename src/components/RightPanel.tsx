import { useAuth } from "@/contexts/AuthContext";
import { Activity, CheckCircle, XCircle, Wallet, TrendingUp, Bell, Zap } from "lucide-react";

const recentActivity = [
  { label: "Phone Intel query", status: "success", time: "2m" },
  { label: "Email breach lookup", status: "success", time: "15m" },
  { label: "PAN lookup failed", status: "failed", time: "1h" },
  { label: "Vehicle trace", status: "success", time: "2h" },
  { label: "GST advanced query", status: "success", time: "5h" },
  { label: "Director phone search", status: "success", time: "6h" },
];

export function RightPanel() {
  const { user } = useAuth();

  return (
    <div className="w-[220px] flex-shrink-0 flex flex-col gap-2">
      {/* User / credits card */}
      <div className="bg-card rounded-2xl border border-border p-3">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
            <span className="text-[10px] font-bold text-primary">{user?.name?.charAt(0)}</span>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-foreground truncate">{user?.name}</p>
            <p className="text-[9px] text-muted-foreground">L{user?.level} • {user?.role?.replace(/_/g, " ")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-secondary rounded-xl px-3 py-2">
          <Wallet className="w-3 h-3 text-primary" />
          <span className="text-[11px] font-bold text-foreground">₹{user?.credits?.toLocaleString()}</span>
          <span className="text-[9px] text-muted-foreground ml-auto">credits</span>
        </div>
      </div>

      {/* Activity list card */}
      <div className="bg-card rounded-2xl border border-border flex-1 flex flex-col overflow-hidden">
        <div className="px-3 pt-3 pb-2 flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-primary" />
          <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Activity</h4>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {recentActivity.map((a, i) => (
            <div key={i} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-secondary transition-colors">
              <div className="flex-shrink-0">
                {a.status === "success" ? (
                  <CheckCircle className="w-3.5 h-3.5 text-success" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-destructive" />
                )}
              </div>
              <span className="text-[10px] text-foreground truncate flex-1">{a.label}</span>
              <span className="text-[9px] text-muted-foreground flex-shrink-0">{a.time}</span>
            </div>
          ))}
        </div>

        {/* Quick stats */}
        <div className="px-2 pb-2 space-y-1">
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-secondary">
            <span className="text-[9px] text-muted-foreground">Today</span>
            <span className="text-[10px] font-semibold text-foreground">24 searches</span>
          </div>
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-secondary">
            <span className="text-[9px] text-muted-foreground">Success</span>
            <span className="text-[10px] font-semibold text-success">98.5%</span>
          </div>
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-secondary">
            <span className="text-[9px] text-muted-foreground">Spent</span>
            <span className="text-[10px] font-semibold text-warning">₹145</span>
          </div>
        </div>
      </div>

      {/* Notifications card */}
      <div className="bg-card rounded-2xl border border-border p-3">
        <div className="flex items-center gap-1.5 mb-2">
          <Bell className="w-3 h-3 text-primary" />
          <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Alerts</h4>
          <span className="ml-auto w-4 h-4 rounded-full bg-primary flex items-center justify-center text-[8px] font-bold text-primary-foreground">3</span>
        </div>
        <p className="text-[10px] text-foreground leading-relaxed">Credits running low</p>
        <p className="text-[9px] text-muted-foreground mt-0.5">Top up to continue searches</p>
      </div>

      {/* Bottom card */}
      <div className="bg-secondary rounded-2xl border border-border p-3">
        <div className="flex items-center gap-2 mb-1">
          <TrendingUp className="w-3.5 h-3.5 text-success" />
          <span className="text-[10px] font-semibold text-foreground">System Status</span>
        </div>
        <p className="text-[9px] text-success">All APIs Online</p>
      </div>
    </div>
  );
}