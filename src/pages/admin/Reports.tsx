import { useState } from "react";
import { FileText, Download, TrendingUp, AlertCircle, ShieldCheck, Activity, Search, Calendar, Database, Layers, ExternalLink, Filter, LucideIcon, Loader2, BarChart3, LineChart as LineIcon, PieChart as PieIcon, Radar, Timer, Users, Zap, ShieldAlert } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from "recharts";

// 📊 HIGH-DENSITY BAR ANALYTICS DATA
const queryData = [
  { time: '00:00', active: 2400, error: 400 }, { time: '04:00', active: 1398, error: 210 },
  { time: '08:00', active: 9800, error: 2290 }, { time: '12:00', active: 3908, error: 2000 },
  { time: '16:00', active: 4800, error: 181 }, { time: '20:00', active: 3800, error: 250 },
  { time: '23:00', active: 4300, error: 210 },
];

const latencyData = [
  { time: '00:00', ms: 120 }, { time: '04:00', ms: 140 }, { time: '08:00', ms: 450 },
  { time: '12:00', ms: 310 }, { time: '16:00', ms: 180 }, { time: '20:00', ms: 150 },
  { time: '23:00', ms: 130 },
];

const allocationData = [
  { module: 'Phone', credits: 400, color: '#B0E4CC' }, { module: 'Vehicle', credits: 300, color: '#6c63ff' },
  { module: 'Corp', credits: 200, color: '#B0E4CC' }, { module: 'Email', credits: 278, color: '#6c63ff' },
  { module: 'Standalone', credits: 189, color: '#B0E4CC' },
];

const reliabilityData = [
  { subject: 'Uptime', value: 92, color: '#B0E4CC' }, { subject: 'Accuracy', value: 88, color: '#6c63ff' },
  { subject: 'Speed', value: 76, color: '#B0E4CC' }, { subject: 'Security', value: 99, color: '#6c63ff' },
  { subject: 'Stability', value: 85, color: '#B0E4CC' },
];

const agentData = [
  { name: 'Subject', value: 400, color: '#ffffff30' },
  { name: 'Officer', value: 300, color: '#B0E4CC' },
  { name: 'Forensic', value: 100, color: '#6c63ff' },
];

const ReportCard = ({ title, value, change, icon: Icon, color, delay }: { title: string, value: string, change: string, icon: LucideIcon, color: string, delay: number }) => (
  <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className="glass-panel-subtle p-5 border border-white/5 bg-black/10 group relative overflow-hidden rounded-[1.5rem]">
     <div className="flex items-center justify-between mb-4">
        <div className={`w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 ${color}`}><Icon className="w-4 h-4" /></div>
        <div className="text-[9px] font-black text-success uppercase tracking-widest">{change}</div>
     </div>
     <div className="space-y-1">
        <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest opacity-40">{title}</div>
        <div className="text-2xl font-black text-foreground tracking-tighter">{value}</div>
     </div>
  </motion.div>
);

const Reports = () => {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async (format: string) => {
    if (format === 'PDF') {
      setIsExporting(true);
      try {
        const response = await fetch('/api/reports/download');
        if (!response.ok) throw new Error('Network response was not ok');
        
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Reports.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        
        toast.success("Intelligence Dossier Downloaded.");
      } catch (error: any) {
        console.group("❌ Backend Connection Failure");
        console.error("Error Name:", error.name);
        console.error("Error Message:", error.message);
        console.error("Full Error Object:", error);
        console.groupEnd();
        
        toast.error(`Connection Error: ${error.message}. Check console for details.`);
      } finally {
        setIsExporting(false);
      }
      return;
    }

    setIsExporting(true);
    setTimeout(() => {
        setIsExporting(false);
        toast.success(`Dossier Synced: .${format} Ready.`);
    }, 1500);
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
       
       {/* 🏙️ TOP HUD SUMMARY */}
       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <ReportCard title="Intel Queries" value="48.2k" change="+12%" icon={Search} color="text-primary" delay={0} />
          <ReportCard title="Active Nodes" value="124" change="+5%" icon={Activity} color="text-indigo-400" delay={0.05} />
          <ReportCard title="Security Flags" value="09" change="-22%" icon={ShieldAlert} color="text-success" delay={0.1} />
          <ReportCard title="Credits Used" value="642k" change="+8%" icon={Database} color="text-amber-400" delay={0.15} />
       </div>

       {/* 📈 BAR GRAPH OVERDRIVE GRID */}
       <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
          
          {/* 1. QUERY SPECTRUM (Grouped Bar Chart) */}
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="lg:col-span-2 glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[340px]">
             <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                   <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20"><BarChart3 className="w-4 h-4 text-primary" /></div>
                   <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Protocol Interaction Matrix</h3>
                </div>
                <div className="flex gap-4 text-[8px] font-black uppercase tracking-widest opacity-40">
                   <span className="flex items-center gap-2"><div className="w-2 h-2 rounded-lg bg-primary" /> Active</span>
                   <span className="flex items-center gap-2"><div className="w-2 h-2 rounded-lg bg-destructive" /> Error</span>
                </div>
             </div>
             <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                   <BarChart data={queryData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ffffff03" vertical={false} />
                      <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{fill: '#ffffff20', fontSize: 8}} />
                      <YAxis hide />
                      <Tooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                      <Bar dataKey="active" fill="#B0E4CC" radius={[4, 4, 0, 0]} barSize={12} />
                      <Bar dataKey="error" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={12} />
                   </BarChart>
                </ResponsiveContainer>
             </div>
          </motion.div>

          {/* 2. LATENCY BARS (Bar Chart) */}
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[340px]">
             <div className="flex items-center gap-3 mb-8">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20"><Zap className="w-4 h-4 text-indigo-400" /></div>
                <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Latency Handshake (ms)</h3>
             </div>
             <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                   <BarChart data={latencyData}>
                      <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{fill: '#ffffff20', fontSize: 8}} />
                      <YAxis hide />
                      <Tooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                      <Bar dataKey="ms" fill="#6c63ff" radius={[4, 4, 0, 0]} barSize={20} />
                   </BarChart>
                </ResponsiveContainer>
             </div>
          </motion.div>

          {/* 3. RELIABILITY MATRIX (Surgical Bar Grid) */}
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
             <div className="flex items-center gap-3 mb-10">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20"><ShieldCheck className="w-4 h-4 text-primary" /></div>
                <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Stability Benchmarks</h3>
             </div>
             <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                   <BarChart data={reliabilityData} layout="vertical">
                      <XAxis type="number" hide domain={[0, 100]} />
                      <YAxis dataKey="subject" type="category" axisLine={false} tickLine={false} tick={{fill: '#ffffff60', fontSize: 8}} width={70} />
                      <Tooltip cursor={{fill: 'transparent'}} contentStyle={{backgroundColor: '#0c0c0c', border: '1px solid #ffffff10', borderRadius: '12px', fontSize: '8px'}} />
                      <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={10}>
                         {reliabilityData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
                      </Bar>
                   </BarChart>
                </ResponsiveContainer>
             </div>
          </motion.div>

          {/* 4. CREDIT ALLOCATION (Tactic Bars) */}
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
             <div className="flex items-center gap-3 mb-10">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20"><Database className="w-4 h-4 text-indigo-400" /></div>
                <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Credit Vectors</h3>
             </div>
             <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                   <BarChart data={allocationData} layout="vertical">
                      <YAxis dataKey="module" type="category" axisLine={false} tickLine={false} tick={{fill: '#ffffff60', fontSize: 8}} width={60} />
                      <Bar dataKey="credits" radius={[0, 4, 4, 0]} barSize={10}>
                         {allocationData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
                      </Bar>
                   </BarChart>
                </ResponsiveContainer>
             </div>
          </motion.div>
          
          {/* 5. AGENT BAR MATRIX (Vertical Bars) */}
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2rem] h-[350px]">
             <div className="flex items-center gap-3 mb-10">
                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10"><Users className="w-4 h-4 text-muted-foreground" /></div>
                <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Agent Clearance Profile</h3>
             </div>
             <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                   <BarChart data={agentData}>
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#ffffff30', fontSize: 8}} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={25}>
                         {agentData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
                      </Bar>
                   </BarChart>
                </ResponsiveContainer>
             </div>
          </motion.div>
       </div>

       {/* 📈 EXPORT HUD */}
       <div className="glass-panel-subtle p-8 border border-white/10 bg-black/30 backdrop-blur-3xl rounded-[2rem] flex flex-col md:flex-row items-center justify-between gap-10">
           <div className="flex items-center gap-6">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20"><FileText className="w-6 h-6 text-primary" /></div>
              <div>
                 <h3 className="text-[13px] font-black uppercase text-foreground tracking-[0.2em]">Generate Global Dossier</h3>
                 <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-widest mt-1 opacity-50">Full node utilization and credit flow matrix sync.</p>
              </div>
           </div>
           <div className="flex gap-4 w-full md:w-auto">
              <button onClick={() => handleExport('PDF')} disabled={isExporting} className="flex-1 md:flex-none px-10 py-5 bg-white text-black rounded-2xl text-[10px] font-mono font-black uppercase tracking-[0.4em] flex items-center justify-center gap-3 hover:bg-primary transition-all active:scale-95 shadow-xl shadow-white/5">
                 {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download Reports
              </button>
           </div>
       </div>
    </div>
  );
};

export default Reports;
