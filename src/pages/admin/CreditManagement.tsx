import { useState } from "react";
import { Search, Wallet, Plus, Minus, RefreshCw, Gift, CreditCard, Zap, Settings, Trash2, Edit3, Sparkles } from "lucide-react";

const initialUsers = [
  { id: 1, name: "Priya Sharma", email: "priya@example.com", balance: 1200, totalSpent: 3400, level: 3 },
  { id: 2, name: "Raj Kumar", email: "raj@police.gov.in", balance: 4500, totalSpent: 12800, level: 2 },
  { id: 3, name: "Anita Singh", email: "anita@forensics.org", balance: 8200, totalSpent: 24500, level: 3 },
  { id: 4, name: "Vikram Patel", email: "vikram@student.edu", balance: 350, totalSpent: 650, level: 1 },
];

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
  const [userList, setUserList] = useState(initialUsers);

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
              className={`px-4 py-2 rounded-xl text-[10px] font-bold uppercase transition-all flex items-center gap-2 ${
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
              <div className="flex items-center gap-2 bg-card rounded-xl px-3 py-2 border border-border shadow-sm">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input placeholder="Filter by name or email..." className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-64" />
              </div>
              <button className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-lg">
                <Plus className="w-3.5 h-3.5" /> Manual Correction
              </button>
            </div>

            <div className="bg-card rounded-[1.5rem] border border-border overflow-hidden shadow-sm">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border bg-secondary/10">
                    {["User/Tier", "Balance", "Total Expenditure", "Actions"].map((h) => (
                      <th key={h} className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest text-left px-6 py-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {userList.map((u) => (
                    <tr key={u.email} className="hover:bg-secondary/30 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-foreground">{u.name}</span>
                          <span className="text-[10px] text-muted-foreground italic">Level {u.level} • {u.email}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-5 flex items-center justify-center">
                            <img 
                              src="/cyber-coin.png" 
                              className="w-full h-full object-contain opacity-80" 
                              onError={(e) => (e.currentTarget.style.display='none')} 
                            />
                          </div>
                          <span className="text-sm font-black text-primary">{u.balance.toLocaleString()} CC</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-xs font-medium text-muted-foreground">₹{u.totalSpent.toLocaleString()}</td>
                      <td className="px-6 py-4">
                        <div className="flex gap-2">
                          <button className="p-2 rounded-lg bg-success/5 text-success hover:bg-success/10 border border-success/10 transition-all" title="Add Credits"><Plus className="w-3.5 h-3.5" /></button>
                          <button className="p-2 rounded-lg bg-destructive/5 text-destructive hover:bg-destructive/10 border border-destructive/10 transition-all" title="Deduct Credits"><Minus className="w-3.5 h-3.5" /></button>
                          <button className="p-2 rounded-lg bg-secondary text-muted-foreground hover:text-foreground border border-border transition-all" title="History"><RefreshCw className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    </tr>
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
                  <li key={plan.id} className="flex items-center justify-between p-3 bg-secondary/20 rounded-xl border border-border group">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-background flex items-center justify-center font-bold text-[10px] text-primary">₹{plan.price}</div>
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
                  <li key={plan.id} className="flex items-center justify-between p-3 bg-primary/5 rounded-xl border border-primary/20 group">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-lg font-bold text-[10px]">₹{plan.price}</div>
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
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">{c.type} • Redemptions: {c.usage}</p>
                    <div className="flex gap-2 pt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="flex-1 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-[9px] font-bold uppercase transition-all">Disable</button>
                      <button className="p-2 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive text-destructive-foreground transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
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
