import { useState, useEffect } from "react";
import { Search, MoreVertical, Shield, ShieldAlert, Loader2, Plus, X, UserPlus, UserCheck, ShieldCheck, Trash2, Ban, Edit2, Key, Database, Eye, EyeOff, Phone, Mail, Building2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

const UserManagement = () => {
  const [activeTab, setActiveTab] = useState<'subjects' | 'admins'>('subjects');
  const [activeLevel, setActiveLevel] = useState<number | 'all'>('all');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean; userId: string; userName: string; action: 'purge' | 'reject' | 'promote'} | null>(null);
  
  // FORM STATES (NAME, MAIL, PHONE, PASSWORD + DEPT)
  const [newUser, setNewUser] = useState({ full_name: "", email: "", phone: "", password: "", role: "student", level: 3, department: "Intelligence Wing" });
  const [newAdmin, setNewAdmin] = useState({ full_name: "", email: "", phone: "", password: "", department: "L3" });
  const [selectedUserAudit, setSelectedUserAudit] = useState<any | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const table = activeTab === 'subjects' ? 'profiles' : 'admins';

      // Build query with a 5-second timeout to prevent infinite hang
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const endpoint = activeTab === 'subjects' 
        ? `/api/admin/list-subjects?level=${activeLevel}`
        : `/api/admin/list-admins`;

      const response = await fetch(endpoint, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      }
      const data = await response.json();
      clearTimeout(timeout);

      setItems(data || []);
    } catch (err: any) {
      console.error("[UserManagement] Fetch Error:", err);
      setItems([]);
    } finally {
      setLoading(false);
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
  }, [activeTab, activeLevel]);

  // SAFETY NET: If loading is stuck for more than 8 seconds, force-kill it
  useEffect(() => {
    if (!loading) return;
    const safetyNet = setTimeout(() => {
      console.warn("[UserManagement] Safety net triggered — forcing loading off.");
      setLoading(false);
    }, 8000);
    return () => clearTimeout(safetyNet);
  }, [loading]);

  const handlePromote = async (user: any) => {
    try {
      const { error } = await supabase.from('admins').insert([{ 
        id: user.id, 
        full_name: user.full_name
      }]);
      if (error) {
        if (error.code === '23505') return toast.info(`${user.full_name} is already a Master Admin.`);
        throw error;
      };
      await supabase.from('profiles').update({ role: 'digital_forensic', level: 3 }).eq('id', user.id);
      toast.success(`${user.full_name} promoted to Master Admin.`);
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to promote user.");
    }
  };

  const handleReject = async (id: string, name: string) => {
    setConfirmModal({ isOpen: true, userId: id, userName: name, action: 'purge' });
  };

  const handleUpdateStatus = async (userId: string, newStatus: string) => {
    try {
      const { error } = await supabase.from('profiles').update({ status: newStatus }).eq('id', userId);
      if (error) throw error;
      toast.success(`Identity marked as: ${newStatus.toUpperCase()}`);
      await fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || `Failed to update status to ${newStatus}`);
    }
  };

  const handleDeleteEntry = async (userId: string, userName: string) => {
    setConfirmModal({ isOpen: true, userId: userId, userName: userName, action: 'purge' });
  };

  const executePurge = async () => {
    if (!confirmModal) return;
    const { userId, userName } = confirmModal;
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const response = await fetch('/api/admin/delete-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({ userId })
      });

      const responseText = await response.text();
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch (e) {
        throw new Error("Server returned an invalid response.");
      }
      if (!response.ok) throw new Error(data.error || "Purge execution failed.");

      toast.success(`${userName} successfully purged from the matrix.`);
      setConfirmModal(null);
      await fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to purge entry.");
    } finally {
      setSubmitting(false);
    }
  };

  const downloadRegistry = () => {
    if (items.length === 0) return toast.error("No data to export.");
    
    const headers = ["Full Name", "Email", "Phone", "Department", "Tier", "Security Status"];
    const rows = items.map(u => [
       u.full_name,
       u.email,
       u.phone,
       u.department || 'GLOBAL HUB',
       `L${u.level || 3}`,
       u.status || 'Verified'
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n" 
      + rows.map(e => e.join(",")).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `CHITRAGUPTA_REGISTRY_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Identity registry downloaded successfully.");
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const response = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({
          email: newUser.email,
          password: newUser.password,
          full_name: newUser.full_name,
          phone: newUser.phone,
          role: newUser.role,
          level: newUser.level,
          department: newUser.department
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to create user.");

      toast.success(`✅ Subject Registered: ${newUser.full_name} added successfully.`);
      setNewUser({ full_name: "", email: "", phone: "", password: "", role: "student", level: 3, department: "Intelligence Wing" });
      setIsModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || "Credential registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      // Map Department (L1, L2, L3) to Level (1, 2, 3)
      const levelMap: Record<string, number> = { 'L1': 1, 'L2': 2, 'L3': 3 };
      const selectedLevel = levelMap[newAdmin.department as keyof typeof levelMap] || 3;

      const response = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`
        },
        body: JSON.stringify({
          email: newAdmin.email,
          password: newAdmin.password,
          full_name: newAdmin.full_name,
          phone: newAdmin.phone,
          role: 'digital_forensic',
          level: selectedLevel,
          department: newAdmin.department || 'L3'
        })
      });

      // Robust JSON parsing to handle empty/error responses
      const responseText = await response.text();
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch (e) {
        console.error("JSON Parse Error:", e, responseText);
        throw new Error("Server returned an invalid response. Please check backend logs.");
      }

      if (!response.ok) throw new Error(data.error || "Failed to create user.");

      // The backend now handles the admin table entry, but we keep this for redundancy if needed, 
      // though optimized to avoid double-entry if already handled.
      const { error: adminError } = await supabase.from('admins').upsert([{ 
        id: data.user.id, 
        full_name: newAdmin.full_name,
        email: newAdmin.email,
        phone: newAdmin.phone,
        department: newAdmin.department
      }], { onConflict: 'id' });
      if (adminError) {
        console.warn("Redundant admin upsert failed (likely already handled by backend):", adminError.message);
      }

      toast.success(`✅ MASTER AUTHORITY ESTABLISHED: ${newAdmin.full_name} (${newAdmin.department})`);
      setNewAdmin({ full_name: "", email: "", phone: "", password: "", department: "L3" });
      setIsModalOpen(false);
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
                   <button 
                     key={lvl}
                     onClick={() => setActiveLevel(lvl)}
                     className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${activeLevel === lvl ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground"}`}
                   >
                     Level {lvl}
                   </button>
                 ))}
                 <button 
                   onClick={() => setActiveLevel('all')}
                   className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${activeLevel === 'all' ? "bg-white/10 text-white" : "text-muted-foreground"}`}
                 >
                   All
                 </button>
               </div>
             )}
             <div className="flex items-center gap-2 bg-card rounded-2xl px-3 py-1.5 border border-border">
                <Search className="w-3.5 h-3.5 text-muted-foreground" />
                <input placeholder="Search mainframe..." className="bg-transparent text-xs text-foreground outline-none w-40" />
             </div>
              <button onClick={downloadRegistry} className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-white/60 text-[10px] font-black uppercase tracking-widest hover:bg-white/10 hover:text-white transition-all flex items-center gap-2">
                 <Database className="w-3.5 h-3.5" /> Export Dossiers
              </button>
              <button onClick={() => setIsModalOpen(true)} className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg ${activeTab === 'subjects' ? 'bg-primary text-black' : 'bg-destructive text-white animate-pulse'}`}>
                 {activeTab === 'subjects' ? '+ New Full Access Entry' : '+ Grant Master Authority'}
              </button>
          </div>
        </div>

        <div className="bg-card rounded-[1.5rem] border border-border overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-secondary/10">
                {["Identity Profile", "Department Matrix", "Phone Vector", "Tier", "Security", "Actions"].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest px-6 py-4">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={6} className="text-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-2" /><p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Synchronizing Central Matrix...</p></td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-20 text-[10px] font-bold text-muted-foreground uppercase opacity-50">Zero active entries retrieved</td></tr>
              ) : (
                items.map((u, i) => (
                  <motion.tr key={u.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="hover:bg-secondary/30 group transition-colors relative" >
                    <td className="px-6 py-4">
                        <div className="flex flex-col">
                            <span className="text-xs text-foreground font-bold">{u.full_name}</span>
                            <span className="text-[9px] text-muted-foreground font-mono">{u.email}</span>
                            {u.role === 'student' && u.ncs_id && (
                              <span className="text-[8px] text-primary/60 font-black uppercase tracking-widest mt-1">ID: {u.ncs_id}</span>
                            )}
                        </div>
                    </td>
                    <td className="px-6 py-4 text-[10px] text-primary uppercase font-bold tracking-widest">{u.department || 'GLOBAL HUB'}</td>
                    <td className="px-6 py-4 text-[10px] text-muted-foreground font-mono">{u.phone}</td>
                    <td className="px-6 py-4"><span className="text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-black uppercase">L{u.level || 3}</span></td>
                    <td className="px-6 py-4">
                      <span className={`text-[9px] px-2.5 py-1 rounded-full font-black uppercase tracking-widest border ${
                        u.status === "active" || activeTab === 'admins' ? "bg-success/10 text-success border-success/20" : 
                        u.status === "pending" ? "bg-warning/10 text-warning border-warning/20" :
                        u.status === "declined" ? "bg-destructive/10 text-destructive border-destructive/20" :
                        "bg-destructive/10 text-destructive border-destructive/20"
                      }`}>
                        {u.status || 'Verified'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        {activeTab === 'subjects' && (<button onClick={() => handlePromote(u)} className="p-2 hover:bg-primary/20 rounded-2xl text-primary transition-all"><Shield className="w-4 h-4" /></button>)}
                        
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="p-2 hover:bg-secondary rounded-2xl text-muted-foreground transition-all">
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-[180px] p-2 bg-card/95 backdrop-blur-3xl border-white/10 shadow-2xl rounded-2xl animate-in fade-in-0 zoom-in-95">
                            <DropdownMenuItem 
                              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[10px] font-bold text-primary hover:bg-primary/10 transition-colors uppercase cursor-pointer"
                              onClick={() => setSelectedUserAudit(u)}
                            >
                              <Eye className="w-3.5 h-3.5" /> View Dossier
                            </DropdownMenuItem>
                            
                            <DropdownMenuItem 
                              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[10px] font-bold text-success hover:bg-success/10 transition-colors uppercase cursor-pointer"
                              onClick={() => handleUpdateStatus(u.id, 'active')}
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Approve Access
                            </DropdownMenuItem>
                            
                            <DropdownMenuItem 
                              className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[10px] font-bold text-destructive hover:bg-destructive/10 transition-colors uppercase cursor-pointer"
                              onClick={() => handleUpdateStatus(u.id, 'declined')}
                            >
                              <Ban className="w-3.5 h-3.5" /> Decline Access
                            </DropdownMenuItem>

                            <DropdownMenuItem 
                              className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[10px] font-bold text-orange-400 hover:bg-orange-500/10 transition-colors uppercase cursor-pointer"
                              onClick={() => handleUpdateStatus(u.id, 'blocked')}
                            >
                              <ShieldAlert className="w-3.5 h-3.5" /> Block Identity
                            </DropdownMenuItem>
                            
                            <div className="h-px bg-white/5 my-1" />
                            
                            <DropdownMenuItem 
                              className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[10px] font-bold text-destructive hover:bg-destructive/10 transition-all uppercase cursor-pointer"
                              onClick={() => handleDeleteEntry(u.id, u.full_name)}
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Purge Matrix
                            </DropdownMenuItem>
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
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
             <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="bg-card w-full max-w-lg p-6 md:p-8 rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10" >
                {activeTab === 'subjects' ? (
                  <>
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20"><UserPlus className="w-6 h-6 text-primary" /></div>
                            <div><h2 className="text-xl font-bold text-foreground overflow-none">Subject Registry</h2><p className="text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-0.5">Field Intelligence Profile (Requires Approval)</p></div>
                        </div>
                        <button onClick={() => setIsModalOpen(false)} className="p-2 rounded-2xl hover:bg-secondary text-muted-foreground transition-all"><X className="w-5 h-5" /></button>
                    </div>
                    <form onSubmit={handleAddUser} className="space-y-4">
                       <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Identity Full Name</label>
                            <input required value={newUser.full_name} onChange={e => setNewUser({...newUser, full_name: e.target.value})} placeholder="e.g. Vikram Batra" className="w-full bg-secondary/30 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-primary" /></div>
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Assigned Department</label>
                             <select value={newUser.department} onChange={e => setNewUser({...newUser, department: e.target.value})} className="w-full bg-secondary/30 border border-border rounded-2xl px-4 py-3 text-xs font-bold font-mono">
                                <option value="Cyber Cell">Cyber Cell</option><option value="Intelligence Wing">Intelligence Wing</option><option value="Forensic Dept">Forensic Dept</option><option value="Elite Force">Elite Force</option>
                             </select></div>
                       </div>
                       <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Email Matrix</label>
                             <input type="email" required value={newUser.email} onChange={e => setNewUser({...newUser, email: e.target.value})} placeholder="mail@node.osint" className="w-full bg-secondary/30 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-primary font-mono" /></div>
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Phone Vector</label>
                             <input type="tel" required value={newUser.phone} onChange={e => setNewUser({...newUser, phone: e.target.value})} placeholder="+91 XXXXX XXXXX" className="w-full bg-secondary/30 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-primary font-mono" /></div>
                       </div>
                       <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Field Credentials</label>
                             <input type="password" required value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} placeholder="Set passcode" className="w-full bg-secondary/30 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-primary" /></div>
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Clearance Tier</label>
                             <select value={newUser.level} onChange={e => setNewUser({...newUser, level: parseInt(e.target.value)})} className="w-full bg-secondary/30 border border-border rounded-2xl px-4 py-3 text-xs font-bold font-mono">
                                <option value={1}>L1 - Field</option><option value={2}>L2 - Senior</option><option value={3}>L3 - Elite</option>
                             </select></div>
                       </div>
                       <button disabled={submitting} className={`w-full py-4 bg-primary text-black rounded-2xl text-[10px] font-black uppercase tracking-[0.25em] shadow-lg mt-2 flex items-center justify-center gap-2 transition-opacity ${submitting ? 'opacity-60 cursor-not-allowed' : ''}`}>{submitting ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Registering...</> : 'Establish Subject Entry'}</button>
                    </form>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center border border-destructive/20"><ShieldCheck className="w-6 h-6 text-destructive" /></div>
                            <div><h2 className="text-xl font-bold text-foreground">Master Authority</h2><p className="text-[10px] text-destructive uppercase font-black tracking-widest mt-0.5 whitespace-nowrap overflow-hidden">Direct Activation • No Approval Required</p></div>
                        </div>
                        <button onClick={() => setIsModalOpen(false)} className="p-2 rounded-2xl hover:bg-secondary text-muted-foreground transition-all"><X className="w-5 h-5" /></button>
                    </div>
                    <form onSubmit={handleCreateAdmin} className="space-y-4">
                       <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Admin Legal Name</label>
                             <input required value={newAdmin.full_name} onChange={e => setNewAdmin({...newAdmin, full_name: e.target.value})} placeholder="e.g. Rahul Sharma" className="w-full bg-secondary/40 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-destructive" /></div>
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Admin Tier</label>
                             <select value={newAdmin.department} onChange={e => setNewAdmin({...newAdmin, department: e.target.value})} className="w-full bg-secondary/40 border border-border rounded-2xl px-4 py-3 text-xs font-bold font-mono">
                                <option value="L1">L1 - Junior Admin</option><option value="L2">L2 - Senior Admin</option><option value="L3">L3 - Master Admin</option>
                             </select></div>
                       </div>
                       <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Auth Email Matrix</label>
                             <input type="email" required value={newAdmin.email} onChange={e => setNewAdmin({...newAdmin, email: e.target.value})} placeholder="admin@node.osint" className="w-full bg-secondary/40 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-destructive font-mono" /></div>
                          <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Auth Phone Vector</label>
                             <input type="tel" required value={newAdmin.phone} onChange={e => setNewAdmin({...newAdmin, phone: e.target.value})} placeholder="+91 XXX..." className="w-full bg-secondary/40 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-destructive font-mono" /></div>
                       </div>
                       <div className="space-y-1.5"><label className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Master Password Key</label>
                          <input type="password" required value={newAdmin.password} onChange={e => setNewAdmin({...newAdmin, password: e.target.value})} placeholder="Set Master Credentials" className="w-full bg-secondary/40 border border-border rounded-2xl px-4 py-3 text-xs focus:outline-none focus:border-destructive" /></div>
                       <button disabled={submitting} className={`w-full py-4 bg-destructive text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.25em] shadow-[0_10px_30px_rgba(239,68,68,0.2)] mt-2 flex items-center justify-center gap-2 transition-opacity ${submitting ? 'opacity-60 cursor-not-allowed' : ''}`}>{submitting ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Granting Authority...</> : 'Establish Master Authority'}</button>
                    </form>
                  </>
                )}
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedUserAudit && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedUserAudit(null)} className="absolute inset-0 bg-black/80 backdrop-blur-md" />
             <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-[#0a0a0a] w-full max-w-xl p-8 rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10 overflow-hidden" >
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-50" />
                
                <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20"><Database className="w-7 h-7 text-primary" /></div>
                        <div>
                          <h2 className="text-xl font-black text-white uppercase tracking-tight">Intelligence Audit</h2>
                          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1">Verified Subject Dossier</p>
                        </div>
                    </div>
                    <button onClick={() => setSelectedUserAudit(null)} className="p-2.5 rounded-2xl hover:bg-white/5 text-muted-foreground transition-all"><X className="w-6 h-6" /></button>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-8">
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest block mb-1">Full Identity</label>
                        <p className="text-xs font-black text-white uppercase">{selectedUserAudit.full_name}</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                        <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest block mb-1">Assigned Tier</label>
                        <p className="text-xs font-black text-primary uppercase">Level {selectedUserAudit.level || 3}</p>
                    </div>
                    
                    <div className="col-span-2 space-y-3 mt-2">
                       <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                          <ShieldCheck className="w-3 h-3 text-primary" /> Identity Proof Handshake
                       </label>
                       {selectedUserAudit.id_proof_url ? (
                          <div className="rounded-3xl overflow-hidden border border-white/10 bg-black/40 p-1">
                             <div className="relative group aspect-video rounded-2xl overflow-hidden bg-secondary/20 flex flex-col items-center justify-center gap-4 transition-all hover:bg-secondary/40">
                                {(selectedUserAudit.id_proof_url.includes('drive.google.com') || selectedUserAudit.id_proof_url.includes('.pdf')) ? (
                                  <div className="flex flex-col items-center gap-4 animate-in fade-in zoom-in duration-500">
                                     <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20 shadow-[0_0_20px_rgba(182,230,206,0.1)]">
                                        <Eye className="w-8 h-8 text-primary animate-pulse" />
                                     </div>
                                     <div className="text-center">
                                        <p className="text-[10px] font-black text-white uppercase tracking-widest">Secure Cloud Document</p>
                                        <p className="text-[8px] text-muted-foreground uppercase tracking-tight mt-1">Stored in Encrypted Central Repository</p>
                                     </div>
                                  </div>
                                ) : (
                                  <img 
                                    src={selectedUserAudit.id_proof_url} 
                                    alt="Identity Proof" 
                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                    onError={(e) => {
                                       (e.target as any).src = 'https://placehold.co/600x400/000000/FFFFFF?text=Restricted+Intel+Dossier';
                                    }}
                                  />
                                )}

                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                                   <a 
                                     href={selectedUserAudit.id_proof_url} 
                                     target="_blank" 
                                     rel="noreferrer" 
                                     className="px-8 py-3 bg-primary text-black text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl shadow-2xl hover:scale-105 transition-all flex items-center gap-2"
                                   >
                                     Open Secure Dossier
                                   </a>
                                </div>
                             </div>
                          </div>
                       ) : (
                          <div className="aspect-video bg-black/40 border-2 border-dashed border-white/10 rounded-3xl flex flex-col items-center justify-center gap-3">
                             <ShieldAlert className="w-8 h-8 text-white/10" />
                             <p className="text-[10px] font-black text-white/20 uppercase tracking-widest">No Document Logged</p>
                          </div>
                       )}
                    </div>
                </div>

                <div className="flex gap-4">
                   <button onClick={() => setSelectedUserAudit(null)} className="flex-1 py-4 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest text-white/60 hover:text-white hover:bg-white/10 transition-all">Close Audit</button>
                   {selectedUserAudit.status === 'pending' && (
                     <button onClick={() => { handleUpdateStatus(selectedUserAudit.id, 'active'); setSelectedUserAudit(null); }} className="flex-1 py-4 bg-primary text-black rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:brightness-110 transition-all">Approve Subject</button>
                   )}
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmModal && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmModal(null)} className="absolute inset-0 bg-black/80 backdrop-blur-md" />
             <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="bg-[#0a0a0a] w-full max-w-md p-8 rounded-[2.5rem] border border-destructive/30 shadow-[0_0_50px_rgba(239,68,68,0.2)] relative z-10 text-center" >
                <div className="w-20 h-20 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center mx-auto mb-6">
                   <ShieldAlert className="w-10 h-10 text-destructive animate-pulse" />
                </div>
                <h2 className="text-xl font-black text-white uppercase tracking-widest mb-2">Initialize Purge Protocol</h2>
                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest leading-relaxed mb-8">
                  Warning: You are about to permanently delete <span className="text-white font-black">{confirmModal.userName}'s</span> identity from the central matrix. This action is irreversible.
                </p>
                
                <div className="flex gap-4">
                   <button onClick={() => setConfirmModal(null)} className="flex-1 py-4 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest text-white/60 hover:text-white hover:bg-white/10 transition-all">Abort Request</button>
                   <button onClick={executePurge} disabled={submitting} className="flex-1 py-4 bg-destructive text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:brightness-110 transition-all flex items-center justify-center gap-2">
                      {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Authorize Purge"}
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
