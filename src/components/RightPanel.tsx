import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "react-router-dom";
import { Activity, Clock, TrendingUp, Wallet, Zap, CheckCircle, XCircle, Bell } from "lucide-react";

const recentActivity = [
  { label: "Phone Intel query", status: "success", time: "2m ago" },
  { label: "Email breach lookup", status: "success", time: "15m ago" },
  { label: "PAN lookup failed", status: "failed", time: "1h ago" },
  { label: "Vehicle trace", status: "success", time: "2h ago" },
  { label: "GST advanced query", status: "success", time: "5h ago" },
];

const notifications = [
  { text: "Credits running low — top up soon", type: "warning" },
  { text: "New module: Crypto Investigation", type: "info" },
  { text: "System maintenance at 2 AM IST", type: "info" },
];

export function RightPanel() {
  const { user } = useAuth();
  const location = useLocation();

  // Don't show right panel on auth pages
  if (["/login", "/register", "/forgot-password"].includes(location.pathname)) return null;

  return (
    <aside className="fixed right-0 top-0 h-screen w-[260px] bg-[hsl(var(--panel))] border-l border-border flex flex-col z-40 overflow-hidden">
      {/* User card */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center">
            <span className="text-xs font-bold text-primary">{user?.name?.charAt(0)}</span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{user?.name}</p>
            <p className="text-[10px] text-muted-foreground">Level {user?.level} • {user?.role?.replace(/_/g, " ")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-2 border border-border">
          <Wallet className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">₹{user?.credits?.toLocaleString()}</span>
          <span className="text-[10px] text-muted-foreground ml-auto">credits</span>
        </div>
      </div>

      {/* Activity feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Quick stats */}
        <div>
          <div className="flex items-center gap-1.5 mb-2.5">
            <TrendingUp className="w-3 h-3 text-primary" />
            <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Quick Stats</h4>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-card border border-border">
              <span className="text-[10px] text-muted-foreground">Today's Searches</span>
              <span className="text-xs font-semibold text-foreground">24</span>
            </div>
            <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-card border border-border">
              <span className="text-[10px] text-muted-foreground">Success Rate</span>
              <span className="text-xs font-semibold text-success">98.5%</span>
            </div>
            <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-card border border-border">
              <span className="text-[10px] text-muted-foreground">Credits Used Today</span>
              <span className="text-xs font-semibold text-warning">₹145</span>
            </div>
          </div>
        </div>

        {/* Recent activity */}
        <div>
          <div className="flex items-center gap-1.5 mb-2.5">
            <Activity className="w-3 h-3 text-primary" />
            <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Recent Activity</h4>
          </div>
          <div className="space-y-1">
            {recentActivity.map((a, i) => (
              <div key={i} className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg hover:bg-card transition-colors">
                {a.status === "success" ? (
                  <CheckCircle className="w-3 h-3 text-success flex-shrink-0" />
                ) : (
                  <XCircle className="w-3 h-3 text-destructive flex-shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-foreground truncate">{a.label}</p>
                </div>
                <span className="text-[9px] text-muted-foreground flex-shrink-0">{a.time}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Notifications */}
        <div>
          <div className="flex items-center gap-1.5 mb-2.5">
            <Bell className="w-3 h-3 text-primary" />
            <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Notifications</h4>
          </div>
          <div className="space-y-1.5">
            {notifications.map((n, i) => (
              <div key={i} className="py-2 px-2.5 rounded-lg bg-card border border-border">
                <p className="text-[10px] text-foreground leading-relaxed">{n.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom card */}
      <div className="p-4 border-t border-border">
        <div className="bg-primary/10 rounded-lg p-3 border border-primary/20">
          <div className="flex items-center gap-2 mb-1">
            <Zap className="w-3.5 h-3.5 text-primary" />
            <span className="text-[11px] font-semibold text-foreground">Quick Launch</span>
          </div>
          <p className="text-[10px] text-muted-foreground leading-relaxed">Press <kbd className="px-1 py-0.5 rounded bg-card text-[9px] font-mono border border-border">⌘K</kbd> to search any module instantly</p>
        </div>
      </div>
    </aside>
  );
}