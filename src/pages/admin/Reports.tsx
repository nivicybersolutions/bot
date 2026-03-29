import { useState, useEffect } from "react";
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, 
  PieChart, Pie, Cell, RadarChart, PolarGrid, PolarAngleAxis, Radar, 
  BarChart, Bar, CartesianGrid 
} from "recharts";
import { Activity, Users, ShieldAlert, Cpu, Server, Network, CreditCard, ChevronRight, Zap, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

// --- MOCK DATA ---
const revenueData = [
  { time: "00:00", cost: 120, issues: 0 }, { time: "04:00", cost: 340, issues: 1 }, 
  { time: "08:00", cost: 890, issues: 2 }, { time: "12:00", cost: 1450, issues: 5 }, 
  { time: "16:00", cost: 2300, issues: 1 }, { time: "20:00", cost: 1800, issues: 0 },
];

const moduleUsageData = [
  { module: "Phone", usage: 850 }, { module: "Email", usage: 650 }, { module: "Vehicle", usage: 450 },
  { module: "Corporate", usage: 300 }, { module: "UPI/Fin", usage: 550 }, { module: "IP/Geo", usage: 400 },
];

const hitRateData = [
  { name: 'Successful Hits', value: 8432, color: '#3ecf70' },
  { name: 'Dead Ends', value: 1239, color: '#e05252' },
  { name: 'Rate Limited', value: 445, color: '#e09052' },
];

const topUsers = [
  { id: "A1X-992", name: "Priya Sharma", level: "L3", queries: 1240, favorite: "Phone", status: "Active" },
  { id: "B4-411", name: "Rahul Singh", level: "L2", queries: 890, favorite: "UPI/Fin", status: "Active" },
  { id: "C9-002", name: "Amit Verma", level: "L1", queries: 45, favorite: "Vehicle", status: "Inactive" },
  { id: "X1-999", name: "Nexus Admin", level: "God", queries: 5400, favorite: "All", status: "Active" },
];

const healthData = [
  { name: "Zephrex API", uptime: "99.9%", latency: "140ms", status: "Operational" },
  { name: "Supabase DB", uptime: "100%", latency: "42ms", status: "Optimal" },
  { name: "Vahan DB (Gov)", uptime: "94.2%", latency: "850ms", status: "Degraded" },
  { name: "Mail-Trace", uptime: "99.1%", latency: "210ms", status: "Operational" },
];

export default function Reports() {
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("Overview");

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 1500);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-4 w-full h-full animate-in fade-in duration-500">
        <div className="flex gap-4">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 w-full rounded-2xl bg-white/5 border border-white/5" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton className="lg:col-span-2 h-[300px] rounded-2xl bg-white/5 border border-white/5" />
          <Skeleton className="h-[300px] rounded-2xl bg-white/5 border border-white/5" />
        </div>
        <Skeleton className="h-[400px] w-full rounded-2xl bg-white/5 border border-white/5" />
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full h-full pb-10 xl:overflow-hidden animate-in fade-in zoom-in-95 duration-300">
      
      {/* KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 shrink-0">
        <div className="glass-panel-subtle p-4 border border-success/20">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] uppercase text-muted-foreground font-bold tracking-widest">Global Uptime</span>
            <Activity className="w-4 h-4 text-success animate-pulse" />
          </div>
          <p className="text-2xl font-bold">99.98%</p>
          <p className="text-[10px] text-success mt-1">All core nodes operational</p>
        </div>

        <div className="glass-panel-subtle p-4 border border-primary/20">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] uppercase text-muted-foreground font-bold tracking-widest">Queries (24H)</span>
            <Network className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-bold">14,289</p>
          <p className="text-[10px] text-primary mt-1">+12% from previous day</p>
        </div>

        <div className="glass-panel-subtle p-4 border border-destructive/20">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] uppercase text-muted-foreground font-bold tracking-widest">Security Blocks</span>
            <ShieldAlert className="w-4 h-4 text-destructive" />
          </div>
          <p className="text-2xl font-bold">42</p>
          <p className="text-[10px] text-destructive mt-1">Failed MAC / PW Attempts</p>
        </div>

        <div className="glass-panel-subtle p-4 border border-orange-500/20">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] uppercase text-muted-foreground font-bold tracking-widest">Credits Burned</span>
            <CreditCard className="w-4 h-4 text-orange-400" />
          </div>
          <p className="text-2xl font-bold">₹8,450</p>
          <p className="text-[10px] text-orange-400 mt-1">High consumption detected</p>
        </div>
      </div>

      <div className="flex-1 xl:overflow-y-auto w-full no-scrollbar space-y-4 pb-20">
        {/* ROW 2: Financials & Hit Rates */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          
          {/* Credit Burn Area Chart */}
          <div className="lg:col-span-2 glass-panel-subtle p-5 flex flex-col">
            <h3 className="text-xs font-bold tracking-widest text-foreground uppercase mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              API Credit Consumption (Live Load)
            </h3>
            <div className="flex-1 min-h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6c63ff" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#6c63ff" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="issueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#555" }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#555" }} />
                  <Tooltip contentStyle={{ background: "#0a0a0a", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
                  <Area type="monotone" dataKey="cost" stroke="#6c63ff" fill="url(#costGrad)" strokeWidth={2} name="Credits (₹)" />
                  <Area type="monotone" dataKey="issues" stroke="#ef4444" fill="url(#issueGrad)" strokeWidth={2} name="API Errors" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Query Hit Rate Donut */}
          <div className="glass-panel-subtle p-5 flex flex-col">
            <h3 className="text-xs font-bold tracking-widest text-foreground uppercase mb-4 flex items-center gap-2">
              <Search className="w-4 h-4 text-success" />
              Global Query Quality
            </h3>
            <div className="flex-1 min-h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={hitRateData} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={4} dataKey="value">
                    {hitRateData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#0a0a0a", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-shrink-0 flex justify-center gap-3">
              {hitRateData.map(entry => (
                 <div key={entry.name} className="flex items-center gap-1.5 text-[9px] text-muted-foreground uppercase tracking-widest">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
                    {entry.name}
                 </div>
              ))}
            </div>
          </div>
        </div>

        {/* ROW 3: Module Radar & 3rd Party APIs */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          
          <div className="glass-panel-subtle p-5 flex flex-col">
            <h3 className="text-xs font-bold tracking-widest text-foreground uppercase mb-4 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-primary" />
              Module Strain Distribution
            </h3>
            <div className="flex-1 min-h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="60%" data={moduleUsageData}>
                  <PolarGrid stroke="#222" />
                  <PolarAngleAxis dataKey="module" tick={{ fill: "#666", fontSize: 10 }} />
                  <Radar name="Total Queries" dataKey="usage" stroke="#6c63ff" fill="#6c63ff" fillOpacity={0.3} />
                  <Tooltip contentStyle={{ background: "#0a0a0a", border: "1px solid #1e1e1e", borderRadius: "8px", fontSize: "11px" }} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Third Party API Health */}
          <div className="lg:col-span-2 glass-panel-subtle p-5">
            <h3 className="text-xs font-bold tracking-widest text-foreground uppercase mb-4 flex items-center gap-2">
              <Server className="w-4 h-4 text-primary" />
              External Intelligence Providers
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              {healthData.map(api => (
                <div key={api.name} className="p-3 bg-black/40 border border-white/5 rounded-xl flex items-center justify-between group hover:border-white/10 transition-colors">
                  <div>
                    <p className="text-xs font-bold text-white mb-0.5">{api.name}</p>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground uppercase tracking-wider">
                       <span>Up: {api.uptime}</span>
                       <span>•</span>
                       <span>Lat: {api.latency}</span>
                    </div>
                  </div>
                  <div className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-widest border ${
                    api.status === 'Operational' || api.status === 'Optimal' 
                      ? 'bg-success/10 text-success border-success/20' 
                      : 'bg-orange-500/10 text-orange-400 border-orange-500/20 animate-pulse'
                  }`}>
                    {api.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ROW 4: Consumer / Agent Analytics Table */}
        <div className="glass-panel-subtle p-5">
          <h3 className="text-xs font-bold tracking-widest text-foreground uppercase mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            Top Consumers (Agent Metrics)
          </h3>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-[10px] uppercase tracking-widest text-muted-foreground">
                  <th className="font-medium p-3">Agent ID / Name</th>
                  <th className="font-medium p-3">Clearance Level</th>
                  <th className="font-medium p-3">Queries (24H)</th>
                  <th className="font-medium p-3">Most Used Module</th>
                  <th className="font-medium p-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {topUsers.map((user, idx) => (
                  <tr key={idx} className="border-b border-white/5 hover:bg-white/5 transition-colors group">
                    <td className="p-3">
                      <div className="flex flex-col">
                        <span className="font-bold text-white">{user.name}</span>
                        <span className="text-[10px] text-muted-foreground font-mono">{user.id}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded text-[10px] font-bold tracking-widest uppercase">
                        {user.level}
                      </span>
                    </td>
                    <td className="p-3 font-mono font-bold text-white group-hover:text-primary transition-colors">
                      {user.queries.toLocaleString()}
                    </td>
                    <td className="p-3 text-muted-foreground font-medium text-xs">
                      {user.favorite}
                    </td>
                    <td className="p-3 text-right">
                      {user.status === 'Active' ? (
                        <span className="text-success text-[10px] tracking-widest uppercase font-bold flex items-center justify-end gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse"/> Online
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-[10px] tracking-widest uppercase font-bold flex items-center justify-end gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground"/> Offline
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
