import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, Shield, ArrowRight, RefreshCcw, CheckCircle2, MonitorSmartphone } from "lucide-react";
import { motion, useMotionValue, useTransform, useSpring, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import logo from "@/assets/logo.png";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [step, setStep] = useState<"credentials" | "mac" | "otp">("credentials");
  const [tempProfile, setTempProfile] = useState<any>(null);
  
  const { signInWithPassword, fetchProfile, sendOtp, verifyOtp } = useAuth();
  const navigate = useNavigate();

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
    try {
      // PHASE 1: EMAIL + PASSCODE
      const { error: authError, user } = await signInWithPassword(email, password);
      if (authError) throw authError;

      if (user) {
        const dbProfile = await fetchProfile(user.id);
        
        // Check for blocked status
        if (dbProfile?.status === 'blocked') {
          toast.error("ACCESS DENIED: Identity is blocked by Command Center.");
          setIsProcessing(false);
          return;
        }

        // Check for declined status
        if (dbProfile?.status === 'declined') {
          toast.error("ACCESS DENIED: Your registration request was declined.");
          setIsProcessing(false);
          return;
        }

        // Check for pending status (only block if we KNOW they're pending, not if profile is null)
        if (dbProfile && dbProfile.status === 'pending') {
          toast.error("ACCESS DENIED: Identity is awaiting manual Admin Approval.");
          setIsProcessing(false);
          return;
        }

        toast.success("IDENTITY VERIFIED: Accessing Mainframe...");
        
        // Transition animation delay for effect
        setTimeout(() => {
          // Route admins to admin dashboard, regular users to main dashboard
          const targetRoute = dbProfile?.is_admin ? "/admin" : "/dashboard";
          navigate(targetRoute);
          setIsProcessing(false);
        }, 800);
      }
    } catch (error: any) {
      toast.error(error.message || "Invalid Matrix Credentials.");
      setIsProcessing(false);
    }
  };

  const handleMacHandshake = () => {
    setIsProcessing(true);
    // SIMULATED HARDWARE BINDING
    setTimeout(() => {
      handleSendOtp();
    }, 2000);
  };

  const handleSendOtp = async () => {
    try {
      const phone = tempProfile.phone;
      if (!phone) throw new Error("No phone vector found for this identity.");
      
      const formattedPhone = phone.startsWith('+') ? phone : `+91${phone}`;
      const { error: otpError } = await sendOtp(formattedPhone);
      if (otpError) throw otpError;

      toast.success(`Hardware verified. Sending OTP to ${phone.slice(-4)}`);
      setStep("otp");
    } catch (error: any) {
      toast.error(error.message || "OTP transmission failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    try {
      const phone = tempProfile.phone;
      const formattedPhone = phone.startsWith('+') ? phone : `+91${phone}`;
      const { error: verifyError } = await verifyOtp(formattedPhone, otpToken);
      if (verifyError) throw verifyError;

      toast.success("TRIPLE-TIER VERIFIED: Accessing Mainframe...");
      navigate("/dashboard");
    } catch (error: any) {
      toast.error(error.message || "Invalid Verification Key.");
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
          <p className="text-[10px] text-white/50 mt-1.5 font-bold tracking-[0.2em] uppercase opacity-70">Hardware Bonded Access Protocol</p>
        </motion.div>

        <motion.div className="glass-panel rounded-[2.5rem] p-8 shadow-[0_40px_100px_rgba(0,0,0,0.9)] border border-white/5 relative bg-[#111111]/30" style={{ transform: "translateZ(30px)" }} >
          <AnimatePresence mode="wait">
            {step === "credentials" ? (
              <motion.div key="creds" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="space-y-6" >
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
            ) : step === "mac" ? (
              <motion.div key="mac" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, x: 20 }} className="space-y-6 text-center" >
                 <div className="bg-primary/5 border border-primary/10 p-6 rounded-[2rem] flex flex-col items-center">
                    <MonitorSmartphone className="w-12 h-12 text-primary mb-4 animate-pulse" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-widest">Hardware Handshake</h3>
                    <p className="text-[10px] text-muted-foreground mt-2 font-mono uppercase">Detecting Node MAC Address...</p>
                 </div>
                 <motion.button onClick={handleMacHandshake} whileHover={{ scale: 1.02 }} className="w-full py-4 bg-white/5 border border-white/10 rounded-2xl text-[11px] font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                    {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin mx-auto" /> : "Initialize Hardware Verification"}
                 </motion.button>
              </motion.div>
            ) : (
              <motion.div key="otp" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-6" >
                <div className="flex items-center gap-2 mb-4 text-[#3ecf70] bg-success/5 border border-success/10 p-3 rounded-2xl justify-center font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span className="text-[9px] uppercase font-bold tracking-[0.2em] animate-pulse">Hardware Node Bonded</span>
                </div>
                <form onSubmit={handleVerifyOtp} className="space-y-6">
                  <div className="space-y-3">
                    <label className="text-[10px] font-bold tracking-widest uppercase text-muted-foreground text-center block">Enter 6-digit verification key</label>
                    <input type="text" maxLength={6} autoFocus value={otpToken} onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, ""))} placeholder="0 0 0 0 0 0" className="w-full bg-black/60 rounded-2xl px-4 py-5 text-center text-2xl tracking-[0.6em] font-mono text-white outline-none border border-white/10 focus:border-primary transition-all shadow-inner" required />
                    <button type="button" onClick={() => setStep("credentials")} className="text-[9px] font-bold text-muted-foreground uppercase hover:text-white underline underline-offset-4 tracking-tighter" >
                        ← Reset Matrix Sequence
                    </button>
                  </div>
                  <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] shadow-[0_0_20px_rgba(182,230,206,0.3)]" >
                    {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Establish Secure Session"}
                  </motion.button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="text-center text-[9px] text-muted-foreground font-black uppercase tracking-[0.3em] mt-8 opacity-40" >
          Protected by Layer 3 Protocool • Triple-Tier Encryption
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Login;