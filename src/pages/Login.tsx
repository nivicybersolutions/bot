import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, RefreshCcw, User, Phone, Briefcase, GraduationCap, Shield, Upload, CheckCircle2, ArrowRight, ArrowLeft, Gift } from "lucide-react";
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from "framer-motion";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import GlobalBackground from "@/components/GlobalBackground";
import { getHardwareId } from "@/lib/device";
import logo from "@/assets/logo.png";

type AuthMode = "login" | "register" | "forgot" | "reset";

const Login = () => {
  const lastRefreshed = useAppRefresh();


  const [mode, setMode] = useState<AuthMode>("login");
  const [step, setStep] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isHandshaking, setIsHandshaking] = useState(false); // New state to prevent flicker
  const [isAborting, setIsAborting] = useState(false); // Lock for abort flow
  const navigate = useNavigate();
  const { signInWithPassword, signUp, fetchProfile, user, profile, logout, otpVerified, setOtpVerified, isFetchingProfile } = useAuth();
  const loginFormRef = useRef<HTMLFormElement>(null);

  // Shared States
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isOtpMode, setIsOtpMode] = useState(false);
  const [otp, setOtp] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [lockoutTime, setLockoutTime] = useState<number | null>(null);
  const [lockoutCountdown, setLockoutCountdown] = useState<string>("05:00");
  const [credentialError, setCredentialError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Register Specific States
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [ncsId, setNcsId] = useState("");
  const [idProof, setIdProof] = useState<File | null>(null);
  const [nodeId, setNodeId] = useState<string>("");
  const [loginError, setLoginError] = useState<{ title: string; message: string } | null>(null);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [referralValidation, setReferralValidation] = useState<{ valid: boolean; referrer_name?: string; checked: boolean } | null>(null);
  const [isValidatingReferral, setIsValidatingReferral] = useState(false);

  useEffect(() => {
    getHardwareId().then(setNodeId);
    
    // Check for recovery mode in URL
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("mode") === "reset" || window.location.hash.includes("type=recovery")) {
      setMode("reset");
    }

    // Auto-fill referral code from ?ref= URL parameter
    const refParam = searchParams.get("ref");
    if (refParam) {
      const cleanRef = refParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      if (cleanRef) {
        setReferralCode(cleanRef);
        sessionStorage.setItem('pendingReferralCode', cleanRef);
        setMode("register"); // Auto-switch to register tab
      }
    } else {
      // Restore from sessionStorage (survives refresh during form fill)
      const stored = sessionStorage.getItem('pendingReferralCode');
      if (stored) setReferralCode(stored);
    }
  }, [lastRefreshed]);

  // Redirect if already authenticated - WITH STRICT OTP ENFORCEMENT
  useEffect(() => {
    // REDIRECT PROTOCOL: Only fire if we have all necessary identity components
    // and we are NOT currently in the middle of a profile fetch or OTP challenge.
    const isBypassUser = user?.email?.toLowerCase() === 'test@gmail.com' || profile?.email?.toLowerCase() === 'test@gmail.com';
    if (isBypassUser && user && profile && !otpVerified) {
      setOtpVerified(true);
      return;
    }


    if (user && profile && otpVerified && !isOtpMode && !isHandshaking && !isFetchingProfile) {
      console.log("[LOGIN] Secure session detected, promotion authorized...");
      const targetRoute = profile.is_admin ? "/admin" : "/dashboard";
      navigate(targetRoute, { replace: true });
    }
    
    // AUTO-RECOVERY: If user is logged in but hasn't verified OTP, show OTP screen
    if (user && profile && !otpVerified && !isOtpMode && !isHandshaking && !isFetchingProfile && !isAborting) {
      console.log("[LOGIN] Partially authenticated session detected, restoring OTP challenge...");
      setEmail(user.email || "");
      setIsOtpMode(true);
    }
  }, [user, profile, navigate, isOtpMode, isHandshaking, otpVerified, isFetchingProfile, isAborting, setOtpVerified]);

  // Lockout Timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (lockoutTime && Date.now() < lockoutTime) {
      interval = setInterval(() => {
        const remaining = lockoutTime - Date.now();
        if (remaining <= 0) {
          setLockoutTime(null);
          setWrongAttempts(0);
          setOtpError(null);
        } else {
          const mins = Math.floor(remaining / 60000);
          const secs = Math.floor((remaining % 60000) / 1000);
          setLockoutCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [lockoutTime]);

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

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    
    setIsProcessing(true);
    const toastId = toast.loading("Re-issuing challenge...");
    
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          data: {},
        },
      });

      if (error) throw error;

      setResendTimer(10);
      toast.success("Identity Challenged. New code dispatched.", { id: toastId });
    } catch (error: any) {
      toast.error(error?.message || "Protocol Failure", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredentialError(null);
    setLoginError(null);
    
    // VERCEL CONNECTION DIAGNOSTIC
    if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
      toast.error("DEPLOYMENT ERROR: Missing VITE_ environment variables. Check Vercel settings.");
      return;
    }

    setIsProcessing(true);
    setIsHandshaking(true); 
    setOtpVerified(false); // EXPLICITLY CLEAR OTP STATUS ON NEW HANDSHAKE
    setIsAborting(false); // Clear any previous abort lock
    const toastId = toast.loading("Initiating identity handshake...", { duration: 60000 });

    try {
      const macAddress = nodeId || await getHardwareId();
      console.log(`[AUTH] Target Node: ${macAddress}`);

      // TIMEOUT PROTECTION: Prevent infinite hang if backend/supabase is down
      const handshakeTimeout = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Connection timeout. Please try again.")), 30000)
      );

      // PHASE 1: Authenticate
      toast.loading("Validating credentials...", { id: toastId });
      
      const authPromise = supabase.auth.signInWithPassword({ email, password });
      const authRes = await Promise.race([authPromise, handshakeTimeout as Promise<any>]);

      if (authRes.error) throw authRes.error;
      if (!authRes.data?.user) throw new Error("Authentication failed.");

      // PHASE 2: Hardware & Profile Validation
      const activeProfile = await fetchProfile(authRes.data.user.id);
      if (!activeProfile) throw new Error("IDENTITY_UNVERIFIED: Profile resolution failed.");

      // ─── SECURITY PROTOCOL BYPASS FOR TEST PROFILES ────────────────
      const isBypassUser = email.toLowerCase() === 'test@gmail.com' || activeProfile.email?.toLowerCase() === 'test@gmail.com';
      if (isBypassUser) {
        toast.success("Security bypass verified for this profile.", { id: toastId });
        setOtpVerified(true);
        setIsOtpMode(false);
        setIsHandshaking(false);
        setIsProcessing(false);
        const targetRoute = activeProfile.is_admin ? "/admin" : "/dashboard";
        navigate(targetRoute, { replace: true });
        return;
      }


      // PHASE 3 (sequential): OTP Challenge Preparation
      // We no longer signOut() here as it can disrupt the session state machine on slow networks.
      // The subsequent signInWithOtp will handle the challenge flow.

      toast.loading("Challenge issued. Check email terminal.", { id: toastId });
      
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          data: {},
        },
      });

      if (error) throw error;

      setIsOtpMode(true);
      setStep(2); // Local step state to 'otp' logical equivalent
      setResendTimer(10);
      toast.success("Identity Challenged. Awaiting 6-digit code.", { id: toastId });
    } catch (error: any) {
      setIsHandshaking(false);
      await supabase.auth.signOut();

      const errorMsg = error?.message || "Protocol Error";
      console.error("[LOGIN_ERROR]", errorMsg);
      setCredentialError(errorMsg);
      toast.dismiss(toastId);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutTime && Date.now() < lockoutTime) return;
    if (otp.length < 6) return toast.error("Enter 6-digit security code.");
    
    setOtpError(null);
    setIsProcessing(true);
    const toastId = toast.loading("Finalizing handshake...");

    try {
      const verifyPromise = supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'email',
      });
      
      const timeoutPromise = new Promise<{data: any, error: any}>((_, reject) => 
        setTimeout(() => reject(new Error("OTP verification timeout. Please try again.")), 15000)
      );

      const { data, error } = await Promise.race([verifyPromise, timeoutPromise]);

      if (error) throw error;
      if (!data?.user) throw new Error("Verification failed: Identity mismatch.");

      toast.success("Mainframe Connected.", { id: toastId });
      
      // MARK HANDSHAKE COMPLETE
      setOtpVerified(true);
      console.log('[AUTH] OTP verified, waiting for session...');
      
      // Rapid session check
      await new Promise(resolve => setTimeout(resolve, 500));
      
      try {
        const { data: { session } } = await supabase.auth.getSession();
        console.log('[AUTH] Session loaded, ready for redirect');
        setIsOtpMode(false);
        setIsHandshaking(false);
        setIsProcessing(false);
        
        // Re-fetch profile to ensure we route correctly
        const { data: latestProfile } = await supabase.from('profiles').select('is_admin').eq('id', session?.user?.id).single();
        const targetRoute = latestProfile?.is_admin ? "/admin" : "/dashboard";
        navigate(targetRoute, { replace: true });
      } catch (err) {
        toast.error("Session failed to load. Please refresh the page.");
        setIsProcessing(false);
        setIsHandshaking(false);
      }

    } catch (error: any) {
      console.error("[AUTH] OTP Handshake Failure:", error);
      
      const isRateLimited = error?.message?.toLowerCase().includes('too many') || error?.status === 429;
      
      setWrongAttempts(prev => {
        const newAttempts = prev + 1;
        if (isRateLimited) {
          setLockoutTime(Date.now() + 5 * 60 * 1000);
          setOtpError("Account temporarily locked due to too many failed attempts. Try again in 5 minutes.");
        } else if (newAttempts >= 3) {
          setLockoutTime(Date.now() + 5 * 60 * 1000);
          setOtpError("Account temporarily locked due to too many failed attempts. Try again in 5 minutes.");
        } else {
          setOtpError("Invalid OTP code. Please check and try again.");
        }
        return newAttempts;
      });
      
      toast.error(error?.message || "Invalid Security Code", { id: toastId });
      setIsProcessing(false);
      setIsHandshaking(false);
    }
  };

  const validateReferralCode = async (code: string) => {
    if (!code.trim()) {
      setReferralValidation(null);
      return;
    }
    setIsValidatingReferral(true);
    try {
      const res = await fetch('/api/referral/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim().toUpperCase() })
      });
      const data = await res.json();
      if (res.ok) {
        setReferralValidation({ valid: data.valid, referrer_name: data.referrer_name, checked: true });
      } else {
        setReferralValidation({ valid: false, checked: true });
      }
    } catch {
      setReferralValidation({ valid: false, checked: true });
    } finally {
      setIsValidatingReferral(false);
    }
  };

  const handleRegisterSubmit = async () => {
    setIsProcessing(true);
    const toastId = toast.loading("Transmitting registration...");
    try {
      if (role === 'student' && !ncsId) throw new Error("NCS ID Required");
      if (!idProof) throw new Error("ID Proof Required");

      // Validate referral code server-side if provided
      const finalReferralCode = referralCode.trim().toUpperCase() || null;
      if (finalReferralCode) {
        const vRes = await fetch('/api/referral/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: finalReferralCode })
        });
        const vData = await vRes.json();
        if (!vData.valid) {
          throw new Error(`Invalid referral code "${finalReferralCode}". Please check and try again.`);
        }
      }

      // 1. Read file as Base64 for Google Drive Handshake
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(idProof);
      const base64File = await base64Promise;

      // 2. Upload to Drive Proxy
      const uploadRes = await fetch('/api/admin/upload-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file: base64File,
          fileName: idProof.name,
          email: email,
          docType: 'ID Proof'
        })
      });

      // Safe parse: server might return HTML on 413 (Payload Too Large) or other infra errors
      const uploadText = await uploadRes.text();
      let uploadData: any = {};
      try {
        uploadData = JSON.parse(uploadText);
      } catch {
        // Server returned non-JSON (e.g. HTML 413 page from proxy/infra)
        if (uploadRes.status === 413) {
          throw new Error("File too large. Please compress your ID document to under 5MB and try again.");
        }
        throw new Error(`Upload failed (HTTP ${uploadRes.status}). Please try again or use a smaller file.`);
      }
      if (!uploadRes.ok) throw new Error(uploadData.error || "Drive Authentication Failure");

      // 3. Finalize Registration Record
      const levelMap: Record<string, number> = {
        'student': 1,           // Member
        'law_enforcement': 2,   // Specialist
        'digital_forensic': 3   // Forensic
      };

      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          phone,
          role,
          level: levelMap[role] || 1,
          ncs_id: ncsId,
          id_proof_url: uploadData.link,
          id_proof_drive_id: uploadData.fileId,
          referral_code_used: finalReferralCode || null
        })
      });

      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Mainframe Registration Failed");

      // Clear stored referral code on successful submission
      sessionStorage.removeItem('pendingReferralCode');

      toast.success("Identity Logged. Awaiting clearance.", { id: toastId });
      setStep(5);
    } catch (error: any) {
      console.error("[REGISTER_FAULT]", error);
      toast.error(error?.message || "Protocol Failure", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };
  
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return toast.error("Enter your email address.");
    setIsProcessing(true);
    const toastId = toast.loading("Initiating identity recovery...");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + '/login?mode=reset',
      });
      if (error) throw error;
      toast.success("RECOVERY DISPATCHED", { id: toastId, description: "Check your email for the reset link." });
      setMode("login");
    } catch (err: any) {
      toast.error("RECOVERY FAILED", { id: toastId, description: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error("Passcode must be 6+ characters.");
    setIsProcessing(true);
    const toastId = toast.loading("Encrypting new credentials...");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("IDENTITY RESTORED", { id: toastId, description: "New passcode accepted. You may now login." });
      setMode("login");
      // Clean URL
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (err: any) {
      toast.error("RESTORATION FAILED", { id: toastId, description: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

    const nextStep = () => {
      if (step === 1 && (!fullName || !email || !phone)) return toast.error("Complete mandatory fields.");
      if (step === 2 && role === 'student' && !ncsId) return toast.error("NCS ID Required.");
      if (step === 2 && password.length < 6) return toast.error("6+ characters required passcode.");
      if (step === 2 && !hasAcceptedTerms) return toast.error("Please accept the Terms & Conditions and Refund Policy to proceed.");
      setStep(prev => prev + 1);
    };

    const prevStep = () => {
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
                  <form ref={loginFormRef} onSubmit={handleLoginSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <label htmlFor="login-email" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input id="login-email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@mainframe.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required autoComplete="email" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="login-password" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Access Passcode</label>
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input id="login-password" name="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-12 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required autoComplete="current-password" />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white" >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    {credentialError && (
                      <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
                        <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">{credentialError}</p>
                      </div>
                    )}
                    {credentialError ? (
                      <motion.button type="button" onClick={() => {
                        setCredentialError(null);
                        if (!isProcessing && loginFormRef.current) loginFormRef.current.requestSubmit();
                      }} className="w-full bg-white/10 text-white py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:bg-white/20 transition-all">
                        Retry
                      </motion.button>
                    ) : (
                      <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                        {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Sign In"}
                      </motion.button>
                    )}
                  </form>
                ) : (
                  <form onSubmit={handleOtpSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <label htmlFor="otp-input" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Verification Vector</label>
                      <div className="relative group">
                        <Shield className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary animate-pulse" />
                        <input id="otp-input" disabled={!!lockoutTime} name="otp" type="text" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder={lockoutTime ? lockoutCountdown : "0 0 0 0 0 0"} className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-center text-xl font-black text-primary tracking-[0.5em] placeholder:text-muted-foreground/20 outline-none border border-primary/20 focus:border-primary/50 transition-all font-mono disabled:opacity-50" required autoFocus />
                      </div>
                    </div>
                    {otpError && (
                      <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
                        <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">{otpError}</p>
                      </div>
                    )}
                    {wrongAttempts > 0 && !lockoutTime && (
                      <p className="text-center text-[10px] text-white/50 uppercase tracking-widest">{3 - wrongAttempts} attempts remaining</p>
                    )}
                    <motion.button whileHover={!lockoutTime ? { scale: 1.01 } : {}} whileTap={!lockoutTime ? { scale: 0.99 } : {}} type="submit" disabled={isProcessing || !!lockoutTime} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                      {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Identity"}
                    </motion.button>
                    
                    <div className="flex flex-col gap-3">
                      <button 
                        type="button" 
                        disabled={resendTimer > 0 || isProcessing}
                        onClick={handleResendOtp}
                        className="w-full h-12 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 transition-all flex items-center justify-center gap-3 group disabled:opacity-30"
                      >
                        <RefreshCcw size={14} className={`text-primary ${resendTimer === 0 ? 'group-hover:rotate-180 transition-transform duration-700' : ''}`} />
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white">
                          {resendTimer > 0 ? (
                            `Re-Challenge: ${resendTimer}s`
                          ) : (
                            "Issue New Code"
                          )}
                        </span>
                      </button>
                      
                      <button 
                        type="button" 
                        onClick={() => { 
                          // Instant UI reset - do not await network to prevent hanging
                          setIsAborting(true);
                          setIsOtpMode(false); 
                          setIsHandshaking(false); 
                          setOtpVerified(false); 
                          setIsProcessing(false);
                          setEmail("");
                          setPassword("");
                          // Fire and forget logout to clear session in background
                          supabase.auth.signOut().catch(() => {});
                        }} 
                        className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" 
                      >
                        Abort Handshake
                      </button>
                    </div>
                  </form>
                )}

                <div className="flex items-center justify-between pt-4">
                  <button onClick={() => setMode("register")} className="text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                    Create New Account
                  </button>
                  <div className="w-1 h-1 rounded-full bg-white/10" />
                  <button onClick={() => setMode("forgot")} className="text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                    Forgot Passcode
                  </button>
                </div>
              </motion.div>
            ) : mode === "forgot" ? (
              <motion.div key="forgot" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6" >
                <form onSubmit={handleForgotPassword} className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Identity Matrix (Email)</label>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@mainframe.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                    </div>
                  </div>
                  <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                    {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Request Reset"}
                  </motion.button>
                  <button type="button" onClick={() => setMode("login")} className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em] pt-2" >
                    Back to Login
                  </button>
                </form>
              </motion.div>
            ) : mode === "reset" ? (
              <motion.div key="reset" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6" >
                <form onSubmit={handleUpdatePassword} className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">New Access Passcode</label>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                    </div>
                  </div>
                  <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={isProcessing} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                    {isProcessing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Update Passcode"}
                  </motion.button>
                </form>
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
                       <label htmlFor="reg-name" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Full Identity Name</label>
                       <div className="relative group">
                         <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                         <input id="reg-name" name="full_name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Subject Name" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label htmlFor="reg-email" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email Matrix</label>
                       <div className="relative group">
                         <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                         <input id="reg-email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@node.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Phone Vector</label>
                       <div className="relative group">
                         <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                         <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 XXXXX XXXXX" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                       </div>
                    </div>
                    {/* Referral Code Field — Optional */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1 flex items-center gap-2">
                        <Gift className="w-3 h-3" /> Referral Code <span className="text-white/20 font-normal normal-case tracking-normal">(Optional)</span>
                      </label>
                      <div className="relative group">
                        <Gift className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input
                          type="text"
                          value={referralCode}
                          onChange={(e) => {
                            const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
                            setReferralCode(v);
                            sessionStorage.setItem('pendingReferralCode', v);
                            setReferralValidation(null);
                          }}
                          onBlur={() => validateReferralCode(referralCode)}
                          placeholder="e.g. CCG3F8A2"
                          maxLength={10}
                          className={`w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border transition-all font-mono uppercase ${
                            referralValidation?.checked
                              ? referralValidation.valid
                                ? 'border-primary/50 shadow-[0_0_10px_rgba(182,230,206,0.1)]'
                                : 'border-red-500/40'
                              : 'border-white/5 focus:border-primary/40'
                          }`}
                        />
                        {isValidatingReferral && (
                          <RefreshCcw className="absolute right-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-primary animate-spin" />
                        )}
                      </div>
                      {referralValidation?.checked && (
                        <p className={`text-[9px] ml-1 font-bold uppercase tracking-widest ${
                          referralValidation.valid ? 'text-primary' : 'text-red-400'
                        }`}>
                          {referralValidation.valid
                            ? `✓ Valid — Referred by ${referralValidation.referrer_name || 'a member'}`
                            : '✗ Code not found. Check spelling or leave blank.'}
                        </p>
                      )}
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
                     <div className="space-y-2 mt-4">
                        <div className="flex items-start gap-3 pt-2 pb-3 select-none">
                        <input
                          type="checkbox"
                          id="terms-accepted-chk"
                          checked={hasAcceptedTerms}
                          onChange={(e) => setHasAcceptedTerms(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-white/10 bg-black/60 text-primary focus:ring-primary/40 transition-all accent-primary cursor-pointer"
                        />
                        <label htmlFor="terms-accepted-chk" className="text-[10px] leading-normal font-semibold text-white/50 select-none cursor-pointer">
                          I acknowledge and agree to the{" "}
                          <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-black uppercase tracking-wider text-[9px]">Terms & Conditions</Link>
                          {" "}and{" "}
                          <Link to="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-black uppercase tracking-wider text-[9px]">Refund Policy</Link>.
                        </label>
                      </div>

                         <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Security Passcode</label>
                        <div className="relative group">
                          <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                        </div>
                     </div>
                   </motion.div>
                )}

                {step === 3 && (
                  <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4" >
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Identification Dossier</label>
                    <div className={`w-full bg-black/60 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-8 gap-3 relative ${idProof ? "border-primary/40 bg-primary/5" : "border-white/5 hover:border-white/10"}`}>
                       <Upload className={`w-8 h-8 ${idProof ? "text-primary" : "text-muted-foreground"}`} />
                       <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest text-center">
                         {idProof ? idProof.name : "Upload Government ID"}
                       </p>
                       <input 
                         type="file" 
                         onChange={(e) => setIdProof(e.target.files?.[0] || null)} 
                         className="absolute inset-0 opacity-0 cursor-pointer" 
                         title="" 
                       />
                    </div>
                    <p className="text-[8px] text-white/20 uppercase tracking-[0.2em] text-center">MAX SIZE: 5MB | PDF, JPG, PNG</p>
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
        
        <div className="mt-8 flex justify-center gap-4 text-center">
          <Link to="/terms" className="text-[9px] font-black text-white/40 hover:text-primary transition-colors uppercase tracking-[0.2em]">Terms & Conditions</Link>
          <span className="text-white/10 text-[9px] font-bold">|</span>
          <Link to="/refund-policy" className="text-[9px] font-black text-white/40 hover:text-primary transition-colors uppercase tracking-[0.2em]">Refund Policy</Link>
        </div>

        <div className="mt-4 text-center opacity-30">
          <p className="text-[8px] font-black text-white uppercase tracking-[0.5em]">Central Intelligence Command &copy; 2026</p>
          <p className="text-[7px] text-white/50 mt-1 font-bold">Node Hardware ID: {nodeId || 'CALCULATING...'}</p>
        </div>
      </motion.div>

      {/* Login Failure Modal */}
      <AnimatePresence>
        {loginError && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onClick={() => setLoginError(null)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="w-full max-w-[400px] bg-[#0a0a0a]/90 border border-red-500/10 rounded-[3rem] p-10 text-center shadow-[0_0_100px_rgba(239,68,68,0.1)] relative overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Tactical Scanning Effect */}
              <motion.div 
                animate={{ y: [-300, 300] }}
                transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                className="absolute inset-0 w-full h-[1px] bg-red-500/10 z-0"
              />

              <div className="relative mb-8 flex justify-center z-10">
                <motion.div 
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", damping: 12, stiffness: 200 }}
                  className="w-20 h-20 rounded-full border-2 border-red-500/20 flex items-center justify-center bg-red-500/5 shadow-[0_0_30px_rgba(239,68,68,0.1)]"
                >
                  <svg className="w-10 h-10 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                    <motion.line 
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.4, delay: 0.2 }}
                      x1="18" y1="6" x2="6" y2="18" 
                    />
                    <motion.line 
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.4, delay: 0.4 }}
                      x1="6" y1="6" x2="18" y2="18" 
                    />
                  </svg>
                </motion.div>
              </div>

              <h2 className="text-2xl font-black text-white uppercase tracking-tighter mb-2 z-10">{loginError.title}</h2>
              <p className="text-[10px] text-white/40 font-bold uppercase tracking-[0.2em] leading-relaxed mb-10 z-10">{loginError.message}</p>

              <button 
                onClick={() => setLoginError(null)}
                className="w-full bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-500 py-4 rounded-2xl font-black text-[9px] uppercase tracking-[0.4em] transition-all z-10"
              >
                Dismiss Signal
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Login;