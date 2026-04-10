import { useState, useEffect } from "react";
import { Users, Clock, Wallet, Activity, AlertTriangle, CheckCircle, XCircle, Loader2, Database, TrendingUp, BarChart3, Shield, Edit2, Save, X } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

const initialStats = [
  { label: "Total Subjects", value: "0", icon: Users, change: "Registered" },
  { label: "Pending Review", value: "0", icon: AlertTriangle, change: "Needs attention" },
  { label: "System Credits", value: "₹0", icon: Wallet, change: "Global balance" },
  { label: "Active Nodes", value: "1", icon: Activity, change: "Real-time" },
];

const chartData = [
  { date: "Mon", users: 45, searches: 320, peak: 350 },
  { date: "Tue", users: 52, searches: 410, peak: 440 },
  { date: "Wed", users: 48, searches: 380, peak: 410 },
  { date: "Thu", users: 61, searches: 520, peak: 560 },
  { date: "Fri", users: 55, searches: 480, peak: 520 },
  { date: "Sat", users: 38, searches: 290, peak: 330 },
  { date: "Sun", users: 42, searches: 350, peak: 390 },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] flex flex-col gap-1.5 animate-in zoom-in-95 duration-200">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground border-b border-white/5 pb-1 mb-1">{label} Matrix</p>
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          <p className="text-[12px] font-black text-white uppercase tracking-tighter">Throughput: <span className="text-primary">{payload[0].value}</span></p>
        </div>
        <p className="text-[8px] font-bold text-muted-foreground uppercase opacity-50">Stability: Nominal</p>
      </div>
    );
  }
  return null;
};

const AdminDashboard = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [liveStats, setLiveStats] = useState(initialStats);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const { profile, updateProfile } = useAuth();

  // Admin profile editing state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [editedName, setEditedName] = useState("");
  const [editedDepartment, setEditedDepartment] = useState("");
  const [editedPhone, setEditedPhone] = useState("");

  const handleEditProfile = () => {
    setEditedName(profile?.full_name || "");
    setEditedDepartment((profile as any)?.department || "Intelligence Wing");
    setEditedPhone(profile?.phone || "");
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async () => {
    try {
      setIsSavingProfile(true);
      const { error } = await supabase
        .from('admins')
        .update({
          full_name: editedName,
          department: editedDepartment,
          phone: editedPhone,
        })
        .eq('id', profile?.id);
      if (error) throw error;
      // Update the AuthContext profile so name refreshes in sidebar
      await updateProfile({ full_name: editedName, phone: editedPhone });
      toast.success("Admin Profile Updated in Supabase.");
      setIsEditingProfile(false);
    } catch (err: any) {
      toast.error(err.message || "Failed to update profile.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const fetchData = async () => {
    try {
      const { count: userCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true });
      const { count: pendingCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('status', 'pending');
      const { data: creditData } = await supabase.from('profiles').select('credits');

      const { data: pendingList } = await supabase
        .from('profiles')
        .select('*')
        .eq('status', 'pending')
        .limit(3);

      const totalCredits = creditData?.reduce((acc, curr) => acc + (curr.credits || 0), 0) || 0;

      const updatedStats = [...initialStats];
      updatedStats[0].value = (userCount || 0).toString();
      updatedStats[1].value = (pendingCount || 0).toString();
      updatedStats[2].value = `₹${(totalCredits / 1000).toFixed(1)}k`;

      setLiveStats(updatedStats);
      if (pendingList) setPendingUsers(pendingList);
    } catch (err) {
      console.warn("Dashboard sync error", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApprove = async (id: string, name: string) => {
    try {
      const { error } = await supabase.from('profiles').update({ status: 'active' }).eq('id', id);
      if (error) throw error;
      toast.success(`${name} access granted.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to approve user.");
    }
  };

  return (
    <div className="space-y-4 w-full h-full pb-20 no-scrollbar">
      <div className="space-y-4 w-full">
        {isLoading ? (
          <div className="space-y-5 px-1 text-center py-20 flex flex-col items-center justify-center">
             <div className="relative">
                <Loader2 className="w-12 h-12 animate-spin text-primary opacity-20" />
                <div className="absolute inset-0 flex items-center justify-center">
                   <div className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                </div>
             </div>
             <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground animate-pulse">Syncing Auth Matrix...</p>
          </div>
        ) : (
          <>
            {/* ADMIN PROFILE CARD */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-panel-subtle px-6 py-5 border border-white/5 relative overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                    <Shield className="w-6 h-6 text-primary" />
                  </div>
                  {isEditingProfile ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        value={editedName}
                        onChange={e => setEditedName(e.target.value)}
                        className="bg-secondary/40 border border-border rounded-xl px-3 py-1.5 text-sm font-bold text-foreground outline-none focus:border-primary transition-all"
                        placeholder="Full Name"
                      />
                      <select
                        value={editedDepartment}
                        onChange={e => setEditedDepartment(e.target.value)}
                        className="bg-secondary/40 border border-border rounded-xl px-3 py-1.5 text-[11px] font-bold font-mono text-foreground outline-none focus:border-primary transition-all"
                      >
                        <option value="Cyber Cell">Cyber Cell</option>
                        <option value="Intelligence Wing">Intelligence Wing</option>
                        <option value="Forensic Dept">Forensic Dept</option>
                        <option value="Elite Force">Elite Force</option>
                      </select>
                      <input
                        value={editedPhone}
                        onChange={e => setEditedPhone(e.target.value)}
                        className="bg-secondary/40 border border-border rounded-xl px-3 py-1.5 text-[11px] font-mono text-foreground outline-none focus:border-primary transition-all"
                        placeholder="+91 XXXXX XXXXX"
                      />
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm font-black text-foreground uppercase tracking-wide">{profile?.full_name || "Master Admin"}</p>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-[9px] font-bold text-primary uppercase tracking-widest px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20">L3 • Master Admin</span>
                        <span className="text-[9px] text-muted-foreground font-mono">{profile?.phone || "No phone set"}</span>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isEditingProfile ? (
                    <>
                      <button
                        onClick={handleSaveProfile}
                        disabled={isSavingProfile}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-success/10 text-success border border-success/20 text-[10px] font-black uppercase tracking-widest hover:bg-success hover:text-black transition-all"
                      >
                        {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Save
                      </button>
                      <button
                        onClick={() => setIsEditingProfile(false)}
                        className="p-2 rounded-xl bg-secondary/40 text-muted-foreground hover:text-foreground border border-border transition-all"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={handleEditProfile}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-secondary/40 text-muted-foreground border border-border text-[10px] font-black uppercase tracking-widest hover:text-foreground hover:border-primary/30 transition-all"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit Profile
                    </button>
                  )}
                </div>
              </div>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 px-1">
              {liveStats.map((s, index) => (
                <motion.div 
                  key={s.label}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: index * 0.05 }}
                  className="glass-panel-subtle p-5 card-hover border border-white/5 relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <TrendingUp className="w-3 h-3 text-primary/30" />
                  </div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground opacity-60">{s.label}</span>
                    <s.icon className="w-4 h-4 text-primary" />
                  </div>
                  <p className="text-2xl font-black text-foreground tracking-tight">{s.value}</p>
                  <p className="text-[9px] font-bold text-primary/60 uppercase tracking-tighter mt-1">{s.change}</p>
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 px-1">
              <motion.div 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="glass-panel-subtle p-6 bg-[#0a0a0a]/40 border border-white/10 shadow-2xl relative"
              >
                <div className="flex items-center justify-between mb-10">
                  <div className="flex items-center gap-3">
                     <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20">
                        <BarChart3 className="w-4 h-4 text-primary" />
                     </div>
                     <div>
                        <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em]">System Utilization Matrix</h3>
                        <p className="text-[8px] text-muted-foreground font-black uppercase tracking-widest mt-0.5 opacity-60 italic">Telemetry • Frequency Bar Mode</p>
                     </div>
                  </div>
                </div>
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: "#666", fontWeight: 'bold' }} />
                      <Tooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} content={<CustomTooltip />} />
                      <Bar dataKey="searches" radius={[6, 6, 0, 0]} barSize={28}>
                         {chartData.map((entry, index) => (
                           <Cell 
                             key={`cell-${index}`} 
                             fill={index === 3 ? "#B0E4CC" : "#6c63ff"} 
                             fillOpacity={index === 3 || index === 4 ? 0.8 : 0.4} 
                             className="filter drop-shadow-[0_0_15px_rgba(182,230,206,0.2)]" 
                           />
                         ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="glass-panel-subtle p-6 flex flex-col"
              >
                <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em] mb-8 flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-warning animate-pulse" /> Subject Approval Queue
                </h3>
                <div className="space-y-3 flex-1">
                  {pendingUsers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full opacity-20 gap-3">
                       <CheckCircle className="w-10 h-10 text-success" />
                       <p className="text-[9px] uppercase font-black tracking-[0.3em]">Queue Nominal: Clear</p>
                    </div>
                  ) : pendingUsers.map((u, index) => (
                    <motion.div 
                        key={u.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className="flex items-center justify-between p-4 bg-secondary/30 rounded-2xl border border-white/5 hover:border-primary/20 transition-all group"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-foreground truncate uppercase tracking-tight">{u.full_name}</p>
                        <p className="text-[10px] text-muted-foreground uppercase font-black tracking-tighter mt-1 opacity-60">{u.department || 'FIELD UNIT'} • CLEARANCE L{u.level}</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => handleApprove(u.id, u.full_name)} className="p-2.5 rounded-xl bg-success/10 text-success hover:bg-success hover:text-black border border-success/20 transition-all"><CheckCircle className="w-4 h-4" /></button>
                        <button className="p-2.5 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive hover:text-white border border-destructive/20 transition-all"><XCircle className="w-4 h-4" /></button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </div>

            {/* PERFORMANCE TELEMETRY SECTION */}
            <motion.div 
               initial={{ opacity: 0, y: 20 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ delay: 0.2 }}
               className="glass-panel-subtle p-6"
            >
               <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em] mb-10 flex items-center gap-3">
                  <Activity className="w-4 h-4 text-primary" /> Application Performance Handshake
               </h3>
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* API LATENCY */}
                  <div className="bg-black/20 border border-white/5 rounded-3xl p-5 flex flex-col justify-between group hover:border-primary/40 transition-all shadow-inner relative overflow-hidden">
                     <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/40 to-transparent" />
                     <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest block mb-4">API Latency Matrix</span>
                     <div className="flex items-end justify-between">
                        <p className="text-2xl font-black text-foreground">142<span className="text-[10px] text-muted-foreground ml-1">ms</span></p>
                        <div className="flex gap-1 pb-1">
                           {[1,2,3,4,5].map(i => <div key={i} className={`w-1 h-${2+i*1.5} bg-primary rounded-full animate-bounce`} style={{ animationDelay: `${i*0.1}s` }} />)}
                        </div>
                     </div>
                  </div>

                  {/* NODE UPTIME */}
                  <div className="bg-black/20 border border-white/5 rounded-3xl p-5 flex flex-col justify-between group hover:border-success/40 transition-all shadow-inner relative overflow-hidden">
                     <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-success/40 to-transparent" />
                     <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest block mb-4">Node Uptime Handshake</span>
                     <div className="flex items-end justify-between">
                        <p className="text-2xl font-black text-foreground">99.98<span className="text-[10px] text-muted-foreground ml-1">%</span></p>
                        <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden mb-1.5 border border-white/5">
                           <div className="w-full h-full bg-success animate-pulse transition-all duration-1000" />
                        </div>
                     </div>
                  </div>

                  {/* DATA THROUGHPUT */}
                  <div className="bg-black/20 border border-white/5 rounded-3xl p-5 flex flex-col justify-between group hover:border-warning/40 transition-all shadow-inner relative overflow-hidden">
                     <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-warning/40 to-transparent" />
                     <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest block mb-4">Data Throughput Matrix</span>
                     <div className="flex items-end justify-between">
                        <p className="text-2xl font-black text-foreground">5.2<span className="text-[10px] text-muted-foreground ml-1">GB/s</span></p>
                        <div className="flex items-center gap-1.5 pb-1">
                           <div className="w-2.5 h-2.5 rounded-full bg-warning shadow-[0_0_15px_#f59e0b] shadow-inner animate-pulse" />
                        </div>
                     </div>
                  </div>

                  {/* ERROR RATE */}
                  <div className="bg-black/20 border border-white/5 rounded-3xl p-5 flex flex-col justify-between group hover:border-destructive/40 transition-all shadow-inner relative overflow-hidden">
                     <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-destructive/40 to-transparent" />
                     <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest block mb-4">System Error Rate</span>
                     <div className="flex items-end justify-between">
                        <p className="text-2xl font-black text-foreground">0.02<span className="text-[10px] text-muted-foreground ml-1">%</span></p>
                        <AlertTriangle className="w-5 h-5 text-destructive/20 group-hover:rotate-12 transition-transform" />
                     </div>
                  </div>
               </div>
            </motion.div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
