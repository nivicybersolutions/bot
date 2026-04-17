import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, RefreshCcw, User, Phone, Briefcase, GraduationCap, Shield, Upload, CheckCircle2, ArrowRight, ArrowLeft } from "lucide-react";
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from "framer-motion";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import GlobalBackground from "@/components/GlobalBackground";
import { getHardwareId } from "@/lib/device";
import logo from "@/assets/logo.png";

type AuthMode = "login" | "register";

const Login = () => {
  const [mode, setMode] = useState<AuthMode>("login");
  const [step, setStep] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isHandshaking, setIsHandshaking] = useState(false); // New state to prevent flicker
  const navigate = useNavigate();
  const { signInWithPassword, signUp, fetchProfile, user, profile, logout } = useAuth();

  // Shared States
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isOtpMode, setIsOtpMode] = useState(false);
  const [otp, setOtp] = useState("");

  // Register Specific States
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [ncsId, setNcsId] = useState("");
  const [idProof, setIdProof] = useState<File | null>(null);

  // Redirect if already authenticated - WITH HANDSHAKE PROTECTION
  useEffect(() => {
    if (user && profile && !isOtpMode && !isHandshaking) {
      console.log("[LOGIN] Secure session detected, promotion authorized...");
      const targetRoute = profile.is_admin ? "/admin" : "/dashboard";
      navigate(targetRoute, { replace: true });
    }
  }, [user, profile, navigate, isOtpMode, isHandshaking]);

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
    setIsHandshaking(true); // Lock the redirect
    const toastId = toast.loading("Validating primary credentials...");

    try {
      // ─── STAGE 1: CREDENTIAL CHALLENGE ───────────────────────────
      const { error: authError, data: authData } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;
      if (!authData?.user) throw new Error("Authentication failed.");

      const currentProfile = await fetchProfile(authData.user.id);
      
      if (!currentProfile) {
        toast.error("Account Not Found", { id: toastId });
        await logout();
        setIsHandshaking(false);
        return;
      }

      // Check Status
      if (currentProfile.status !== 'active') {
         const statuses: Record<string, string> = {
           'pending': 'Clearance Pending: Verification required.',
           'declined': 'Access Denied: Registration rejected.',
           'blocked': 'Identity Blacklisted: Violation detected.'
         };
         toast.error(statuses[currentProfile.status] || "Account Restricted.", { id: toastId });
         await logout();
         setIsHandshaking(false);
         return;
      }

      // ─── STAGE 2: HARDWARE BINDING (L1, L2, L3 ONLY) ─────────────
      if (!currentProfile.is_admin) {
        toast.loading("Verifying hardware node signatures...", { id: toastId });
        const deviceId = await getHardwareId();
        
        const res = await fetch('/api/auth/pre-login-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, deviceId })
        });

        const checkData = await res.json();
        if (!res.ok || checkData.error) {
          if (checkData.error?.includes('NODE_MISMATCH')) {
             throw new Error('NODE_MISMATCH');
          }
          throw new Error(checkData.message || "Hardware handshake failure.");
        }
      }

      // ─── STAGE 3: OTP DISPATCH (MANDATORY FOR ALL) ───────────────
      // Log out of the temporary session to force OTP-only establishment
      await supabase.auth.signOut({ scope: 'local' });
      
      const toastId2 = toast.loading("Challenge issued. Check email terminal.", { id: toastId });
      
      const otpRes = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });

      const otpData = await otpRes.json();
      if (!otpRes.ok || otpData.error) throw new Error(otpData.error || "OTP Dispatch Failed");

      setIsOtpMode(true);
      toast.success("Identity Challenged. Awaiting 6-digit code.", { id: toastId2 });
    } catch (error: any) {
      if (error?.message === 'NODE_MISMATCH') {
         toast.error("HARDWARE VIOLATION", { 
           id: toastId, 
           description: "Unauthorized Node. Submit unbinding request.",
           action: {
             label: "Request Unbinding",
             onClick: async () => {
                const subToast = toast.loading("TRANSMITTING REQUEST...");
                try {
                   const res = await fetch('/api/admin/unbinding/request', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email })
                   });
                   const d = await res.json();
                   if (d.error) throw new Error(d.error);
                   toast.success("REQUEST SENT", { id: subToast });
                } catch (e: any) {
                   toast.error(`FAILED: ${e.message}`, { id: subToast });
                }
             }
           }
         });
      } else {
         toast.error(error?.message || "Protocol Error", { id: toastId });
      }
      setIsHandshaking(false);
      await logout();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) return toast.error("Enter 6-digit security code.");
    
    setIsProcessing(true);
    const toastId = toast.loading("Finalizing handshake...");

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'magiclink'
      });

      if (error) throw error;
      if (!data.user) throw new Error("Verification failed: Identity mismatch.");

      toast.success("Mainframe Connected.", { id: toastId });
      setIsHandshaking(false); // Release the redirect lock
      
      const { data: { user: verifiedUser } } = await supabase.auth.getUser();
      if (verifiedUser) {
        const uProfile = await fetchProfile(verifiedUser.id);
        navigate(uProfile?.is_admin ? "/admin" : "/dashboard", { replace: true });
      } else {
        window.location.reload();
      }
    } catch (error: any) {
      toast.error(error?.message || "Invalid OTP", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRegisterSubmit = async () => {
    setIsProcessing(true);
    const toastId = toast.loading("Transmitting registration...");
    try {
      if (role === 'student' && !ncsId) throw new Error("NCS ID Required");
      if (!idProof) throw new Error("ID Proof Required");

      const fileExt = idProof.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
      const filePath = `id-proofs/${fileName}`;

      const { error: uploadError } = await supabase.storage.from('id-proof-dossiers').upload(filePath, idProof);
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('id-proof-dossiers').getPublicUrl(filePath);
      
      const { error } = await signUp(email, password, fullName, phone, role, ncsId, publicUrl);
      if (error) throw error;

      toast.success("Identity Logged. Awaiting clearance.", { id: toastId });
      setStep(5);
    } catch (error: any) {
      toast.error(error?.message || "Failed", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const nextStep = () => {
    if (step === 1 && (!fullName || !email || !phone)) return toast.error("Complete mandatory fields.");
    if (step === 1 && role !== 'student') { setStep(3); return; }
    if (step === 2 && role === 'student' && !ncsId) return toast.error("NCS ID Required.");
    if (step === 3 && password.length < 6) return toast.error("6+ characters required.");
    setStep(prev => prev + 1);
  };

  const prevStep = () => {
    if (step === 3 && role !== 'student') { setStep(1); return; }
    setStep(prev => prev - 1);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden perspective-1000 bg-[#050505]" onMouseMove={handleMouseMove} >
      <div className="absolute inset-0 z-0">
         <GlobalBackground />
      </div>

      <motion.div style={{ rotateX, rotateY, transformStyle: "preserve-3d" }} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="w-full max-w-[450px] relative z-10" >
        <motion.div className="flex flex-col items-center mb-8 text-center" style={{ transform: "translateZ(50px)" }} >
          <div className="bg-black/40 border border-white/5 p-4 rounded-[2.5rem] mb-4 shadow-2xl backdrop-blur-3xl group transition-all hover:border-primary/20">
            <img src={logo} alt="Cyber Chitragupta" className="w-20 h-20 object-contain group-hover:scale-110 transition-transform duration-500" />
          </div>
          <h1 className="text-[20px] font-black tracking-[0.4em] text-white uppercase drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">CYBER CHITRAGUPTA</h1>
          <p className="text-[9px] text-white/40 mt-2 font-black tracking-[0.3em] uppercase opacity-70">
            {mode === "login" ? "Secure Login" : "New Account Registration"}
          </p>
        </motion.div>

        <motion.div className="glass-panel rounded-[3rem] p-8 shadow-[0_40px_100px_rgba(0,0,0,0.9)] border border-white/5 relative bg-[#0a0a0a]/60 backdrop-blur-2xl" style={{ transform: "translateZ(30px)" }} >
          <AnimatePresence mode="wait">
            {mode === "login" ? (
              <motion.div key="login" initial="hidden" animate="visible" exit="exit" className="space-y-6" >
                {!isOtpMode ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@mainframe.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required autoComplete="email" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Access Passcode</label>
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-12 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required autoComplete="current-password" />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white" >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                      {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Sign In"}
                    </motion.button>
                  </form>
                ) : (
                  <form onSubmit={handleOtpSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Verification Vector</label>
                      <div className="relative group">
                        <Shield className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary animate-pulse" />
                        <input type="text" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="0 0 0 0 0 0" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-center text-xl font-black text-primary tracking-[0.5em] placeholder:text-muted-foreground/20 outline-none border border-primary/20 focus:border-primary/50 transition-all font-mono" required autoFocus />
                      </div>
                    </div>
                    <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)]" >
                      {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Identity"}
                    </motion.button>
                    <button type="button" onClick={() => { setIsOtpMode(false); setIsHandshaking(false); }} className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                      Abort Handshake
                    </button>
                  </form>
                )}

                <div className="flex items-center justify-between pt-4">
                  <button onClick={() => setMode("register")} className="text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                    Create New Account
                  </button>
                  <div className="w-1 h-1 rounded-full bg-white/10" />
                  <button className="text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                    Forgot Passcode
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="register" initial="hidden" animate="visible" exit="exit" className="space-y-6" >
                <div className="flex items-center gap-2 mb-6">
                  {[1, 2, 3, 4].map((s) => (
                    <div key={s} className={`h-1 flex-1 rounded-full transition-all duration-500 ${step >= s ? "bg-primary" : "bg-white/10"}`} />
                  ))}
                </div>

                {step === 1 && (
                  <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4" >
                    <div className="space-y-2">
                       <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Full Identity Name</label>
                       <div className="relative group">
                         <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                         <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Subject Name" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                       <div className="relative group">
                         <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                         <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@node.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Phone Vector</label>
                       <div className="relative group">
                         <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                         <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 XXXXX XXXXX" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                       </div>
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                   <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4" >
                     <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Clearance Level</label>
                     <div className="grid grid-cols-2 gap-3">
                        {[
                          { id: 'student', label: 'Member', icon: GraduationCap },
                          { id: 'law_enforcement', label: 'Specialist', icon: Shield },
                          { id: 'digital_forensic', label: 'Forensic', icon: Briefcase }
                        ].map((r) => (
                          <button key={r.id} onClick={() => setRole(r.id as UserRole)} className={`p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 group ${role === r.id ? "bg-primary/10 border-primary text-primary" : "bg-black/40 border-white/5 text-muted-foreground hover:border-white/10"}`} >
                            <r.icon className={`w-5 h-5 ${role === r.id ? "text-primary" : "text-muted-foreground group-hover:text-white"}`} />
                            <span className="text-[8px] font-black uppercase tracking-widest">{r.label}</span>
                          </button>
                        ))}
                     </div>
                     {role === 'student' && (
                        <div className="space-y-2 mt-4">
                           <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">NCS ID Number</label>
                           <input type="text" value={ncsId} onChange={(e) => setNcsId(e.target.value)} placeholder="NCS-IDENT-0000" className="w-full bg-black/60 rounded-2xl px-4 py-4 text-xs text-white outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                        </div>
                     )}
                   </motion.div>
                )}

                {step === 3 && (
                  <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4" >
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Identification Dossier</label>
                    <div className={`w-full bg-black/60 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-8 gap-3 ${idProof ? "border-primary/40 bg-primary/5" : "border-white/5 hover:border-white/10"}`}>
                       <Upload className={`w-8 h-8 ${idProof ? "text-primary" : "text-muted-foreground"}`} />
                       <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest text-center">
                         {idProof ? idProof.name : "Upload Government ID"}
                       </p>
                       <input type="file" onChange={(e) => setIdProof(e.target.files?.[0] || null)} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </div>
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Security Passcode</label>
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl px-4 py-4 text-xs text-white outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                  </motion.div>
                )}

                {step === 4 && (
                   <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center justify-center py-8 text-center" >
                     <CheckCircle2 className="w-14 h-14 text-primary mb-6" />
                     <h3 className="text-xl font-black text-white uppercase tracking-tight mb-2">Finalize?</h3>
                     <p className="text-[10px] text-muted-foreground uppercase tracking-widest leading-relaxed">Identity ready for transmission.</p>
                   </motion.div>
                )}

                {step === 5 && (
                  <div className="flex flex-col items-center justify-center py-12 text-center" >
                    <RefreshCcw className="w-12 h-12 text-primary animate-spin mb-6" />
                    <h3 className="text-xl font-black text-white uppercase tracking-tight mb-2">Awaiting Authorization</h3>
                    <p className="text-[11px] text-muted-foreground font-black uppercase tracking-widest leading-relaxed">Identity Transmitted. Clearance pending node administrator review.</p>
                    <button onClick={() => setMode("login")} className="mt-8 px-6 py-3 bg-white/5 rounded-xl text-[10px] font-black uppercase tracking-widest text-white transition-all">Back to Mainframe</button>
                  </div>
                )}

                {step < 5 && (
                  <div className="flex gap-4 pt-4">
                    <button onClick={prevStep} className="flex-1 bg-white/5 text-white py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2" ><ArrowLeft size={16}/> BACK</button>
                    <button onClick={step === 4 ? handleRegisterSubmit : nextStep} className="flex-[2] bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2" >
                      {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : step === 4 ? "Finalize" : "Progress"}
                      {step < 4 && <ArrowRight size={16}/>}
                    </button>
                  </div>
                )}
                
                {step === 1 && (
                   <button onClick={() => setMode("login")} className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em] pt-4" >Cancel Registration</button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
        
        <div className="mt-8 text-center opacity-30">
          <p className="text-[8px] font-black text-white uppercase tracking-[0.5em]">Central Intelligence Command &copy; 2026</p>
          <p className="text-[7px] text-white/50 mt-1 font-bold">Node Hardware ID: node_xxxx_xxxx_alpha</p>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;