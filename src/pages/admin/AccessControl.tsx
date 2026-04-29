import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, UserCheck, ShieldAlert, Key, Zap, Lock, Unlock, BadgeCheck, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

const AccessControl = () => {
  const navigate = useNavigate();
  const [isBypassActive, setIsBypassActive] = useState(false);
  const [clearingSessions, setClearingSessions] = useState(false);

  const handleBypassToggle = () => {
    setIsBypassActive(!isBypassActive);
    toast.warning(`SECURITY MATRIX: ${!isBypassActive ? 'Emergency Hardware Bypass ACTIVE' : 'Standard Security Protocols RESTORED'}`);
  };

  const handleGlobalFlush = () => {
    setClearingSessions(true);
    setTimeout(() => {
        setClearingSessions(false);
        toast.error("MASTER OVERRIDE: Global Session Tokens Flushed.");
    }, 100);
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in">
      <div className="flex items-center justify-between mb-8">
         <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shadow-[0_0_20px_rgba(99,102,241,0.1)]">
                <ShieldCheck className="w-6 h-6 text-indigo-400" />
            </div>
            <div>
               <h1 className="text-xl font-black text-foreground uppercase tracking-tight">Access Terminal</h1>
               <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-[0.3em] mt-1 opacity-50">Permission Matrix v3</p>
            </div>
         </div>
         <div className="flex items-center gap-3 bg-white/5 p-1.5 px-4 rounded-xl border border-white/5">
             <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
             <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">Mainframe Secure</span>
         </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
         {/* 🔐 SLEEK OVERRIDE SECTION */}
         <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel-subtle p-8 border border-white/5 bg-card/10 relative overflow-hidden rounded-[2rem]">
            <div className="absolute -top-4 -right-4 p-4 opacity-5"><Lock className="w-24 h-24" /></div>
            <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em] mb-6 flex items-center gap-3"><Key className="w-3.5 h-3.5 text-primary" /> Master Bypass</h3>
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest leading-relaxed mb-8 opacity-40">
                hardware device access without Tier-2 MAC verification. 
                <span className="block mt-1 text-destructive/40 italic">Emergency forensic recovery only.</span>
            </p>
            <button onClick={handleBypassToggle} className={`w-full py-4 rounded-2xl text-[11px] font-black uppercase tracking-[0.3em] transition-all flex items-center justify-center gap-3 ${isBypassActive ? 'bg-destructive text-white shadow-lg' : 'bg-primary text-black shadow-lg shadow-primary/10'}`}>
                {isBypassActive ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                {isBypassActive ? 'Sever Bypass' : 'Engage Bypass'}
            </button>
         </motion.div>

         {/* ⚡ SLEEK FLUSH SECTION */}
         <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className="glass-panel-subtle p-8 border border-white/5 bg-card/10 relative overflow-hidden rounded-[2rem]">
            <div className="absolute -top-4 -right-4 p-4 opacity-5"><Zap className="w-24 h-24" /></div>
            <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.2em] mb-6 flex items-center gap-3"><ShieldAlert className="w-3.5 h-3.5 text-destructive" /> Security Flush</h3>
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest leading-relaxed mb-8 opacity-40">
                revoke active handshakes and force global re-auth. 
                <span className="block mt-1 text-primary/40 italic">Disconnects all field agents instantly.</span>
            </p>
            <button onClick={handleGlobalFlush} disabled={clearingSessions} className="w-full py-4 rounded-2xl bg-white/5 border border-white/10 text-muted-foreground font-black uppercase tracking-[0.2em] hover:bg-destructive hover:text-white hover:border-transparent transition-all flex items-center justify-center gap-3 group">
                {clearingSessions ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4 group-hover:animate-pulse" />}
                {clearingSessions ? 'Flushing...' : 'Execute Flush'}
            </button>
         </motion.div>
      </div>

      {/* 🚀 SLEEK CLEARANCE MATRIX */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass-panel-subtle p-8 border border-white/5 bg-card/5 rounded-[2.5rem]">
         <div className="flex items-center justify-between mb-10">
            <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.3em] flex items-center gap-3"><BadgeCheck className="w-4 h-4 text-primary" /> Authority Levels</h3>
            <div className="h-px bg-white/5 flex-1 mx-8" />
         </div>
         <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { level: "L1", label: "Subject", desc: "Basic intel, node links.", color: "text-muted-foreground" },
              { level: "L2", label: "Officer", desc: "Forensics, unlimited links.", color: "text-primary" },
              { level: "L3", label: "Forensic", desc: "Total mastery, bypass rights.", color: "text-indigo-400" }
            ].map((role) => (
               <button 
                 key={role.level} 
                 onClick={() => navigate(`/admin/access-control/${role.level.toLowerCase()}`)}
                 className="p-6 bg-black/40 rounded-[1.5rem] border border-white/5 hover:border-white/20 transition-all group flex items-start gap-5 text-left w-full cursor-pointer"
               >
                  <div className={`text-2xl font-black ${role.color} opacity-40 group-hover:opacity-100 transition-all`}>{role.level}</div>
                  <div>
                    <h4 className="text-[10px] font-black text-foreground uppercase tracking-widest mb-1.5">{role.label}</h4>
                    <p className="text-[8px] text-muted-foreground uppercase leading-tight font-bold opacity-40">{role.desc}</p>
                  </div>
               </button>
            ))}
         </div>
      </motion.div>
    </div>
  );
};

export default AccessControl;
