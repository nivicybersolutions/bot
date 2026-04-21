import { useState, useEffect } from "react";
import { Users, Clock, Wallet, Activity, AlertTriangle, CheckCircle, XCircle, Loader2, Database, TrendingUp, BarChart3, Shield, Edit2, Save, X, Eye, Mail, User, Upload, ShieldAlert } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

const initialStats = [
  { label: "Total Subjects", value: "0", icon: Users, change: "Registered" },
  { label: "Pending Review", value: "0", icon: AlertTriangle, change: "Needs attention" },
  { label: "System Credits", value: "₹0", icon: Wallet, change: "Global balance" },
  { label: "Active Nodes", value: "0", icon: Activity, change: "Real-time" },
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
  const [chartData, setChartData] = useState<any[]>([]);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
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
      console.log("[DIAGNOSTIC] Initializing Dashboard Sync...");
      
      const { count: userCount, error: userError } = await supabase.from('profiles').select('*', { count: 'exact', head: true });
      const { data: creditData } = await supabase.from('profiles').select('credits');
      // Fallback for potentially missing api_nodes table
      let nodeCount = 0;
      try {
        const { count } = await supabase.from('api_nodes').select('*', { count: 'exact', head: true });
        nodeCount = count || 0;
      } catch (e) {
        console.warn("[DASHBOARD] api_nodes table not found.");
      }

      // Fetch Pending via Proxy for RLS Bypass
      const pendingRes = await fetch('/api/admin/pending-users');
      const pendingJson = await pendingRes.json();
      const pendingList = pendingJson.data || [];
      const pendingCount = pendingList.length;

      // LIVE CHART DATA: Last 7 Days searches
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      const { data: searchHistory } = await supabase
        .from('search_history')
        .select('created_at')
        .gte('created_at', sevenDaysAgo.toISOString());

      // Group by day of week
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        last7Days.push({ 
          date: dayNames[d.getDay()], 
          searches: 0, 
          rawDate: d.toISOString().split('T')[0] 
        });
      }

      if (searchHistory) {
        searchHistory.forEach(s => {
          const dateStr = s.created_at.split('T')[0];
          const dayData = last7Days.find(d => d.rawDate === dateStr);
          if (dayData) dayData.searches++;
        });
      }
      setChartData(last7Days);

      const totalCredits = creditData?.reduce((acc, curr) => acc + (curr.credits || 0), 0) || 0;

      const updatedStats = [...initialStats];
      updatedStats[0].value = (userCount || 0).toString();
      updatedStats[1].value = (pendingCount || 0).toString();
      updatedStats[2].value = `₹${((totalCredits || 0) / 1000).toFixed(1)}k`;
      updatedStats[3].value = (nodeCount || 0).toString();

      setLiveStats(updatedStats);
      if (pendingList) setPendingUsers(pendingList);
    } catch (err) {
      console.error("[DIAGNOSTIC] HARD CRASH in fetchData:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const interval = setInterval(() => {
      if (isMounted) fetchData();
    }, 15000);
    fetchData();
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleApprove = async (id: string, name: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/approve-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({ pendingId: id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Approval failed.");
      
      toast.success(`${name} access granted & Auth generated.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to approve user.");
    }
  };

  const handleReject = async (id: string, name: string) => {
    try {
      if (!confirm(`PURGE identity for ${name}? This will permanently delete their credentials.`)) return;
      
      const { data: { session } } = await supabase.auth.getSession();
      
      const response = await fetch('/api/admin/reject-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({ pendingId: id })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Purge execution failed.");

      toast.success(`${name} identity purged from matrix.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to purge user.");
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
              className="glass-panel-subtle p-8 border border-white/5 relative overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                    <Shield className="w-7 h-7 text-primary" />
                  </div>
                  {isEditingProfile ? (
                    <div className="flex flex-wrap items-center gap-4">
                      <input
                        value={editedName}
                        onChange={e => setEditedName(e.target.value)}
                        className="bg-secondary/40 border border-border rounded-xl px-4 py-2.5 text-sm font-bold text-foreground outline-none focus:border-primary transition-all"
                        placeholder="Full Name"
                      />
                      <select
                        value={editedDepartment}
                        onChange={e => setEditedDepartment(e.target.value)}
                        className="bg-secondary/40 border border-border rounded-xl px-4 py-2.5 text-[11px] font-bold font-mono text-foreground outline-none focus:border-primary transition-all"
                      >
                        <option value="Cyber Cell">Cyber Cell</option>
                        <option value="Intelligence Wing">Intelligence Wing</option>
                        <option value="Forensic Dept">Forensic Dept</option>
                        <option value="Elite Force">Elite Force</option>
                      </select>
                      <input
                        value={editedPhone}
                        onChange={e => setEditedPhone(e.target.value)}
                        className="bg-secondary/40 border border-border rounded-xl px-4 py-2.5 text-[11px] font-mono text-foreground outline-none focus:border-primary transition-all"
                        placeholder="+91 XXXXX XXXXX"
                      />
                    </div>
                  ) : (
                    <div>
                      <p className="text-base font-black text-foreground uppercase tracking-widest leading-none">{profile?.full_name || "Master Admin"}</p>
                      <div className="flex items-center gap-4 mt-2.5">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-primary/10 border border-primary/20">L3 • Master Admin</span>
                        <div className="flex items-center gap-2">
                           <div className="w-1 h-1 rounded-full bg-primary/40" />
                           <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">{profile?.phone || "No phone set"}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {isEditingProfile ? (
                    <>
                      <button
                        onClick={handleSaveProfile}
                        disabled={isSavingProfile}
                        className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-success/10 text-success border border-success/20 text-[10px] font-black uppercase tracking-widest hover:bg-success hover:text-black transition-all shadow-lg shadow-success/5"
                      >
                        {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Save Identity
                      </button>
                      <button
                        onClick={() => setIsEditingProfile(false)}
                        className="p-3 rounded-2xl bg-secondary/40 text-muted-foreground hover:text-foreground border border-border transition-all"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={handleEditProfile}
                      className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-secondary/40 text-muted-foreground border border-border text-[10px] font-black uppercase tracking-[0.15em] hover:text-foreground hover:border-primary/40 transition-all active:scale-95"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit Profile
                    </button>
                  )}
                </div>
              </div>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 px-1">
              {liveStats.map((s, index) => (
                <motion.div 
                  key={s.label}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: index * 0.05 }}
                  className="glass-panel-subtle p-7 card-hover border border-white/5 relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <TrendingUp className="w-3.5 h-3.5 text-primary/40" />
                  </div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-[10px] uppercase font-black tracking-[0.2em] text-muted-foreground opacity-50">{s.label}</span>
                    <div className="p-2 rounded-xl bg-primary/5 border border-primary/10">
                       <s.icon className="w-4 h-4 text-primary" />
                    </div>
                  </div>
                  <p className="text-3xl font-black text-foreground tracking-tight mb-1">{s.value}</p>
                  <div className="flex items-center gap-1.5">
                     <div className="w-1 h-1 rounded-full bg-primary animate-pulse" />
                     <p className="text-[9px] font-black text-primary uppercase tracking-widest">{s.change}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 lg:gap-12 px-1">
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
                              fill={index === 6 ? "#B0E4CC" : "#6c63ff"} 
                              fillOpacity={index === 6 ? 0.9 : 0.4} 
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
                        <p className="text-[10px] text-muted-foreground uppercase font-black tracking-tighter mt-1 opacity-60">
                          {u.role === 'student' ? `STUDENT • NCS: ${u.ncs_id || 'Missing'}` : `${u.role?.toUpperCase() || 'FIELD UNIT'} • TID: ${u.id?.slice(0,8) || 'N/A'}`}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => setSelectedUser(u)} 
                          className="p-2.5 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-black border border-primary/20 transition-all"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleApprove(u.id, u.full_name)} className="p-2.5 rounded-xl bg-success/10 text-success hover:bg-success hover:text-black border border-success/20 transition-all"><CheckCircle className="w-4 h-4" /></button>
                        <button onClick={() => handleReject(u.id, u.full_name)} className="p-2.5 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive hover:text-white border border-destructive/20 transition-all"><XCircle className="w-4 h-4" /></button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </div>

            {/* DOSSIER REVIEW MODAL */}
            <AnimatePresence>
              {selectedUser && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    exit={{ opacity: 0 }} 
                    onClick={() => setSelectedUser(null)} 
                    className="absolute inset-0 bg-black/80 backdrop-blur-md" 
                  />
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 20 }} 
                    animate={{ opacity: 1, scale: 1, y: 0 }} 
                    exit={{ opacity: 0, scale: 0.95, y: 20 }} 
                    className="bg-[#0a0a0a] w-full max-w-xl max-h-[90vh] overflow-y-auto p-8 rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10"
                  >
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-50" />
                    
                    <div className="flex items-center justify-between mb-10">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20">
                          <Users className="w-7 h-7 text-primary" />
                        </div>
                        <div>
                          <h2 className="text-xl font-black text-white uppercase tracking-[0.1em]">Subject Dossier Audit</h2>
                          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1">Classification: Confidential • ID: {selectedUser.id?.slice(0, 12) || 'UNKNOWN'}</p>
                        </div>
                      </div>
                      <button onClick={() => setSelectedUser(null)} className="p-2.5 rounded-2xl hover:bg-white/5 text-muted-foreground transition-all">
                        <X className="w-6 h-6" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-6 mb-10">
                      <div className="space-y-1.5 p-4 rounded-2xl bg-white/5 border border-white/5 group hover:border-primary/20 transition-all">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <User className="w-3 h-3" /> Full Identity
                        </label>
                        <p className="text-sm font-black text-white uppercase">{selectedUser.full_name}</p>
                      </div>
                      <div className="space-y-1.5 p-4 rounded-2xl bg-white/5 border border-white/5 group hover:border-primary/20 transition-all">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <Activity className="w-3 h-3" /> Operating Role
                        </label>
                        <p className="text-sm font-black text-primary uppercase">{selectedUser.role?.replace('_', ' ') || 'Subject'}</p>
                      </div>
                      <div className="space-y-1.5 p-4 rounded-2xl bg-white/5 border border-white/5 group hover:border-primary/20 transition-all col-span-2">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <Mail className="absolute left-0 w-3 h-3 invisible" /> Contact Matrix
                        </label>
                        <div className="flex justify-between items-center">
                          <p className="text-sm font-black text-white/90 font-mono">{selectedUser.email}</p>
                          <p className="text-sm font-black text-white/90 font-mono">{selectedUser.phone}</p>
                        </div>
                      </div>

                      {selectedUser.role === 'student' && (
                        <div className="space-y-1.5 p-5 rounded-3xl bg-primary/5 border border-primary/20 col-span-2 shadow-inner">
                          <label className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-2">
                            <Shield className="w-3 h-3" /> Institutional Vector (NCS ID)
                          </label>
                          <p className="text-lg font-black text-primary font-mono tracking-[0.2em]">{selectedUser.ncs_id || 'NOT REGISTERED'}</p>
                        </div>
                      )}

                      <div className="col-span-2 space-y-3">
                         <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                            <Database className="w-3 h-3" /> Identity Proof Handshake
                         </label>
                         {selectedUser.id_proof_url ? (
                            <div className="rounded-3xl overflow-hidden border border-white/10 bg-black/40 p-1">
                               <div className="relative rounded-2xl overflow-hidden bg-secondary/20 transition-all">
                                  {(() => {
                                    const url = selectedUser.id_proof_url;
                                    const isImage = /\.(jpg|jpeg|png|gif|webp|bmp|svg)($|\?)/i.test(url);
                                    const viewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(url)}&embedded=true`;
                                    
                                    return (
                                      <div className="flex flex-col">
                                        <div className="relative min-h-[300px] flex items-center justify-center bg-black/40">
                                          {isImage ? (
                                            <img 
                                              src={url} 
                                              alt="Identity Proof" 
                                              className="w-full max-h-[450px] object-contain p-2"
                                              onError={(e) => {
                                                (e.target as HTMLImageElement).parentElement!.innerHTML = `
                                                  <div class="flex flex-col items-center gap-3 py-16">
                                                    <p class="text-[10px] font-black text-white/40 uppercase tracking-widest">Image Load Failed</p>
                                                    <a href="${url}" target="_blank" rel="noreferrer" class="px-6 py-2 bg-primary text-black text-[9px] font-black uppercase tracking-widest rounded-xl">Open Original</a>
                                                  </div>
                                                `;
                                              }}
                                            />
                                          ) : (
                                            <iframe 
                                              key={url}
                                              src={viewerUrl}
                                              title="Identity Proof Document" 
                                              className="w-full h-[450px] border-0 bg-white/5 rounded-xl shadow-inner"
                                              onLoad={(e) => {
                                                (e.target as HTMLIFrameElement).style.backgroundColor = 'white';
                                              }}
                                            />
                                          )}
                                        </div>
                                        <div className="p-4 border-t border-white/5 flex items-center justify-between bg-black/20">
                                          <div className="flex flex-col">
                                            <span className="text-[8px] text-muted-foreground uppercase font-black tracking-tighter">Remote Intel Source</span>
                                            <span className="text-[10px] text-white/60 font-medium truncate max-w-[200px]">{url.split('/').pop()?.split('?')[0]}</span>
                                          </div>
                                          <a 
                                            href={url} 
                                            target="_blank" 
                                            rel="noreferrer" 
                                            className="px-5 py-2 bg-white/5 hover:bg-white/10 text-white text-[9px] font-black uppercase tracking-widest rounded-xl border border-white/10 transition-all flex items-center gap-2"
                                          >
                                            <Eye className="w-3 h-3" /> Full Intel View
                                          </a>
                                        </div>
                                      </div>
                                    );
                                  })()}
                               </div>
                            </div>
                         ) : (
                            <div className="aspect-video bg-black/40 border-2 border-dashed border-white/10 rounded-3xl flex flex-col items-center justify-center gap-3 group hover:border-primary/20 transition-all">
                               <Upload className="w-8 h-8 text-white/10 group-hover:text-primary transition-colors" />
                               <p className="text-[10px] font-black text-white/20 uppercase tracking-widest group-hover:text-white/40">Secure Repository: No Metadata Logged</p>
                               <p className="text-[8px] text-white/10 uppercase tracking-tight mt-1">Founding node or missing verification metadata</p>
                            </div>
                         )}
                      </div>
                    </div>

                    <div className="flex gap-4 mt-6 pb-2">
                      <button 
                        onClick={() => { handleApprove(selectedUser.id, selectedUser.full_name); setSelectedUser(null); }}
                        className="flex-1 bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:brightness-110 transition-all shadow-lg flex items-center justify-center gap-2 active:scale-95"
                      >
                        <CheckCircle className="w-4 h-4" /> Grant clearance
                      </button>
                      <button 
                         onClick={() => { handleReject(selectedUser.id, selectedUser.full_name); setSelectedUser(null); }}
                         className="flex-1 bg-destructive/10 text-destructive border border-destructive/20 py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:bg-destructive hover:text-white transition-all flex items-center justify-center gap-2 active:scale-95"
                      >
                        <XCircle className="w-4 h-4" /> Decline access
                      </button>
                    </div>
                    <div className="h-4 w-full" /> {/* Bottom spacer for curved borders */}
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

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
                     <span className="text-[9px] uppercase font-black text-muted-foreground tracking-widest block mb-4">System Identity Health</span>
                     <div className="flex items-end justify-between">
                        <p className="text-2xl font-black text-foreground">
                           {pendingUsers.length > 0 ? "SYNCED" : "NOMINAL"}
                        </p>
                        <ShieldAlert className={`w-5 h-5 ${pendingUsers.length > 0 ? "text-primary animate-pulse" : "text-muted-foreground opacity-20"}`} />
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
