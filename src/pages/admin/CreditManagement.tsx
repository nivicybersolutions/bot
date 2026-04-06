import { useState, useEffect } from "react";
import { Search, Wallet, Plus, Minus, RefreshCw, Gift, CreditCard, Zap, Settings, Trash2, Edit3, Sparkles, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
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
  const [activeTab, setActiveTab] = useState<'users' | 'plans' | 'coupons'>('users');
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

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
  }, []);

  const handleAdjustCredits = async (userId: string, amount: number, current: number) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ credits: current + amount })
        .eq('id', userId);

      if (error) throw error;
      toast.success(`Credits updated successfully.`);
      fetchProfiles();
    } catch (err: any) {
      toast.error(err.message || "Failed to update credits.");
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
              <button className="bg-primary text-primary-foreground px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-lg hover:opacity-90">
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
                          <span className="text-[10px] text-muted-foreground italic uppercase tracking-tighter">Level {u.level} • {u.role}</span>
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
                        <div className="flex gap-2">
                          <button 
                            onClick={() => handleAdjustCredits(u.id, 500, u.credits || 0)}
                            className="p-2 rounded-xl bg-success/5 text-success hover:bg-success/10 border border-success/10 transition-all font-black text-[10px]"
                          >
                            +500
                          </button>
                          <button 
                            onClick={() => handleAdjustCredits(u.id, -500, u.credits || 0)}
                            className="p-2 rounded-xl bg-destructive/5 text-destructive hover:bg-destructive/10 border border-destructive/10 transition-all font-black text-[10px]"
                          >
                            -500
                          </button>
                          <button 
                            onClick={() => toast.info("Full history coming soon...")}
                            className="p-2 rounded-xl bg-secondary text-muted-foreground hover:text-foreground border border-border transition-all"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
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
    </div>
  );
};

export default CreditManagement;
