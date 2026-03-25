import { DashboardLayout } from "@/components/DashboardLayout";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, RadarChart, PolarGrid, PolarAngleAxis, Radar } from "recharts";

const revenueData = [
  { month: "Jan", revenue: 45000 }, { month: "Feb", revenue: 52000 }, { month: "Mar", revenue: 61000 },
  { month: "Apr", revenue: 58000 }, { month: "May", revenue: 72000 }, { month: "Jun", revenue: 85000 },
];

const levelDist = [
  { name: "Level 1", value: 180, color: "#6c63ff" },
  { name: "Level 2", value: 120, color: "#3ecf70" },
  { name: "Level 3", value: 42, color: "#e09052" },
];

const moduleUsage = [
  { module: "Phone", usage: 85 }, { module: "Email", usage: 65 }, { module: "Vehicle", usage: 45 },
  { module: "Corporate", usage: 30 }, { module: "Intel", usage: 55 }, { module: "Standalone", usage: 40 },
];

const Reports = () => {
  return (
    <DashboardLayout title="Reports & Analytics">
      <div className="space-y-5 animate-slide-in">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="bg-card rounded-xl p-5 border border-border">
            <h3 className="text-sm font-semibold text-foreground mb-4">Revenue Trend</h3>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={revenueData}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6c63ff" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#6c63ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#555" }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#555" }} />
                <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
                <Area type="monotone" dataKey="revenue" stroke="#6c63ff" fill="url(#revGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-card rounded-xl p-5 border border-border">
            <h3 className="text-sm font-semibold text-foreground mb-4">User Level Distribution</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={levelDist} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
                  {levelDist.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex justify-center gap-4 mt-2">
              {levelDist.map((l) => (
                <div key={l.name} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: l.color }} />
                  {l.name} ({l.value})
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-5 border border-border">
          <h3 className="text-sm font-semibold text-foreground mb-4">Module Usage (Radar)</h3>
          <div className="flex justify-center">
            <ResponsiveContainer width="100%" height={300}>
              <RadarChart data={moduleUsage}>
                <PolarGrid stroke="#1e1e1e" />
                <PolarAngleAxis dataKey="module" tick={{ fontSize: 10, fill: "#aaa" }} />
                <Radar name="Usage" dataKey="usage" stroke="#6c63ff" fill="#6c63ff" fillOpacity={0.2} />
                <Tooltip contentStyle={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Reports;
