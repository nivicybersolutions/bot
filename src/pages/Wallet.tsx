import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import { Wallet as WalletIcon, Plus, ArrowDown, ArrowUp, RefreshCw, Zap, ShieldCheck, CreditCard, Sparkles, Gift } from "lucide-react";

const rechargePlans = [
  { price: 100, credits: 90, tag: "Basic" },
  { price: 500, credits: 450, tag: "Popular", featured: true },
  { price: 1000, credits: 950, tag: "Pro" },
  { price: 5000, credits: 4800, tag: "Enterprise" },
];

const subscriptionPlans = [
  { price: 500, monthlyCredits: 550, label: "Starter Subscriber", savings: "10%" },
  { price: 1000, monthlyCredits: 1150, label: "Pro Intelligence", savings: "15%", featured: true },
  { price: 2000, monthlyCredits: 2500, label: "Elite Agency", savings: "25%" },
];

const transactions = [
  { id: 1, type: "deduct", amount: 5, module: "Phone Intel - Director Phone", time: "2 min ago" },
  { id: 2, type: "deduct", amount: 4, module: "Email Intel - Breach Lookup", time: "15 min ago" },
  { id: 3, type: "topup", amount: 500, module: "Credit Top-up", time: "1 hr ago" },
  { id: 4, type: "refund", amount: 3, module: "Failed Query Refund", time: "3 hr ago" },
  { id: 5, type: "deduct", amount: 8, module: "Corporate Intel - GST Advanced", time: "5 hr ago" },
];

const WalletPage = () => {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'recharge' | 'subscription'>('recharge');
  
  const canSubscribe = profile?.level && profile.level >= 2;

  return (
    <div className="space-y-6 w-full h-full pb-10">
      {/* Top Banner - Credit Balance */}
      <div className="relative overflow-hidden bg-card rounded-[2rem] border border-primary/20 p-8 shadow-[0_0_50px_rgba(0,255,163,0.1)]">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-6">
            <div className="relative group perspective-1000">
              {/* Spinning glow backdrop */}
              <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse group-hover:bg-primary/40 transition-all duration-700"></div>
              
              <div className="w-32 h-32 flex items-center justify-center relative z-10 transition-transform duration-500 group-hover:scale-125">
                <div className="relative w-full h-full animate-[coin-spin_4s_linear_infinite] [transform-style:preserve-3d]">
                  {/* Front Side */}
                  <div className="absolute inset-0 [backface-visibility:hidden]">
                    <img 
                      src="/cyber-coin.png" 
                      alt="Cyber Coin Front" 
                      className="w-full h-full object-contain drop-shadow-[0_0_20px_rgba(0,255,163,0.3)] shadow-primary"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' style='stop-color:%23FFD700'/%3E%3Cstop offset='50%25' style='stop-color:%23DAA520'/%3E%3Cstop offset='100%25' style='stop-color:%23B8860B'/%3E%3C/linearGradient%3E%3C/defs%3E%3Ccircle cx='50' cy='50' r='45' fill='url(%23g)' stroke='%238B4513' stroke-width='2'/%3E%3Ccircle cx='50' cy='50' r='35' fill='none' stroke='%238B4513' stroke-width='1.5' stroke-dasharray='4 2'/%3E%3Ctext x='50' y='55' font-family='Arial' font-size='25' font-weight='bold' fill='%238B4513' text-anchor='middle'%3ECC%3C/text%3E%3C/svg%3E";
                      }}
                    />
                  </div>
                  {/* Back Side (Mirror) */}
                  <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
                    <img 
                      src="/cyber-coin.png" 
                      alt="Cyber Coin Back" 
                      className="w-full h-full object-contain drop-shadow-[0_0_20px_rgba(0,255,163,0.3)] shadow-primary"
                      onError={(e) => (e.target as HTMLImageElement).remove()}
                    />
                  </div>
                  {/* Subtle shine effect overlay */}
                  <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-white/0 via-white/10 to-white/0 animate-[shine_2s_linear_infinite] pointer-events-none"></div>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mb-1">Total Cyber Credits</p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-black text-foreground">{profile?.credits?.toLocaleString() || "0"}</span>
                <span className="text-sm font-bold text-primary">CC</span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                <span className="text-[10px] text-muted-foreground font-bold uppercase">Non-Expiring Credits</span>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="bg-secondary/30 border border-border px-4 py-2 rounded-2xl text-right">
              <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider">Access Tier</p>
              <p className="text-sm font-black text-foreground">LEVEL {profile?.level || 1}</p>
            </div>
            <button className="bg-primary text-primary-foreground px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all shadow-[0_10px_30px_rgba(0,255,163,0.3)]">
              Quick Add
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recharge & Subscription Plans */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex p-1 bg-secondary/30 rounded-2xl border border-border w-fit">
            <button 
              onClick={() => setActiveTab('recharge')}
              className={`px-6 py-2 rounded-full text-[10px] font-bold uppercase transition-all flex items-center gap-2 ${activeTab === 'recharge' ? 'bg-card text-foreground shadow-lg' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Zap className="w-3 h-3" /> One-time Recharge
            </button>
            <button 
              onClick={() => setActiveTab('subscription')}
              className={`px-6 py-2 rounded-full text-[10px] font-bold uppercase transition-all flex items-center gap-2 ${activeTab === 'subscription' ? 'bg-card text-foreground shadow-lg' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <RefreshCw className={`w-3 h-3 ${!canSubscribe ? 'opacity-50' : ''}`} /> Subscriptions
            </button>
          </div>

          <div className="animate-slide-up">
            {activeTab === 'recharge' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {rechargePlans.map((plan) => (
                  <button 
                    key={plan.price}
                    className={`relative p-6 rounded-[1.5rem] border text-left transition-all hover:scale-[1.02] active:scale-95 group ${plan.featured ? 'bg-primary/5 border-primary shadow-[0_0_20px_rgba(0,255,163,0.05)]' : 'bg-card border-border hover:border-primary/40'}`}
                  >
                    {plan.featured && <span className="absolute top-4 right-4 bg-primary text-primary-foreground text-[8px] font-black px-2 py-0.5 rounded-full uppercase">Most Popular</span>}
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center">
                        <Sparkles className="w-5 h-5 text-yellow-500" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-muted-foreground uppercase">{plan.tag}</p>
                        <p className="text-xl font-black text-foreground">{plan.credits} Credits</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-muted-foreground">Price</span>
                      <span className="text-xl font-black text-primary">₹ {plan.price}</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {!canSubscribe && (
                  <div className="bg-destructive/10 border border-destructive/20 p-4 rounded-2xl flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5 text-destructive" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Access Restricted</h4>
                      <p className="text-xs text-muted-foreground">Subscriptions are only available for Level 2 & Level 3 Intelligence Operators.</p>
                    </div>
                  </div>
                )}
                <div className={`grid grid-cols-1 gap-4 ${!canSubscribe ? 'opacity-40 grayscale pointer-events-none' : ''}`}>
                  {subscriptionPlans.map((plan) => (
                    <div 
                      key={plan.price}
                      className={`relative p-6 rounded-[1.5rem] border flex flex-col md:flex-row items-center justify-between gap-6 transition-all ${plan.featured ? 'bg-primary/5 border-primary shadow-[0_0_30px_rgba(0,255,163,0.1)]' : 'bg-card border-border'}`}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-secondary/50 border border-border flex items-center justify-center p-2 group-hover:scale-110 transition-transform">
                          <img 
                            src="/cyber-coin.png" 
                            className="w-full h-full object-contain drop-shadow-[0_0_8px_rgba(234,179,8,0.2)]" 
                            onError={(e) => (e.target as HTMLImageElement).remove()} 
                          />
                        </div>
                        <div>
                          <h4 className="text-lg font-black text-foreground">{plan.label}</h4>
                          <p className="text-xs text-muted-foreground">Auto-renews monthly • Cancel anytime</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-8">
                        <div className="text-center md:text-right">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Monthly Credits</p>
                          <p className="text-2xl font-black text-primary">{plan.monthlyCredits} CC</p>
                        </div>
                        <button className="bg-foreground text-background px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all">
                          Subscribe ₹{plan.price}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Transaction History & Coupon Side */}
        <div className="space-y-6">
          {/* Coupon Section */}
          <div className="bg-card rounded-[1.5rem] border border-border p-5 shadow-sm overflow-hidden relative">
             <div className="absolute -top-10 -right-10 w-24 h-24 bg-primary/5 rounded-full blur-2xl"></div>
             <h3 className="text-sm font-bold text-foreground flex items-center gap-2 mb-4">
               <Gift className="w-4 h-4 text-primary" /> Redeem Coupon
             </h3>
             <div className="flex gap-2">
               <input 
                placeholder="ENTER CODE" 
                className="flex-1 bg-secondary/50 border border-border rounded-2xl px-4 py-2 text-xs font-bold uppercase placeholder:text-muted-foreground placeholder:font-normal focus:outline-none focus:border-primary transition-all" 
               />
               <button className="bg-primary/10 text-primary border border-primary/20 px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-tighter hover:bg-primary/20">Apply</button>
             </div>
          </div>

          {/* History */}
          <div className="bg-card rounded-[1.5rem] border border-border overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Activity Log</h3>
              <RefreshCw className="w-3.5 h-3.5 text-muted-foreground cursor-pointer hover:text-primary" />
            </div>
            <div className="divide-y divide-border">
              {transactions.map((t) => (
                <div key={t.id} className="p-4 hover:bg-secondary/30 transition-all flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${t.type === "topup" ? "bg-success/5 border border-success/20" : t.type === "refund" ? "bg-info/5 border border-info/20" : "bg-destructive/5 border border-destructive/20"}`}>
                      {t.type === "topup" ? <ArrowDown className="w-4 h-4 text-success" /> : t.type === "refund" ? <RefreshCw className="w-4 h-4 text-info" /> : <ArrowUp className="w-4 h-4 text-destructive" />}
                    </div>
                    <div>
                      <p className="text-xs text-foreground font-medium group-hover:text-primary transition-colors">{t.module}</p>
                      <p className="text-[10px] text-muted-foreground">{t.time}</p>
                    </div>
                  </div>
                  <span className={`text-xs font-black ${t.type === "deduct" ? "text-destructive" : "text-success"}`}>
                    {t.type === "deduct" ? "-" : "+"}{t.amount}
                  </span>
                </div>
              ))}
            </div>
            <button className="w-full py-3 text-[10px] font-bold text-muted-foreground uppercase border-t border-border hover:bg-secondary/50 transition-all">View All History</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WalletPage;
