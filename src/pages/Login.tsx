import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, RefreshCcw, User, Phone, Briefcase, GraduationCap, Shield, Upload, CheckCircle2, ArrowRight, ArrowLeft } from "lucide-react";
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from "framer-motion";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import logo from "@/assets/logo.png";

type AuthMode = "login" | "register";

const Login = () => {
  const [mode, setMode] = useState<AuthMode>("login");
  const [step, setStep] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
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

  // Redirect if already authenticated
  useEffect(() => {
    if (user && profile && !isOtpMode) {
      console.log("[LOGIN] Secure session detected, promotion authorized...");
      const targetRoute = profile.is_admin ? "/admin" : "/dashboard";
      navigate(targetRoute, { replace: true });
    }
  }, [user, profile, navigate, isOtpMode]);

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
      const { error: authError, user } = await signInWithPassword(email, password);
      if (authError) throw authError;
      if (!user) throw new Error("Authentication failed.");

      const currentProfile = await fetchProfile(user.id);
      
      if (!currentProfile) {
        toast.error("Account Not Found", { id: toastId, description: "Your identity has been purged from the matrix." });
        await logout();
        return;
      }

      if (currentProfile.status === 'pending') {
        toast.error("Clearance Pending", { id: toastId, description: "Your identity is still being verified by Central Command." });
        await logout();
        return;
      }

      if (currentProfile.status === 'declined') {
        toast.error("Access Denied", { id: toastId, description: "Your registration has been rejected by the Administration." });
        await logout();
        return;
      }

      if (currentProfile.status === 'blocked') {
        toast.error("Identity Blacklisted", { id: toastId, description: "Your access has been terminated due to a security violation." });
        await logout();
        return;
      }

      // ─── STAGE 2: ACCESS VECTOR VALIDATION ───────────────────────────
      // If Admin, skip MAC check but proceed to OTP
      // If Level user, MAC check was already done inside fetchProfile (it throws if mismatch)
      
      const toastId2 = toast.loading("Generating Secure OTP Matrix...", { id: toastId });
      
      const { error: otpError } = await supabase.auth.signInWithOtp({ 
        email,
        options: { shouldCreateUser: false }
      });

      if (otpError) throw otpError;

      toast.success("Identity Verified. Check your email for OTP.", { id: toastId2 });
      setIsOtpMode(true);
    } catch (error: any) {
      if (error?.message?.includes('NODE_MISMATCH') || error?.message?.includes('HARDWARE_BLOCKED')) {
         toast.error("HARDWARE PROTOCOL VIOLATION", { 
           id: toastId, 
           description: "Unauthorized Node. Please contact Admin for Hardware Unbinding: admin@chitragupta.in",
           duration: 10000,
           action: {
             label: "Contact Matrix",
             onClick: () => window.location.href = "mailto:admin@chitragupta.in?subject=Hardware Unbinding Request"
           }
         });
         await logout(); 
      } else if (error?.message?.includes('Invalid login credentials')) {
         toast.error("Account Not Found", { 
           id: toastId,
           description: "The identity you provided is not recognized by the central matrix. Please register if you are a new unit."
         });
      } else {
         toast.error(error?.message || "Invalid Matrix Credentials.", { id: toastId });
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) return toast.error("Enter 6-digit security code.");
    
    setIsProcessing(true);
    const toastId = toast.loading("Verifying Identity Matrix...");

    try {
      console.log("[OTP] Initiating Handshake for Vector:", email);
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'email'
      });

      if (error) {
        console.error("[OTP] Handshake Failed:", error.message);
        throw error;
      }
      
      if (!data.user) throw new Error("Matrix handshake failure.");

      console.log("[OTP] Matrix Handshake Success. Promoting identity...");
      const currentProfile = await fetchProfile(data.user.id);
      toast.success("Access Granted. Welcome back, Agent.", { id: toastId });
      
      const targetRoute = currentProfile?.is_admin ? "/admin" : "/dashboard";
      navigate(targetRoute, { replace: true });
    } catch (error: any) {
      console.error("[OTP] Final Fault:", error);
      toast.error(error?.message || "Invalid OTP Code.", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRegisterSubmit = async () => {
    setIsProcessing(true);
    const toastId = toast.loading("Establishing new identity...");

    try {
      if (role === 'student' && !ncsId) throw new Error("NCS ID is mandatory for member clearance.");
      if (!idProof) throw new Error("Identification document is required for verification.");

      // 1. UPLOAD INTELLIGENCE DOSSIER (ID PROOF)
      const fileExt = idProof.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
      const filePath = `id-proofs/${fileName}`;

      const { error: uploadError, data } = await supabase.storage
        .from('id-proof-dossiers')
        .upload(filePath, idProof);

      if (uploadError) throw new Error(`Dossier Upload Failed: ${uploadError.message}`);

      // 2. GET PUBLIC URL
      const { data: { publicUrl } } = supabase.storage
        .from('id-proof-dossiers')
        .getPublicUrl(filePath);
      
      // 3. COMPLETE REGISTRATION WITH DOSSIER URL
      const { error, user } = await signUp(email, password, fullName, phone, role, ncsId, publicUrl);
      if (error) throw error;

      toast.success("Registration synchronized. Awaiting Admin Approval.", { id: toastId });
      setStep(5); // Success step
    } catch (error: any) {
      toast.error(error?.message || "Registration failed.", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const nextStep = () => {
    if (step === 1 && (!fullName || !email || !phone)) return toast.error("Complete mandatory identity fields.");
    
    // Auto-skip Step 2 (NCS Validation) for non-member roles
    if (step === 1 && role !== 'student') {
      setStep(3);
      return;
    }

    if (step === 2 && role === 'student' && !ncsId) return toast.error("NCS ID mandatory for member authorization.");
    if (step === 3 && password.length < 6) return toast.error("Passcode must be at least 6 characters.");
    setStep(prev => prev + 1);
  };

  const prevStep = () => {
    // Correctly handle auto-skip on backward navigation
    if (step === 3 && role !== 'student') {
      setStep(1);
      return;
    }
    setStep(prev => prev - 1);
  };

  const containerVariants = {
    hidden: { opacity: 0, x: 20 },
    visible: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden perspective-1000 bg-[#050505]" onMouseMove={handleMouseMove} >
      {/* Background FX */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-[radial-gradient(circle_at_center,rgba(182,230,206,0.03)_0%,transparent_70%)]" />
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150" />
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
              <motion.div key="login" variants={containerVariants} initial="hidden" animate="visible" exit="exit" className="space-y-6" >
                {!isOtpMode ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@mainframe.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Access Passcode</label>
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-12 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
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
                    <div className="text-center space-y-2">
                       <Shield className="w-10 h-10 text-primary mx-auto opacity-40 mb-2" />
                       <h3 className="text-[14px] font-black text-white uppercase tracking-widest">Multi-Factor Authenticator</h3>
                       <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">A 6-digit access code has been dispatched to your email vector.</p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-center block text-muted-foreground uppercase">Enter Intelligence OTP</label>
                      <input 
                        type="text" 
                        value={otp} 
                        onChange={(e) => setOtp(e.target.value)} 
                        placeholder="XXXXXX" 
                        maxLength={6}
                        className="w-full bg-black/60 rounded-3xl py-6 text-2xl text-center text-primary font-black border border-white/10 focus:border-primary/60 outline-none transition-all tracking-[0.4em] shadow-inner" 
                        required 
                        autoFocus
                      />
                    </div>
                    <div className="space-y-3">
                      <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)]" >
                        {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Handshake"}
                      </motion.button>
                      <button type="button" onClick={() => { setIsOtpMode(false); setOtp(""); }} className="w-full py-2 text-[8px] font-black text-white/20 uppercase tracking-[0.3em] hover:text-white transition-colors">Abort & Return</button>
                    </div>
                  </form>
                )}
                <div className="pt-4 text-center">
                  <button onClick={() => setMode("register")} className="text-[10px] font-black text-white/40 uppercase tracking-widest hover:text-primary transition-colors border-b border-white/5 pb-1">Create New Account</button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="register" variants={containerVariants} initial="hidden" animate="visible" exit="exit" className="space-y-6" >
                {step < 5 && (
                  <div className="flex gap-1.5 mb-8">
                    {[1, 2, 3, 4].map((s) => (
                      <div key={s} className={`h-1 flex-1 rounded-full transition-all duration-500 ${step >= s ? "bg-primary shadow-[0_0_10px_rgba(182,230,206,0.5)]" : "bg-white/5"}`} />
                    ))}
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {step === 1 && (
                    <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Full Identity Name</label>
                          <div className="relative group">
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary" />
                            <input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Subject Name" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white border border-white/5 focus:border-primary/40 transition-all" />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                          <div className="relative group">
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary" />
                            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="mail@node.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white border border-white/5 focus:border-primary/40 transition-all font-mono" />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Phone Vector</label>
                          <div className="relative group">
                            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary" />
                            <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 XXXXX XXXXX" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white border border-white/5 focus:border-primary/40 transition-all font-mono" />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Operational Role</label>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'student', label: 'NCS MEMBER', icon: GraduationCap },
                              { id: 'law_enforcement', label: 'LAW ENFORCEMENT', icon: Shield },
                              { id: 'digital_forensic', label: 'DIGITAL FORENSICS', icon: Briefcase }
                            ].map(r => (
                              <button key={r.id} onClick={() => setRole(r.id as UserRole)} className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all ${role === r.id ? "bg-primary/20 border-primary shadow-[0_0_15px_rgba(182,230,206,0.1)]" : "bg-black/40 border-white/5 text-muted-foreground hover:bg-black/60"}`}>
                                <r.icon className={`w-4 h-4 ${role === r.id ? "text-primary" : "text-muted-foreground"}`} />
                                <span className="text-[8px] font-black uppercase tracking-widest">{r.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button onClick={nextStep} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2 hover:brightness-110 transition-all">
                        Continue <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  )}

                  {step === 2 && (
                    <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                      {role === 'student' ? (
                        <div className="space-y-4">
                          <div className="text-center space-y-2 mb-4">
                            <GraduationCap className="w-12 h-12 text-primary mx-auto opacity-40" />
                            <h3 className="text-[12px] font-black text-white uppercase tracking-widest">NCS Institutional Validation</h3>
                            <p className="text-[9px] text-muted-foreground uppercase leading-relaxed font-bold tracking-tighter">Enter your unique NCS Identification ID to proceed with member clearance.</p>
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">NCS Identification ID</label>
                            <div className="relative group">
                              <Shield className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary" />
                              <input value={ncsId} onChange={e => setNcsId(e.target.value)} placeholder="NCS-OSINT-XXXXX" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-5 text-sm text-white border border-white/10 focus:border-primary/40 transition-all font-mono text-center tracking-widest shadow-inner shadow-primary/5" />
                            </div>
                            <p className="text-[8px] text-primary/40 font-black uppercase tracking-widest text-center mt-2 animate-pulse">Required for NCS Clearance</p>
                          </div>
                        </div>
                      ) : (
                        <div className="py-10 text-center bg-black/20 rounded-3xl border border-white/5 border-dashed">
                          <CheckCircle2 className="w-8 h-8 text-primary/40 mx-auto mb-3" />
                          <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest italic">Standard clearance detected.<br/>No institutional ID required.</p>
                        </div>
                      )}
                      <div className="flex gap-3 pt-4">
                        <button onClick={prevStep} className="flex-1 bg-black/40 text-muted-foreground py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest border border-white/5 hover:text-white transition-all flex items-center justify-center gap-2"><ArrowLeft className="w-3.5 h-3.5" /> Back</button>
                        <button onClick={nextStep} className="flex-[2] bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2 hover:brightness-110">Continue <ArrowRight className="w-3.5 h-3.5" /></button>
                      </div>
                    </motion.div>
                  )}

                  {step === 3 && (
                    <motion.div key="step3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Establish Access Passcode</label>
                          <div className="relative group">
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Choose Password" className="w-full bg-black/60 rounded-2xl pl-12 pr-12 py-4 text-xs text-white border border-white/5 focus:border-primary/40 transition-all font-mono" />
                            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white" >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <div className="bg-primary/5 border border-primary/10 rounded-2xl p-4 flex gap-3 items-start">
                          <Shield className="w-4 h-4 text-primary mt-0.5" />
                          <p className="text-[9px] text-primary/70 font-bold leading-relaxed uppercase tracking-widest">
                            Your passcode is the master key for all intelligence nodes. Use at least 6 characters with distinct patterns.
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <button onClick={prevStep} className="flex-1 bg-black/40 text-muted-foreground py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest border border-white/5 hover:text-white transition-all flex items-center justify-center gap-2"><ArrowLeft className="w-3.5 h-3.5" /> Back</button>
                        <button onClick={nextStep} className="flex-[2] bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2 hover:brightness-110">Continue <ArrowRight className="w-3.5 h-3.5" /></button>
                      </div>
                    </motion.div>
                  )}

                  {step === 4 && (
                    <motion.div key="step4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6 text-center">
                      <div className="space-y-4">
                        <div className="w-20 h-20 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-2">
                           <Upload className="w-8 h-8 text-primary animate-bounce" />
                        </div>
                        <h3 className="text-[12px] font-black text-white uppercase tracking-widest">Dossier Verification</h3>
                        <p className="text-[9px] text-muted-foreground uppercase leading-relaxed font-bold tracking-tighter max-w-[280px] mx-auto">Upload an identification document (Aadhaar, Voter ID, or Institutional Card) for admin authentication.</p>
                      </div>

                      <div className="relative group cursor-pointer" onClick={() => document.getElementById('id-upload')?.click()}>
                         <div className="w-full bg-black/40 border-2 border-dashed border-white/10 rounded-[2rem] py-10 transition-all hover:border-primary/40 group-hover:bg-primary/5">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest group-hover:text-primary">
                              {idProof ? idProof.name : "Select Identification File"}
                            </p>
                         </div>
                         <input id="id-upload" type="file" className="hidden" onChange={e => setIdProof(e.target.files?.[0] || null)} />
                      </div>

                      <div className="flex gap-3">
                        <button onClick={prevStep} className="flex-1 bg-black/40 text-muted-foreground py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest border border-white/5 hover:text-white transition-all flex items-center justify-center gap-2"><ArrowLeft className="w-3.5 h-3.5" /> Back</button>
                        <button onClick={handleRegisterSubmit} disabled={isProcessing} className="flex-[2] bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2 hover:brightness-110">
                          {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Complete Registration"}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {step === 5 && (
                    <motion.div key="step5" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="py-8 text-center space-y-8">
                       <div className="relative inline-block">
                          <div className="w-24 h-24 rounded-full bg-primary/10 border-2 border-primary/40 flex items-center justify-center mx-auto shadow-[0_0_50px_rgba(182,230,206,0.1)]">
                             <CheckCircle2 className="w-12 h-12 text-primary" />
                          </div>
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: 'spring' }} className="absolute -top-2 -right-2 bg-success text-[10px] font-black text-black px-2 py-1 rounded-full uppercase">Verified</motion.div>
                       </div>
                       <div className="space-y-4">
                          <h2 className="text-xl font-black text-white uppercase tracking-[0.2em] drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]">Registration Complete</h2>
                          <div className="max-w-[300px] mx-auto p-4 bg-primary/5 border border-primary/20 rounded-2xl">
                             <p className="text-[10px] text-primary/80 font-black leading-relaxed uppercase tracking-widest">
                               Account created successfully. Awaiting Admin Approval for system access.
                             </p>
                          </div>
                       </div>
                       <button onClick={() => { setMode("login"); setStep(1); }} className="w-full bg-white/5 border border-white/10 text-white/60 py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:bg-white/10 hover:text-white transition-all">
                          Return to Login
                       </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {step < 5 && (
                  <div className="pt-4 text-center">
                    <button onClick={() => { setMode("login"); setStep(1); }} className="text-[9px] font-black text-white/30 uppercase tracking-[0.2em] hover:text-white transition-all">Cancel Registration</button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="text-center text-[9px] text-muted-foreground font-black uppercase tracking-[0.4em] mt-8 opacity-40" >
          Protected by Layer 3 Encryption Matrix
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Login;