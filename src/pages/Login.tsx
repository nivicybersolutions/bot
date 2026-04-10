import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, RefreshCcw } from "lucide-react";
import { motion, useMotionValue, useTransform, useSpring } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import logo from "@/assets/logo.png";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const navigate = useNavigate();
  const { signInWithPassword, fetchProfile, user, profile } = useAuth();

  // Redirect if already authenticated to prevent login hangs
  useEffect(() => {
    if (user && profile) {
      console.log("[LOGIN] Session detected, redirecting to mainframe...");
      const targetRoute = profile.is_admin ? "/admin" : "/dashboard";
      navigate(targetRoute, { replace: true });
    }
  }, [user, profile, navigate]);

  // Parallax effect
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const mouseXSpring = useSpring(x);
  const mouseYSpring = useSpring(y);
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["10deg", "-10deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-10deg", "10deg"]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width - 0.5;
    const yPct = (e.clientY - rect.top) / rect.height - 0.5;
    x.set(xPct);
    y.set(yPct);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    const toastId = toast.loading("Authenticating credentials...");

    try {
      console.log("[LOGIN] Initiating Supabase Handshake...");
      console.log("[DEBUG] Supabase URL exists:", !!import.meta.env.VITE_SUPABASE_URL);
      
      // Enforce a generous 45-second timeout for slow production network paths
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Identity Verification Timed Out. Please ensure your Vercel Environment Variables are set correctly and try again.")), 45000)
      );

      const loginTask = async () => {
        const { error: authError, user } = await signInWithPassword(email, password);
        console.log("[LOGIN] Handshake Response:", { status: authError ? "ERROR" : "SUCCESS", userId: user?.id });
        if (authError) throw authError;
        if (!user) throw new Error("Null identity vector returned. Check project configuration.");

        const dbProfile = await fetchProfile(user.id);
        console.log("[LOGIN] Dossier Retrieved:", dbProfile?.full_name);
        
        if (dbProfile?.status === 'blocked') throw new Error("BLOCKED: Identity flagged by Command Center.");
        if (dbProfile?.status === 'declined') throw new Error("DECLINED: Registration request rejected.");
        if (dbProfile?.status === 'pending') throw new Error("PENDING: Identity awaits Admin Approval.");

        return dbProfile;
      };

      const dbProfile = await Promise.race([loginTask(), timeoutPromise]) as any;

      toast.success("Authentication successful.", { id: toastId });
      const targetRoute = dbProfile?.is_admin ? "/admin" : "/dashboard";
      navigate(targetRoute, { replace: true });
    } catch (error: any) {
      console.error("[LOGIN] Failure:", error);
      toast.error(error?.message || "Invalid Matrix Credentials.", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden perspective-1000" onMouseMove={handleMouseMove} >
      <motion.div style={{ rotateX, rotateY, transformStyle: "preserve-3d" }} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="w-full max-w-[420px] relative z-10" >
        <motion.div className="flex flex-col items-center mb-8 text-center" style={{ transform: "translateZ(50px)" }} >
          <div className="bg-[#111111]/40 border border-white/5 p-4 rounded-[2rem] mb-4 shadow-2xl backdrop-blur-xl">
            <img src={logo} alt="Cyber Chitragupta" className="w-24 h-24 object-contain" />
          </div>
          <h1 className="text-[20px] font-bold tracking-[0.3em] text-white uppercase drop-shadow-[0_0_15px_rgba(255,255,255,0.4)]">CYBER CHITRAGUPTA</h1>
          <p className="text-[10px] text-white/50 mt-1.5 font-bold tracking-[0.2em] uppercase opacity-70">Secure Login Portal</p>
        </motion.div>

        <motion.div className="glass-panel rounded-[2.5rem] p-8 shadow-[0_40px_100px_rgba(0,0,0,0.9)] border border-white/5 relative bg-[#111111]/30" style={{ transform: "translateZ(30px)" }} >
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6" >
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@mainframe.osint" className="w-full bg-black/60 rounded-2xl pl-11 pr-4 py-3.5 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all" required />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase ml-1">Access Passcode</label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-11 pr-12 py-3.5 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white" >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(182,230,206,0.3)]" >
                {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Identity Vector"}
              </motion.button>
            </form>
          </motion.div>
        </motion.div>

        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="text-center text-[9px] text-muted-foreground font-black uppercase tracking-[0.3em] mt-8 opacity-40" >
          Protected by Layer 3 Protocool
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Login;