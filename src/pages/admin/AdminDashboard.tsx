import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Users, Clock, Wallet, Activity, AlertTriangle, CheckCircle, XCircle } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";

const stats = [
  { label: "Total Users", value: "342", icon: Users, change: "+12 this week" },
  { label: "Pending Approvals", value: "8", icon: AlertTriangle, change: "Needs review" },
  { label: "Credits Issued", value: "₹1.2M", icon: Wallet, change: "+₹45K today" },
  { label: "Active Sessions", value: "67", icon: Activity, change: "Real-time" },
];

const chartData = [
  { date: "Mon", users: 45, searches: 320 },
  { date: "Tue", users: 52, searches: 410 },
  { date: "Wed", users: 48, searches: 380 },
  { date: "Thu", users: 61, searches: 520 },
  { date: "Fri", users: 55, searches: 480 },
  { date: "Sat", users: 38, searches: 290 },
  { date: "Sun", users: 42, searches: 350 },
];

const pendingUsers = [
  { name: "Priya Sharma", email: "priya@example.com", role: "Student", submitted: "2 hrs ago" },
  { name: "Raj Kumar", email: "raj@police.gov.in", role: "Law Enforcement", submitted: "5 hrs ago" },
  { name: "Anita Singh", email: "anita@forensics.org", role: "Digital Forensic", submitted: "1 day ago" },
];

const AdminDashboard = () => {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate API/Supabase data fetch for the Admin Dashboard
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <DashboardLayout title="Admin Dashboard">
      <div className="space-y-5 animate-slide-in">
        {isLoading ? (
          <div className="space-y-5">
            {/* Top Stats Skeleton */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                 <Skeleton key={i} className="h-28 w-full rounded-[1.5rem] bg-white/5 border border-white/5" />
              ))}
            </div>

            {/* Bottom Row Skeletons */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <Skeleton className="h-[300px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
              <div className="glass-panel-subtle p-5 flex flex-col gap-3">
                 <Skeleton className="h-6 w-3/4 rounded-md bg-white/5" />
                 <Skeleton className="h-16 w-full rounded-xl bg-white/5 mt-2" />
                 <Skeleton className="h-16 w-full rounded-xl bg-white/5" />
                 <Skeleton className="h-16 w-full rounded-xl bg-white/5" />
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {stats.map((s) => (
                <div key={s.label} className="glass-panel-subtle p-5 card-hover">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] text-muted-foreground">{s.label}</span>
                    <s.icon className="w-4 h-4 text-primary" />
                  </div>
                  <p className="text-xl font-bold text-foreground">{s.value}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">{s.change}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <div className="glass-panel-subtle p-5">
                <h3 className="text-sm font-semibold text-foreground mb-4">Activity Overview</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="adminGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6c63ff" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#6c63ff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#555" }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#555" }} />
                    <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
                    <Area type="monotone" dataKey="searches" stroke="#6c63ff" fill="url(#adminGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="glass-panel-subtle p-5">
                <h3 className="text-sm font-semibold text-foreground mb-4">Pending Approvals</h3>
                <div className="space-y-3">
                  {pendingUsers.map((u) => (
                    <div key={u.email} className="flex items-center justify-between p-3 bg-secondary rounded-lg">
                      <div>
                        <p className="text-xs font-medium text-foreground">{u.name}</p>
                        <p className="text-[10px] text-muted-foreground">{u.email} • {u.role}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <button className="p-1.5 rounded bg-success/10 hover:bg-success/20"><CheckCircle className="w-3.5 h-3.5 text-success" /></button>
                        <button className="p-1.5 rounded bg-destructive/10 hover:bg-destructive/20"><XCircle className="w-3.5 h-3.5 text-destructive" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
