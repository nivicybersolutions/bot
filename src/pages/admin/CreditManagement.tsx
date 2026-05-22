import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import { Search, Wallet, Plus, Minus, History, Gift, CreditCard, Zap, Settings, Trash2, Edit3, Sparkles, Loader2, X, Database, RefreshCw } from "lucide-react";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import { toast } from "sonner";
import { motion } from "framer-motion";

const initialPlans = [
  { id: 1, type: "recharge", price: 100, credits: 90, label: "Basic Top-up" },
  { id: 2, type: "recharge", price: 500, credits: 450, label: "Recommended" },
  { id: 3, type: "subscription", price: 500, credits: 550, label: "L2 Starter Sub" },
  { id: 4, type: "subscription", price: 1000, credits: 1150, label: "L3 Agency Sub" },
];

const initialCoupons = [
  { code: "CHITRA20", discount: "20%", type: "Cashback", usage: "45/100", status: "active" },
  { code: "NEWUSER50", discount: "50 Credits", type: "Fixed", usage: "120/500", status: "active" },
  { code: "EXPIRED10", discount: "10%", type: "Cashback", usage: "100/100", status: "expired" },
];

const CreditManagement = () => {
  const lastRefreshed = useAppRefresh();

  const { profile: adminProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'plans' | 'coupons'>('users');
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Custom Adjustment Modal State
  const [isAdjOpen, setIsAdjOpen] = useState(false);
  const [selectedAdjUser, setSelectedAdjUser] = useState<any>(null);
  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("Manual adjustment by admin");
  const [adjMode, setAdjMode] = useState<'add' | 'remove'>('add');
  const [isAdjLoading, setIsAdjLoading] = useState(false);

  // History State
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  // Bulk State
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkAmount, setBulkAmount] = useState("");
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  // Pagination for history
  const [historyPage, setHistoryPage] = useState(0);
  const [hasMoreHistory, setHasMoreHistory] = useState(true);
  const PAGE_SIZE = 15;

  const fetchProfiles = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('credits', { ascending: false });

      if (data) setProfiles(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfiles();
  }, [lastRefreshed]);

  const handleAdjustCredits = async (userId: string, amount: number, description: string = "Manual adjustment by admin") => {
    try {
      const adminTag = adminProfile
        ? `${description} • by ${adminProfile.full_name} (${String(adminProfile.id).slice(0, 8)})`
        : description;
      // Use RPC for atomic update and negative balance protection
      const { data: newBalance, error } = await supabase.rpc('adjust_credits', {
        target_user_id: userId,
        delta: amount,
        audit_description: adminTag
      });

      if (error) throw error;

      if (newBalance < 0) {
        throw new Error("Operation would result in negative balance.");
      }

      toast.success(`Credits ${amount > 0 ? 'added' : 'deducted'} successfully.`);
      fetchProfiles();
      return true;
    } catch (err: any) {
      toast.error(err.message || "Failed to update credits.");
      return false;
    }
  };

  const handleOpenAdjustment = (user: any, mode: 'add' | 'remove' = 'add') => {
    setSelectedAdjUser(user);
    setAdjAmount("");
    setAdjMode(mode);
    setAdjReason(mode === 'add' ? "Manual grant by admin" : "Manual deduction by admin");
    setIsAdjOpen(true);
  };

  const handleExecuteAdjustment = async () => {
    let amount = parseInt(adjAmount);
    if (isNaN(amount) || amount === 0) {
      toast.error("Please enter a valid credit amount.");
      return;
    }

    if (adjMode === 'remove' && amount > 0) amount = -amount;
    if (adjMode === 'add' && amount < 0) amount = Math.abs(amount);

    setIsAdjLoading(true);
    try {
      // Check for stale data
      const { data: latest } = await supabase.from('profiles').select('credits').eq('id', selectedAdjUser.id).single();
      if (latest && latest.credits !== selectedAdjUser.credits) {
        const confirm = window.confirm(`User balance has changed (Current: ${latest.credits}). Proceed anyway?`);
        if (!confirm) return;
      }

      const success = await handleAdjustCredits(selectedAdjUser.id, amount, adjReason);
      if (success) setIsAdjOpen(false);
    } finally {
      setIsAdjLoading(false);
    }
  };

  const handleViewHistory = async (user: any, page: number = 0) => {
    if (page === 0) {
      setSelectedAdjUser(user);
      setHistoryData([]);
      setHistoryPage(0);
      setHasMoreHistory(true);
    }
    
    setIsHistoryOpen(true);
    setIsHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from('credit_transactions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
      
      if (error) throw error;
      
      if (data) {
        setHistoryData(prev => page === 0 ? data : [...prev, ...data]);
        setHasMoreHistory(data.length === PAGE_SIZE);
        setHistoryPage(page);
      }
    } catch (err: any) {
      toast.error("Failed to sync history: " + err.message);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const loadMoreHistory = () => {
    if (selectedAdjUser && hasMoreHistory) {
      const nextPage = historyPage + 1;
      setHistoryPage(nextPage);
      handleViewHistory(selectedAdjUser, nextPage);
    }
  };

  const handleBulkAllocation = async () => {
    const amount = parseInt(bulkAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("Enter a valid positive amount.");
      return;
    }

    try {
      setIsBulkLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/bulk-credits', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token || ''}`
        },
        body: JSON.stringify({
          amount: Number(amount),
          reason: "Bulk allocation by admin",
          targetType: "all"
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Bulk allocation failed");
      }

      toast.success(`Bulk allocation of ${amount} credits initiated successfully.`);
      setIsBulkOpen(false);
      setBulkAmount("");
      fetchProfiles();
    } catch (err: any) {
      toast.error("Bulk allocation fault: " + err.message);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const filteredProfiles = profiles.filter(p => 
    p.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-4 w-full h-full pb-10">
      <div className="animate-slide-in">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-secondary/30 rounded-2xl border border-border w-fit mb-6">
          {[
            { id: 'users', label: 'User Balances', icon: Wallet },
            { id: 'plans', label: 'Pricing Config', icon: Settings },
            { id: 'coupons', label: 'Coupons & Offers', icon: Gift },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2 rounded-full text-[10px] font-bold uppercase transition-all flex items-center gap-2 ${
                activeTab === tab.id ? "bg-card text-foreground shadow-lg border border-border" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <tab.icon className="w-3 h-3" /> {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 bg-card rounded-2xl px-3 py-2 border border-border shadow-sm">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input 
                  placeholder="Filter by name or ID..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-64" 
                />
              </div>
               <button 
                onClick={() => setIsBulkOpen(true)}
                className="bg-primary text-primary-foreground px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-lg hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" /> Bulk Allocation
              </button>
            </div>

            <div className="bg-card rounded-[1.5rem] border border-border overflow-hidden shadow-sm">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border bg-secondary/10">
                    {["Subject/Tier", "Credit Balance", "ID Reference", "Adjustment Tools"].map((h) => (
                      <th key={h} className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest px-6 py-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-2" />
                        <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Accessing Decentralized Ledger...</p>
                      </td>
                    </tr>
                  ) : filteredProfiles.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-20 text-[10px] uppercase font-bold text-muted-foreground">No subjects found</td>
                    </tr>
                  ) : filteredProfiles.map((u, index) => (
                    <motion.tr 
                        key={u.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.03 }}
                        className="hover:bg-secondary/30 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-foreground">{u.full_name}</span>
                          <span className="text-[10px] text-muted-foreground italic uppercase tracking-tighter">{getRoleFromLevel(u.level)}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Zap className="w-3 h-3 text-primary" />
                          <span className="text-sm font-black text-primary">₹{(u.credits || 0).toLocaleString()}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-[10px] font-mono text-muted-foreground uppercase">{u.id.slice(0, 12)}</td>
                      <td className="px-6 py-4">
                        <div className="flex gap-2 items-center">
                          <button 
                            onClick={() => handleAdjustCredits(u.id, 50, "Quick add via table")}
                            className="w-10 h-10 rounded-xl bg-success/5 text-success hover:bg-success/10 border border-success/10 transition-all font-black text-[10px]"
                          >
                            +50
                          </button>
                          <button 
                            onClick={() => handleAdjustCredits(u.id, -50, "Quick deduct via table")}
                            className="w-10 h-10 rounded-xl bg-destructive/5 text-destructive hover:bg-destructive/10 border border-destructive/10 transition-all font-black text-[10px]"
                          >
                            -50
                          </button>
                          <button 
                            onClick={() => handleOpenAdjustment(u, 'add')}
                            className="w-10 h-10 rounded-xl bg-success/10 text-success hover:bg-success/20 border border-success/20 transition-all font-black text-[10px]"
                          >
                            ADD
                          </button>
                          <button 
                            onClick={() => handleOpenAdjustment(u, 'remove')}
                            className="w-14 h-10 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/20 transition-all font-black text-[10px]"
                          >
                            REMOVE
                          </button>
                          <button 
                            onClick={() => handleViewHistory(u)}
                            className="w-10 h-10 rounded-xl bg-secondary text-muted-foreground hover:text-foreground border border-border transition-all flex items-center justify-center"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isHistoryLoading && selectedAdjUser?.id === u.id ? 'animate-spin' : ''}`} />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'plans' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-slide-up">
            <div className="bg-card rounded-[1.5rem] border border-border p-6 space-y-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-black text-foreground uppercase tracking-widest flex items-center gap-2">
                  <Zap className="w-4 h-4 text-yellow-500" /> Recharge Packages
                </h3>
                <button className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-all"><Plus className="w-4 h-4" /></button>
              </div>
              <ul className="space-y-3">
                {initialPlans.filter(p => p.type === 'recharge').map(plan => (
                  <li key={plan.id} className="flex items-center justify-between p-3 bg-secondary/20 rounded-2xl border border-border group">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-background flex items-center justify-center font-bold text-[10px] text-primary">₹{plan.price}</div>
                      <span className="text-xs font-bold text-foreground">{plan.credits} Credits</span>
                    </div>
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="p-1.5 hover:text-primary transition-colors"><Edit3 className="w-3.5 h-3.5" /></button>
                      <button className="p-1.5 hover:text-destructive transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-card rounded-[1.5rem] border border-border p-6 space-y-4 shadow-[0_0_40px_rgba(0,255,163,0.05)]">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-black text-foreground uppercase tracking-widest flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" /> Monthly Subscriptions
                </h3>
                <button className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-all"><Plus className="w-4 h-4" /></button>
              </div>
              <ul className="space-y-3">
                {initialPlans.filter(p => p.type === 'subscription').map(plan => (
                  <li key={plan.id} className="flex items-center justify-between p-3 bg-primary/5 rounded-2xl border border-primary/20 group">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg font-bold text-[10px]">₹{plan.price}</div>
                      <div>
                        <span className="text-xs font-bold text-foreground block">{plan.credits} Credits/mo</span>
                        <span className="text-[9px] text-muted-foreground uppercase font-black tracking-tighter">Level 2+ Required</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="p-1.5 hover:text-primary transition-colors"><Edit3 className="w-3.5 h-3.5" /></button>
                      <button className="p-1.5 hover:text-destructive transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'coupons' && (
          <div className="space-y-4 animate-slide-up">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-foreground uppercase tracking-widest ml-1">Promotional Codes</h3>
              <button className="bg-foreground text-background px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:opacity-90">
                <Plus className="w-3.5 h-3.5" /> Generate New Coupon
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {initialCoupons.map((c) => (
                <div key={c.code} className={`p-5 rounded-2xl border bg-card shadow-sm relative overflow-hidden group ${c.status === 'expired' ? 'opacity-60 grayscale' : 'hover:border-primary/50 transition-all'}`}>
                  <div className={`absolute top-0 right-0 w-2 h-full ${c.status === 'active' ? 'bg-primary/50' : 'bg-muted/50'}`}></div>
                  <div className="flex flex-col gap-2 relative z-10">
                    <div className="flex items-center justify-between w-full">
                      <code className="text-sm font-black text-primary p-1 bg-primary/10 rounded-lg">{c.code}</code>
                      <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${c.status === 'active' ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground'}`}>{c.status}</span>
                    </div>
                    <p className="text-xl font-black text-foreground mt-1">{c.discount} OFF</p>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">{c.type}</p>
                    <div className="flex gap-2 pt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="flex-1 py-2 rounded-xl bg-secondary hover:bg-secondary/80 text-[9px] font-bold uppercase transition-all">Disable</button>
                      <button className="p-2 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive text-destructive-foreground transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CUSTOM ADJUSTMENT MODAL */}
      <Dialog open={isAdjOpen} onOpenChange={setIsAdjOpen}>
        <DialogContent className={`bg-[#0a0a0a]/90 backdrop-blur-2xl border-white/10 text-white rounded-[2.5rem] max-w-md p-8 overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] ${adjMode === 'remove' ? 'border-destructive/20' : 'border-primary/20'}`}>
          <DialogHeader className="mb-6">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${adjMode === 'remove' ? 'bg-destructive/10 border-destructive/20' : 'bg-primary/10 border-primary/20'}`}>
                {adjMode === 'remove' ? <Minus className="w-6 h-6 text-destructive" /> : <Plus className="w-6 h-6 text-primary" />}
              </div>
              <div>
                <DialogTitle className={`text-lg font-black uppercase tracking-tight ${adjMode === 'remove' ? 'text-destructive' : 'text-primary'}`}>
                  {adjMode === 'remove' ? 'Deduct Credits' : 'Grant Credits'}
                </DialogTitle>
                <DialogDescription className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">
                  Target: {selectedAdjUser?.full_name} • ID: {selectedAdjUser?.id.slice(0, 8)}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em]">
                {adjMode === 'remove' ? 'Amount to Deduct' : 'Amount to Grant'}
              </label>
              <div className="relative">
                <input 
                  autoFocus
                  type="number"
                  placeholder={adjMode === 'remove' ? "e.g. 500" : "e.g. 1000"}
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  className={`w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-xl font-black outline-none focus:border-white/20 transition-all placeholder:text-white/10 ${adjMode === 'remove' ? 'text-destructive' : 'text-primary'}`}
                />
                <Zap className={`absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 opacity-20 ${adjMode === 'remove' ? 'text-destructive' : 'text-primary'}`} />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[100, 500, 1000, 5000].map(val => (
                <button 
                  key={val}
                  onClick={() => setAdjAmount(val.toString())}
                  className="py-2 rounded-xl bg-white/5 border border-white/5 hover:border-white/20 text-[10px] font-black transition-all"
                >
                  {val}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em]">Internal Justification</label>
              <textarea 
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3 text-xs text-foreground outline-none focus:border-white/20 transition-all min-h-[80px] resize-none"
                placeholder="Required for audit compliance..."
              />
            </div>
          </div>

          <DialogFooter className="mt-8 gap-3">
             <button 
              onClick={() => setIsAdjOpen(false)}
              className="flex-1 px-6 py-4 rounded-2xl bg-white/5 text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all"
             >
              Abort
             </button>
             <button 
              disabled={isAdjLoading}
              onClick={handleExecuteAdjustment}
              className={`flex-[2] px-6 py-4 rounded-2xl text-black text-[10px] font-black uppercase tracking-widest hover:brightness-110 transition-all shadow-lg flex items-center justify-center gap-2 ${adjMode === 'remove' ? 'bg-destructive shadow-destructive/20' : 'bg-primary shadow-primary/20'}`}
             >
              {isAdjLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : (adjMode === 'remove' ? <Trash2 className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />)}
              {adjMode === 'remove' ? 'Confirm Removal' : 'Commit Grant'}
             </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* BULK ALLOCATION MODAL */}
      <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
        <DialogContent className="bg-[#0a0a0a]/95 backdrop-blur-2xl border-primary/20 text-white rounded-[2.5rem] max-w-md p-8 overflow-hidden shadow-[0_0_80px_rgba(245,158,11,0.1)]">
           <DialogHeader className="mb-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
                  <Sparkles className="w-6 h-6 text-amber-500" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-black uppercase tracking-tight text-amber-500">Bulk Matrix Injection</DialogTitle>
                  <DialogDescription className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">
                    Applying credits to {profiles.length} active subjects
                  </DialogDescription>
                </div>
              </div>
           </DialogHeader>

           <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em]">Allocation Amount</label>
                <input 
                  type="number"
                  value={bulkAmount}
                  onChange={(e) => setBulkAmount(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-xl font-black text-amber-500 outline-none focus:border-amber-500/50 transition-all"
                  placeholder="e.g. 1000"
                />
              </div>
              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
                <p className="text-[9px] text-amber-200/60 leading-relaxed uppercase font-bold">
                  WARNING: This action will increment the ledger for ALL users in the database. This cannot be easily reversed without a manual SQL purge.
                </p>
              </div>
           </div>

           <DialogFooter className="mt-8 gap-3">
              <button onClick={() => setIsBulkOpen(false)} className="flex-1 px-6 py-4 rounded-2xl bg-white/5 text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all">Cancel</button>
              <button 
                disabled={isAdjLoading}
                onClick={handleBulkAllocation}
                className="flex-[2] px-6 py-4 rounded-2xl bg-amber-500 text-black text-[10px] font-black uppercase tracking-widest hover:brightness-110 transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
              >
                {isAdjLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Execute Matrix Update
              </button>
           </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TRANSACTION HISTORY MODAL */}
      <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <DialogContent className="bg-[#0a0a0a]/95 backdrop-blur-3xl border-white/10 text-white rounded-[2.5rem] max-w-2xl p-0 overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.6)]">
           <div className="p-8 border-b border-white/5 bg-gradient-to-br from-primary/5 to-transparent">
              <div className="flex items-center justify-between">
                 <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center border border-white/5">
                       <RefreshCw className={`w-6 h-6 text-primary ${isHistoryLoading ? 'animate-spin' : ''}`} />
                    </div>
                    <div>
                       <DialogTitle className="text-xl font-black uppercase tracking-tight">Audit Trail</DialogTitle>
                       <DialogDescription className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">
                          Subject: {selectedAdjUser?.full_name} • Total Events: {historyData.length}
                       </DialogDescription>
                    </div>
                 </div>
                 <div className="text-right">
                    <p className="text-[10px] uppercase font-black text-muted-foreground opacity-40">Current Integrity</p>
                    <p className="text-xl font-black text-primary">₹{(selectedAdjUser?.credits || 0).toLocaleString()}</p>
                 </div>
              </div>
           </div>

           <div className="max-h-[500px] overflow-y-auto p-4 space-y-2 no-scrollbar">
              {isHistoryLoading ? (
                 <div className="py-20 text-center space-y-4">
                    <Loader2 className="w-8 h-8 animate-spin text-primary/40 mx-auto" />
                    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground animate-pulse">Synchronizing Ledger...</p>
                 </div>
              ) : historyData.length === 0 ? (
                 <div className="py-20 text-center space-y-2 opacity-20">
                    <Database className="w-10 h-10 mx-auto" />
                    <p className="text-[10px] font-black uppercase tracking-widest">No transaction history logged</p>
                 </div>
              ) : historyData.map((tx, idx) => (
                 <motion.div 
                   key={tx.id}
                   initial={{ opacity: 0, y: 10 }}
                   animate={{ opacity: 1, y: 0 }}
                   transition={{ delay: idx * 0.05 }}
                   className="flex items-center justify-between p-4 bg-white/5 border border-white/5 rounded-2xl hover:bg-white/[0.08] transition-all group"
                 >
                    <div className="flex items-center gap-4">
                       <div className={`w-1.5 h-8 rounded-full ${
                          tx.type === 'admin_grant' || tx.type === 'credit' ? 'bg-success/40' : 
                          tx.type === 'admin_deduction' ? 'bg-destructive/40' : 'bg-primary/40'
                       }`} />
                       <div>
                          <p className="text-[10px] font-black text-foreground uppercase tracking-tight">{tx.description || 'System Intelligence Call'}</p>
                          <div className="flex items-center gap-2 mt-1">
                             <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                                tx.type?.includes('grant') || tx.type === 'credit' ? 'bg-success/10 text-success border-success/20' : 
                                tx.type?.includes('deduction') ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-primary/10 text-primary border-primary/20'
                             }`}>
                                {tx.type?.replace('_', ' ')}
                             </span>
                             <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">
                                {new Date(tx.created_at).toLocaleString()}
                             </span>
                          </div>
                       </div>
                    </div>
                    <div className={`text-sm font-black tracking-tight ${
                       tx.type === 'admin_grant' || tx.type === 'credit' ? 'text-success' : 
                       tx.type === 'admin_deduction' || tx.type === 'debit' ? 'text-destructive' : 'text-foreground'
                    }`}>
                       {tx.type === 'admin_grant' || tx.type === 'credit' ? '+' : '-'}{tx.amount.toLocaleString()}
                    </div>
                 </motion.div>
              ))}
              {hasMoreHistory && !isHistoryLoading && historyData.length > 0 && (
                  <div className="flex justify-center mt-4 pt-4 border-t border-white/5 pb-2">
                     <button onClick={loadMoreHistory} className="px-6 py-2 bg-white/5 border border-white/10 rounded-xl text-[9px] font-black uppercase text-muted-foreground hover:text-white transition-all">
                        Load More Records
                     </button>
                  </div>
               )}
           </div>

           <div className="p-6 bg-secondary/20 border-t border-white/5 flex justify-end">
              <button 
                onClick={() => setIsHistoryOpen(false)}
                className="px-8 py-3 rounded-xl bg-white/5 text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all border border-white/10"
              >
                Close Audit
              </button>
           </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CreditManagement;
