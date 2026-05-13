import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect } from "react";
import { Search, MoreVertical, Shield, ShieldAlert, Loader2, Plus, X, User, UserPlus, UserCheck, ShieldCheck, Trash2, Ban, Edit2, Key, Database, Eye, EyeOff, Phone, Mail, Building2, Zap, ChevronRight } from "lucide-react";
import { CyberLoader } from "@/components/ui/CyberLoader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { withFreshSession } from "@/lib/queryClient";
import { getValidSession } from "@/lib/supabase";

/** Display labels for clearance column (subjects vs admins tab). */
function formatClearanceLabel(u: { level?: number; department?: string; is_admin?: boolean }, isAdminsTab: boolean): string {
  if (isAdminsTab || u.is_admin) {
    const dept =
      u.department && /^L[1-3]$/i.test(String(u.department))
        ? String(u.department).toUpperCase()
        : Number.isFinite(Number(u.level))
          ? `L${Math.min(3, Math.max(1, Number(u.level)))}`
          : "L3";
    if (dept === "L3") return "Admin + L3 (Master)";
    return `Admin + ${dept}`;
  }
  const lvl = Math.min(3, Math.max(1, Number(u.level) || 1));
  if (lvl === 1) return "L1 — Member";
  if (lvl === 2) return "L2 — Specialist";
  return "L3 — Forensic";
}

const UserManagement = () => {
  const lastRefreshed = useAppRefresh();


  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'subjects' | 'admins'>('subjects');
  const [activeLevel, setActiveLevel] = useState<number | 'all'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [purgeInProgress, setPurgeInProgress] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean; userId: string; userName: string; action: 'purge' | 'reject' | 'promote'} | null>(null);
  const [selectedUserAudit, setSelectedUserAudit] = useState<any | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  
  // FORM STATES
  const [newUser, setNewUser] = useState({ full_name: "", email: "", phone: "", password: "", role: "student", level: 3, department: "Intelligence Wing" });
  const [newAdmin, setNewAdmin] = useState({ full_name: "", email: "", phone: "", password: "", department: "L3", level: 3 });

  const { data: userData, isLoading, error: queryError, refetch } = useQuery({
    queryKey: ['users-list', activeTab, activeLevel],
    queryFn: () => withFreshSession(async () => {
      const session = await getValidSession();
      if (!session?.access_token) {
        toast.error('Session expired. Sign in again.');
        navigate('/login', { replace: true });
        throw new Error('No active session');
      }
      const endpoint = activeTab === 'subjects' 
        ? `/api/admin/list-subjects?level=${activeLevel}`
        : `/api/admin/list-admins`;

      const response = await fetch(endpoint, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });
      if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
      return await response.json();
    }),
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const items = userData || [];
  const fetchData = () => refetch();

  const handleUpdateLevel = async (user: any, newLevel: number) => {
    try {
      const newRole = newLevel === 3 ? 'digital_forensic' : 'student';
      
      const { error: profErr } = await supabase.from('profiles').update({ 
        role: newRole, 
        level: newLevel 
      }).eq('id', user.id);
      
      if (profErr) throw profErr;

      // If user is already an admin, update their level label in the admins table as well
      if (user.is_admin) {
        await supabase.from('admins').update({ department: `L${newLevel}` }).eq('id', user.id);
      }

      toast.success(`${user.full_name} updated to Level ${newLevel}.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to update clearance level.");
    }
  };


  const handleUpdateStatus = async (userId: string, newStatus: string) => {
    try {
      const { error } = await supabase.from('profiles').update({ status: newStatus }).eq('id', userId);
      if (error) throw error;
      toast.success(`Identity updated: ${newStatus.toUpperCase()}`);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to update status");
    }
  };

  const handleDeleteEntry = (userId: string, userName: string) => {
    setConfirmModal({ isOpen: true, userId, userName, action: 'purge' });
  };

  const executePurge = async () => {
    if (!confirmModal) return;
    const { userId, userName } = confirmModal;
    setPurgeInProgress(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/delete-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({ userId })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || payload.message || "Purge failed");
      toast.success(`${userName} purged from matrix.`);
      setConfirmModal(null);
      await refetch();
    } catch (err: any) {
      toast.error(err.message || "Failed to purge entry.");
    } finally {
      setPurgeInProgress(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({ ...newUser })
      });
      if (!response.ok) throw new Error("Failed to create user.");
      toast.success(`Subject Registered: ${newUser.full_name}`);
      setIsModalOpen(false);
      setNewUser({ full_name: "", email: "", phone: "", password: "", role: "student", level: 3, department: "Intelligence Wing" });
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const levelMap: Record<string, number> = { 'L1': 1, 'L2': 2, 'L3': 3 };
      const selectedLevel = levelMap[newAdmin.department] || 3;

      const response = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({ ...newAdmin, email: newAdmin.email, password: newAdmin.password, full_name: newAdmin.full_name, phone: newAdmin.phone, role: 'digital_forensic', level: selectedLevel, department: newAdmin.department, isAdminAction: true })
      });
      if (!response.ok) throw new Error("Failed to create admin.");
      toast.success(`Authority Established: ${newAdmin.full_name} (${newAdmin.department})`);
      setIsModalOpen(false);
      setNewAdmin({ full_name: "", email: "", phone: "", password: "", department: "L3", level: 3 });
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Authority grant failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 w-full h-full pb-20">
      <div className="animate-slide-in">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-1 p-1 bg-secondary/30 rounded-full border border-border w-fit">
            <button onClick={() => setActiveTab('subjects')} className={`px-4 py-2 rounded-full text-[10px] font-bold uppercase transition-all flex items-center gap-2 ${activeTab === 'subjects' ? "bg-card text-foreground shadow-lg border border-border" : "text-muted-foreground hover:text-foreground"}`}>
              <UserPlus className="w-3.5 h-3.5" /> Registered Subjects
            </button>
            <button onClick={() => setActiveTab('admins')} className={`px-4 py-2 rounded-full text-[10px] font-bold uppercase transition-all flex items-center gap-2 ${activeTab === 'admins' ? "bg-card text-foreground shadow-lg border border-border" : "text-muted-foreground hover:text-foreground"}`}>
              <ShieldCheck className="w-3.5 h-3.5" /> System Admins
            </button>
          </div>
          <div className="flex gap-2 items-center">
             {activeTab === 'subjects' && (
               <div className="flex items-center gap-1 p-1 bg-secondary/20 rounded-xl border border-border mr-2">
                 {[1, 2, 3].map(lvl => (
                   <button key={lvl} onClick={() => setActiveLevel(lvl)} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${activeLevel === lvl ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground"}`}>Level {lvl}</button>
                 ))}
                 <button onClick={() => setActiveLevel('all')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${activeLevel === 'all' ? "bg-white/10 text-white" : "text-muted-foreground"}`}>All</button>
               </div>
             )}
              <div className="relative group w-full md:w-64">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <input 
                  type="text" 
                  placeholder="Filter Subjects..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-secondary/20 border border-border rounded-2xl pl-10 pr-10 py-2.5 text-[10px] font-black uppercase tracking-widest outline-none focus:border-primary/40 focus:bg-secondary/40 transition-all"
                />
                {searchTerm && (
                  <button 
                    onClick={() => setSearchTerm("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-white/10 rounded-lg text-muted-foreground transition-all"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button onClick={() => setIsModalOpen(true)} className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg whitespace-nowrap ${activeTab === 'subjects' ? 'bg-primary text-black' : 'bg-destructive text-white animate-pulse'}`}>
                 {activeTab === 'subjects' ? '+ NEW USER ENTRY' : '+ AUTHORITY GRANT'}
              </button>
          </div>
        </div>
      </div>

      <div className="glass-panel overflow-hidden border border-white/10 shadow-2xl bg-black/90 backdrop-blur-3xl">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-white/[0.02] border-b border-white/[0.05]">
                <th className="px-8 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Identity / Email</th>
                <th className="px-6 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Clearance Level</th>
                <th className="px-6 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Status</th>
                <th className="px-6 py-5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-left">Command</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.03]">
              {isLoading ? (
                <tr><td colSpan={4} className="py-24 text-center">
                  <CyberLoader label="Synchronizing Identity Matrix..." />
                </td></tr>
              ) : items.filter(u => 
                  u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                  u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  u.id?.toLowerCase().includes(searchTerm.toLowerCase())
                ).length === 0 ? (
                <tr><td colSpan={4} className="py-24 text-center opacity-40 font-black uppercase tracking-[0.4em] text-[10px]">{searchTerm ? 'No matches found in this sector' : 'Zero Subjects Found'}</td></tr>
              ) : (
                items.filter(u => 
                  u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                  u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  u.id?.toLowerCase().includes(searchTerm.toLowerCase())
                ).map((u, i) => (
                  <motion.tr key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.01 }} className="group hover:bg-white/[0.05] transition-all">
                    <td className="px-8 py-4">
                        <div className="flex flex-col">
                            <span className="text-[11px] font-black text-white uppercase">{u.full_name}</span>
                            <span className="text-[9px] text-muted-foreground">{u.email}</span>
                        </div>
                    </td>
                    <td className="px-6 py-4 text-[10px] text-primary uppercase font-bold tracking-widest">
                      {formatClearanceLabel(u, activeTab === 'admins')}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[9px] px-2.5 py-1 rounded-full font-black uppercase border ${u.status === "active" ? "bg-success/10 text-success border-success/20" : "bg-warning/10 text-warning border-warning/20"}`}>
                        {u.status || 'Verified'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <button onClick={() => navigate(`/admin/dossier/${u.id}`)} className="p-2 hover:bg-primary/20 rounded-xl text-primary transition-all"><Eye className="w-4 h-4" /></button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><button className="p-2 hover:bg-white/10 rounded-xl text-muted-foreground"><MoreVertical className="w-4 h-4" /></button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="bg-card/95 backdrop-blur-3xl border-white/10 rounded-2xl p-2">
                             <DropdownMenuItem className="text-[10px] font-bold text-success p-2 uppercase" onClick={() => handleUpdateStatus(u.id, 'active')}><UserCheck className="w-3.5 h-3.5 mr-2" /> Approve</DropdownMenuItem>
                             {/* Promote & Demote Options */}
                             {(activeTab === 'admins' || u.level === 3) ? (
                               <>
                                 <DropdownMenuItem className="text-[10px] font-bold text-warning p-2 uppercase" onClick={() => handleUpdateLevel(u, 2)}>
                                   <Shield className="w-3.5 h-3.5 mr-2" /> Demote to L2
                                 </DropdownMenuItem>
                                 <DropdownMenuItem className="text-[10px] font-bold text-warning p-2 uppercase" onClick={() => handleUpdateLevel(u, 1)}>
                                   <Shield className="w-3.5 h-3.5 mr-2" /> Demote to L1
                                 </DropdownMenuItem>
                               </>
                             ) : u.level === 2 ? (
                               <>
                                 <DropdownMenuItem className="text-[10px] font-bold text-success p-2 uppercase" onClick={() => handleUpdateLevel(u, 3)}>
                                   <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Promote to L3
                                 </DropdownMenuItem>
                                 <DropdownMenuItem className="text-[10px] font-bold text-warning p-2 uppercase" onClick={() => handleUpdateLevel(u, 1)}>
                                   <Shield className="w-3.5 h-3.5 mr-2" /> Demote to L1
                                 </DropdownMenuItem>
                               </>
                             ) : (
                               <>
                                 <DropdownMenuItem className="text-[10px] font-bold text-primary p-2 uppercase" onClick={() => handleUpdateLevel(u, 2)}>
                                   <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Promote to L2
                                 </DropdownMenuItem>
                                 <DropdownMenuItem className="text-[10px] font-bold text-success p-2 uppercase" onClick={() => handleUpdateLevel(u, 3)}>
                                   <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Promote to L3
                                 </DropdownMenuItem>
                               </>
                             )}
                             <DropdownMenuItem className="text-[10px] font-bold text-destructive p-2 uppercase" onClick={() => handleDeleteEntry(u.id, u.full_name)}><Trash2 className="w-3.5 h-3.5 mr-2" /> Purge</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile list view */}
        <div className="md:hidden">
          {isLoading ? (
            <div className="py-16 flex items-center justify-center">
              <CyberLoader label="Synchronizing Identity Matrix..." />
            </div>
          ) : items.filter(u =>
              u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
              u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
              u.id?.toLowerCase().includes(searchTerm.toLowerCase())
            ).length === 0 ? (
            <div className="py-16 text-center opacity-40 font-black uppercase tracking-[0.4em] text-[10px] px-6">
              {searchTerm ? 'No matches found in this sector' : 'Zero Subjects Found'}
            </div>
          ) : (
            <div className="p-3 space-y-3">
              {items.filter(u =>
                  u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  u.id?.toLowerCase().includes(searchTerm.toLowerCase())
                ).map((u: any, i: number) => (
                <motion.div
                  key={u.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.02 }}
                  className="rounded-2xl border border-white/10 bg-white/[0.02] p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-black text-white uppercase truncate">{u.full_name || 'Unknown'}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{u.email || u.id}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className="text-[9px] px-2.5 py-1 rounded-full font-black uppercase border border-primary/20 text-primary bg-primary/5">
                          {formatClearanceLabel(u, activeTab === 'admins')}
                        </span>
                        <span className={`text-[9px] px-2.5 py-1 rounded-full font-black uppercase border ${
                          u.status === "active"
                            ? "bg-success/10 text-success border-success/20"
                            : "bg-warning/10 text-warning border-warning/20"
                        }`}>
                          {u.status || 'Verified'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => navigate(`/admin/dossier/${u.id}`)}
                        className="p-2 rounded-xl hover:bg-primary/15 text-primary transition-all active:scale-95"
                        aria-label="View dossier"
                        type="button"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            className="p-2 rounded-xl hover:bg-white/10 text-muted-foreground transition-all active:scale-95"
                            aria-label="Actions"
                            type="button"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-card/95 backdrop-blur-3xl border-white/10 rounded-2xl p-2">
                          <DropdownMenuItem className="text-[10px] font-bold text-success p-2 uppercase" onClick={() => handleUpdateStatus(u.id, 'active')}>
                            <UserCheck className="w-3.5 h-3.5 mr-2" /> Approve
                          </DropdownMenuItem>
                          {(activeTab === 'admins' || u.level === 3) ? (
                            <>
                              <DropdownMenuItem className="text-[10px] font-bold text-warning p-2 uppercase" onClick={() => handleUpdateLevel(u, 2)}>
                                <Shield className="w-3.5 h-3.5 mr-2" /> Demote to L2
                              </DropdownMenuItem>
                              <DropdownMenuItem className="text-[10px] font-bold text-warning p-2 uppercase" onClick={() => handleUpdateLevel(u, 1)}>
                                <Shield className="w-3.5 h-3.5 mr-2" /> Demote to L1
                              </DropdownMenuItem>
                            </>
                          ) : u.level === 2 ? (
                            <>
                              <DropdownMenuItem className="text-[10px] font-bold text-success p-2 uppercase" onClick={() => handleUpdateLevel(u, 3)}>
                                <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Promote to L3
                              </DropdownMenuItem>
                              <DropdownMenuItem className="text-[10px] font-bold text-warning p-2 uppercase" onClick={() => handleUpdateLevel(u, 1)}>
                                <Shield className="w-3.5 h-3.5 mr-2" /> Demote to L1
                              </DropdownMenuItem>
                            </>
                          ) : (
                            <>
                              <DropdownMenuItem className="text-[10px] font-bold text-primary p-2 uppercase" onClick={() => handleUpdateLevel(u, 2)}>
                                <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Promote to L2
                              </DropdownMenuItem>
                              <DropdownMenuItem className="text-[10px] font-bold text-success p-2 uppercase" onClick={() => handleUpdateLevel(u, 3)}>
                                <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Promote to L3
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuItem className="text-[10px] font-bold text-destructive p-2 uppercase" onClick={() => handleDeleteEntry(u.id, u.full_name)}>
                            <Trash2 className="w-3.5 h-3.5 mr-2" /> Purge
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] grid place-items-center p-4 sm:p-6 overflow-y-auto">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
             <motion.div 
               initial={{ opacity: 0, scale: 0.9, y: 20 }} 
               animate={{ opacity: 1, scale: 1, y: 0 }} 
               exit={{ opacity: 0, scale: 0.9, y: 20 }} 
               className="bg-[#050505]/95 backdrop-blur-3xl w-full max-w-xl p-0 rounded-[2.5rem] border border-white/10 relative z-10 overflow-hidden shadow-[0_0_100px_rgba(0,0,0,1)] my-auto"
             >
                {/* Decorative scanning line */}
                <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary to-transparent animate-[scan_3s_linear_infinite] opacity-50" />
                
                <div className="p-10">
                   <form onSubmit={activeTab === 'subjects' ? handleAddUser : handleCreateAdmin} className="space-y-8">
                      <div className="flex items-center justify-between mb-2">
                         <div className="flex items-center gap-5">
                            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center relative group ${activeTab === 'subjects' ? 'bg-primary/5 border border-primary/20' : 'bg-destructive/5 border border-destructive/20'}`}>
                               <div className={`absolute inset-0 rounded-2xl blur-xl opacity-20 group-hover:opacity-40 transition-opacity ${activeTab === 'subjects' ? 'bg-primary' : 'bg-destructive'}`} />
                               {activeTab === 'subjects' ? <UserPlus className="w-8 h-8 text-primary" /> : <ShieldCheck className="w-8 h-8 text-destructive" />}
                            </div>
                            <div>
                               <h2 className="text-2xl font-black text-white uppercase tracking-[-0.02em] leading-none">
                                  {activeTab === 'subjects' ? 'Identity Onboarding' : 'Authority Grant'}
                               </h2>
                               <div className="flex items-center gap-2 mt-2">
                                  <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${activeTab === 'subjects' ? 'bg-primary' : 'bg-destructive'}`} />
                                  <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.3em]">Sector {activeTab === 'subjects' ? 'Alpha-9' : 'Sigma-X'}</p>
                               </div>
                            </div>
                         </div>
                         <button 
                           type="button"
                           onClick={() => setIsModalOpen(false)} 
                           className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-muted-foreground hover:text-white hover:bg-white/10 transition-all"
                         >
                            <X className="w-5 h-5" />
                         </button>
                      </div>

                      <div className="space-y-6">
                         {/* Name Field */}
                         <div className="relative group">
                            <label className="absolute -top-2.5 left-5 px-2 bg-[#0a0a0a] text-[9px] font-black text-muted-foreground uppercase tracking-widest z-10 group-focus-within:text-primary transition-colors">Legal Identity</label>
                            <div className="relative">
                               <User className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                               <input 
                                  required 
                                  placeholder="Enter Full Name..." 
                                  value={activeTab === 'subjects' ? newUser.full_name : newAdmin.full_name} 
                                  onChange={e => activeTab === 'subjects' ? setNewUser({...newUser, full_name: e.target.value}) : setNewAdmin({...newAdmin, full_name: e.target.value})} 
                                  className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-14 pr-6 py-5 text-sm font-bold text-white outline-none focus:border-primary/40 focus:bg-primary/[0.02] transition-all placeholder:text-muted-foreground/30" 
                               />
                            </div>
                         </div>
                         
                         <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            {/* Email Field */}
                            <div className="relative group">
                               <label className="absolute -top-2.5 left-5 px-2 bg-[#0a0a0a] text-[9px] font-black text-muted-foreground uppercase tracking-widest z-10 group-focus-within:text-primary transition-colors">Communication Matrix</label>
                               <div className="relative">
                                  <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                  <input 
                                     required 
                                     type="email" 
                                     placeholder="agent@matrix.gov" 
                                     value={activeTab === 'subjects' ? newUser.email : newAdmin.email} 
                                     onChange={e => activeTab === 'subjects' ? setNewUser({...newUser, email: e.target.value}) : setNewAdmin({...newAdmin, email: e.target.value})} 
                                     className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-14 pr-6 py-5 text-sm font-bold text-white outline-none focus:border-primary/40 focus:bg-primary/[0.02] transition-all placeholder:text-muted-foreground/30" 
                                  />
                               </div>
                            </div>
                            {/* Phone Field */}
                            <div className="relative group">
                               <label className="absolute -top-2.5 left-5 px-2 bg-[#0a0a0a] text-[9px] font-black text-muted-foreground uppercase tracking-widest z-10 group-focus-within:text-primary transition-colors">Neural Link (Phone)</label>
                               <div className="relative">
                                  <Phone className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                  <input 
                                     required 
                                     type="tel" 
                                     placeholder="+91 XXXXX XXXXX" 
                                     value={activeTab === 'subjects' ? newUser.phone : newAdmin.phone} 
                                     onChange={e => activeTab === 'subjects' ? setNewUser({...newUser, phone: e.target.value}) : setNewAdmin({...newAdmin, phone: e.target.value})} 
                                     className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-14 pr-6 py-5 text-sm font-bold text-white outline-none focus:border-primary/40 focus:bg-primary/[0.02] transition-all placeholder:text-muted-foreground/30" 
                                  />
                               </div>
                            </div>
                         </div>

                         <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            {/* Password Field */}
                            <div className="relative group">
                               <label className="absolute -top-2.5 left-5 px-2 bg-[#0a0a0a] text-[9px] font-black text-muted-foreground uppercase tracking-widest z-10 group-focus-within:text-primary transition-colors">Access Key (Passkey)</label>
                               <div className="relative">
                                  <Key className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                  <input 
                                     required 
                                     type="password" 
                                     placeholder="••••••••" 
                                     value={activeTab === 'subjects' ? newUser.password : newAdmin.password} 
                                     onChange={e => activeTab === 'subjects' ? setNewUser({...newUser, password: e.target.value}) : setNewAdmin({...newAdmin, password: e.target.value})} 
                                     className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-14 pr-6 py-5 text-sm font-bold text-white outline-none focus:border-primary/40 focus:bg-primary/[0.02] transition-all placeholder:text-muted-foreground/30" 
                                  />
                               </div>
                            </div>
                                     {activeTab === 'subjects' ? (
                               <div className="relative group">
                                  <label className="absolute -top-2.5 left-5 px-2 bg-[#0a0a0a] text-[9px] font-black text-muted-foreground uppercase tracking-widest z-10 group-focus-within:text-primary transition-colors">Clearance Level</label>
                                  <div className="relative">
                                     <Shield className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                     <select
                                        value={newUser.level}
                                        onChange={(e) => setNewUser({...newUser, level: parseInt(e.target.value)})}
                                        className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-14 pr-10 py-5 text-[10px] font-black uppercase tracking-widest text-primary outline-none focus:border-primary/40 focus:bg-primary/[0.02] transition-all appearance-none cursor-pointer"
                                     >
                                        <option value={1} className="bg-[#050505]">Member (L1)</option>
                                        <option value={2} className="bg-[#050505]">Specialist (L2)</option>
                                        <option value={3} className="bg-[#050505]">Forensic (L3)</option>
                                     </select>
                                     <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none">
                                        <ChevronRight className="w-4 h-4 text-muted-foreground rotate-90" />
                                     </div>
                                  </div>
                               </div>
                            ) : (
                               <div className="relative group">
                                  <label className="absolute -top-2.5 left-5 px-2 bg-[#0a0a0a] text-[9px] font-black text-muted-foreground uppercase tracking-widest z-10 group-focus-within:text-primary transition-colors">Admin Clearance</label>
                                  <div className="relative">
                                     <ShieldCheck className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-destructive transition-colors" />
                                     <select
                                        value={newAdmin.department}
                                        onChange={(e) => {
                                          const dept = e.target.value;
                                          const lvl = dept === 'L1' ? 1 : dept === 'L2' ? 2 : 3;
                                          setNewAdmin({...newAdmin, department: dept, level: lvl});
                                        }}
                                        className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-14 pr-10 py-5 text-[10px] font-black uppercase tracking-widest text-destructive outline-none focus:border-destructive/40 focus:bg-destructive/[0.02] transition-all appearance-none cursor-pointer"
                                     >
                                        <option value="L1" className="bg-[#050505]">Admin + L1</option>
                                        <option value="L2" className="bg-[#050505]">Admin + L2</option>
                                        <option value="L3" className="bg-[#050505]">Admin + L3 (Master)</option>
                                     </select>
                                     <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none">
                                        <ChevronRight className="w-4 h-4 text-muted-foreground rotate-90" />
                                     </div>
                                  </div>
                               </div>
                            )}
                         </div>
                      </div>

                      <div className="pt-4">
                         <button 
                            type="submit" 
                            disabled={submitting} 
                            className={`w-full py-6 rounded-2xl text-xs font-black uppercase tracking-[0.4em] transition-all flex items-center justify-center gap-4 relative overflow-hidden group ${activeTab === 'subjects' ? 'bg-primary text-black' : 'bg-destructive text-white'}`}
                         >
                            <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                            {submitting ? (
                               <>
                                  <Loader2 className="w-5 h-5 animate-spin" />
                                  <span>Establishing Link...</span>
                               </>
                            ) : (
                               <>
                                  {activeTab === 'subjects' ? <Zap className="w-4 h-4 fill-current" /> : <ShieldAlert className="w-4 h-4" />}
                                  <span>{activeTab === 'subjects' ? 'Authorize Identity' : 'Establish Authority'}</span>
                               </>
                            )}
                         </button>
                         <p className="text-[8px] text-center text-muted-foreground uppercase font-bold tracking-[0.2em] mt-6 opacity-30">
                            Secure encryption active • Hardware ID will be mapped upon first login
                         </p>
                      </div>
                   </form>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmModal && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { if (!purgeInProgress) setConfirmModal(null); }} className="absolute inset-0 bg-black/80 backdrop-blur-md" />
             <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="bg-[#0a0a0a] w-full max-w-md p-8 rounded-[2.5rem] border border-destructive/30 relative z-10 text-center">
                <ShieldAlert className="w-12 h-12 text-destructive mx-auto mb-4" />
                <h2 className="text-xl font-black mb-2">Initialize Purge Protocol</h2>
                <p className="text-[10px] text-muted-foreground uppercase mb-8">Permanently delete {confirmModal.userName}?</p>
                {purgeInProgress && (
                  <div className="flex items-center justify-center gap-2 mb-6 text-primary">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Purging node…</span>
                  </div>
                )}
                <div className="flex gap-4">
                   <button type="button" disabled={purgeInProgress} onClick={() => setConfirmModal(null)} className="flex-1 py-4 bg-white/5 rounded-2xl text-[10px] font-black disabled:opacity-40">Abort</button>
                   <button type="button" disabled={purgeInProgress} onClick={executePurge} className="flex-1 py-4 bg-destructive text-white rounded-2xl text-[10px] font-black inline-flex items-center justify-center gap-2 disabled:opacity-60">
                     {purgeInProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                     Confirm Purge
                   </button>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default UserManagement;
