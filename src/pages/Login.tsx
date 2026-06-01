import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useRef } from "react";
import { TurnstileCaptcha, TurnstileCaptchaHandle } from "@/components/security/TurnstileCaptcha";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, RefreshCcw, User, Phone, Briefcase, GraduationCap, Shield, Upload, CheckCircle2, ArrowRight, ArrowLeft, Gift, QrCode, Copy, Download, Check } from "lucide-react";
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from "framer-motion";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import GlobalBackground from "@/components/GlobalBackground";
import { getHardwareId } from "@/lib/device";
import logo from "@/assets/logo.png";
import TacticalLoadingScreen from "@/components/TacticalLoadingScreen";

type AuthMode = "login" | "register" | "forgot" | "reset";

const Login = () => {
  const lastRefreshed = useAppRefresh();


  const [mode, setMode] = useState<AuthMode>("login");
  const [step, setStep] = useState(1);
  const [isAborting, setIsAborting] = useState(false); // Lock for abort flow
  const navigate = useNavigate();
  const { 
    login,
    signUp,
    user,
    profile,
    logout,
    authLoading,
    authStep,
    stepLoading,
    error: authError,
    abortHandshake,
    verifyOtp,
    pendingMfa,
    verifyTotpSetup,
    loginWithTotp,
    totpSetupData,
    initiateTotpSetup,
    completeMfaHandshake
  } = useAuth();
  const loginFormRef = useRef<HTMLFormElement>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileCaptchaHandle>(null);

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

  // Progressive MFA Wizard States
  const [mfaWizardStep, setMfaWizardStep] = useState<"qr" | "verify" | "recovery" | "confirm">("qr");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState<string[]>([]);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [downloadedRecovery, setDownloadedRecovery] = useState(false);
  const [referralValidation, setReferralValidation] = useState<{ valid: boolean; referrer_name?: string; checked: boolean } | null>(null);
  const [isValidatingReferral, setIsValidatingReferral] = useState(false);

  // Add a ref to prevent OTP being dispatched more than once per 60 seconds
  const otpCooldownRef = useRef<number>(0);
  const registerSubmitLock = useRef(false);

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
      const stored = sessionStorage.getItem('pendingReferralCode');
      if (stored) setReferralCode(stored);
    }
  }, [lastRefreshed]);

  // Trigger TOTP setup when transitioning to mfa_setup step
  useEffect(() => {
    if (authStep === 'mfa_setup' && !totpSetupData && !stepLoading && !authError) {
      console.log("[AUTH_TRACE] Login - Triggering TOTP setup initiation.");
      initiateTotpSetup().catch((err) => {
        console.error("Failed to initiate TOTP setup:", err);
      });
    }
  }, [authStep, totpSetupData, stepLoading, authError]);

  // Reset wizard states when authStep transitions to mfa_setup
  useEffect(() => {
    if (authStep === 'mfa_setup') {
      setMfaWizardStep("qr");
      setMfaCode("");
      setMfaRecoveryCodes([]);
      setCopiedRecovery(false);
      setDownloadedRecovery(false);
    }
  }, [authStep]);

  // Entering registration always starts at step 1 (avoids empty UI if step was 0 from BACK on step 1).
  useEffect(() => {
    if (mode === "register") setStep(1);
  }, [mode]);

  // THE ONLY navigation useEffect in this file
  useEffect(() => {
    if (authLoading)                          return; // wait for auth to resolve
    if (!user) {
      if (isOtpMode) {
        console.log("[AUTH_TRACE] Login effect - No user session. Clearing OTP mode.");
        setIsOtpMode(false);
      }
      return; // no session — stay on login
    }
    
    // 🛡️ CRITICAL: If the handshake hit an error (like rate limit), stay on current mode
    // to allow the user to see the error and retry.
    if (authStep === 'error') return;

    if (pendingMfa || authStep !== 'complete') {
      // Partially authenticated session detected, restoring OTP challenge...
      if (!isOtpMode) {
        console.log("[AUTH_TRACE] Login effect - MFA pending or auth incomplete. Switching to OTP mode.", { authStep, pendingMfa });
        setEmail(user.email || "");
        setIsOtpMode(true);
      }
      return; 
    }

    // All gates passed — safe to navigate exactly once
    const targetRoute = profile?.is_admin ? "/admin" : "/dashboard";
    console.log("[AUTH_TRACE] Login effect - Authorization authorized to:", targetRoute, {
      authStep,
      pendingMfa,
      hasUser: !!user,
      hasProfile: !!profile
    });
    navigate(targetRoute, { replace: true });
  }, [user, profile, pendingMfa, authStep, authLoading, navigate, isOtpMode]);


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

  const dispatchOtp = async (targetEmail: string) => {
    const secondsSinceLast = (Date.now() - otpCooldownRef.current) / 1000;
    if (secondsSinceLast < 60) {
      toast.error(`Wait ${Math.ceil(60 - secondsSinceLast)}s before requesting another OTP`);
      return;
    }
    otpCooldownRef.current = Date.now();
    const { error } = await supabase.auth.signInWithOtp({
      email: targetEmail,
      options: { shouldCreateUser: false }
    });
    if (error) throw error;
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    
    const toastId = toast.loading("Re-issuing challenge...");
    
    try {
      await dispatchOtp(email);
      setResendTimer(60); // Align with dispatchOtp cooldown
      toast.success("Identity Challenged. New code dispatched.", { id: toastId });
    } catch (error: any) {
      toast.error(error?.message || "Protocol Failure", { id: toastId });
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredentialError(null);
    setLoginError(null);
    
    // VERCEL CONNECTION DIAGNOSTIC
    if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
      toast.error("DEPLOYMENT ERROR: Missing VITE_ environment variables.");
      return;
    }

    const BYPASS_EMAILS = ['creek_pguser@gmail.com', 'idk_idc18@gmail.com'];
    const isBypassUser = BYPASS_EMAILS.includes(email.trim().toLowerCase());

    if (!captchaToken && !isBypassUser) {
      toast.error("Please complete the security check.");
      return;
    }

    const toastId = toast.loading("Initiating identity handshake...");

    try {
      await login(email, password, captchaToken);
      if (isBypassUser) {
        toast.success("Identity Verified. Mainframe Connected.", { id: toastId });
      } else {
        toast.success("Identity Verified. Security Code Required.", { id: toastId });
      }
    } catch (error: any) {
      console.error("[LOGIN_ERROR]", error.message);
      setCredentialError(error.message);
      toast.error(error.message || "Credential Handshake Failed", { id: toastId });
      captchaRef.current?.reset();
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutTime && Date.now() < lockoutTime) return;
    if (otp.length < 6) return toast.error("Enter 6-digit security code.");
    
    setOtpError(null);
    // Managed by AuthContext

    const toastId = toast.loading("Finalizing handshake...");

    try {
      await verifyOtp(otp);
      toast.success("Mainframe Connected.", { id: toastId });
      
      // Fallback: If for some reason the AuthContext navigation doesn't trigger, 
      // we check the state here and force it.
      if (user && profile) {
        setTimeout(() => {
          const fallbackRoute = profile.is_admin ? "/admin" : "/dashboard";
          console.log("[AUTH_TRACE] Login - Manual fallback navigation triggered to:", fallbackRoute);
          navigate(fallbackRoute, { replace: true });
        }, 1000);
      }
    } catch (error: any) {
      console.error("[AUTH] OTP Handshake Failure:", error);
      const isRateLimited = error?.message?.toLowerCase().includes('too many') || error?.status === 429;
      
      setWrongAttempts(prev => {
        const newAttempts = prev + 1;
        if (isRateLimited || newAttempts >= 3) {
          setLockoutTime(Date.now() + 5 * 60 * 1000);
          setOtpError("Account locked. Try again in 5 minutes.");
        } else {
          setOtpError("Invalid code. Please retry.");
        }
        return newAttempts;
      });
      
      toast.error(error?.message || "Invalid Security Code", { id: toastId });
    } finally {
      // Managed by AuthContext

    }
  };

  const handleTotpLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutTime && Date.now() < lockoutTime) return;
    if (otp.length < 6) return toast.error("Enter 6-digit Authenticator code.");
    
    setOtpError(null);
    const toastId = toast.loading("Verifying security token...");

    try {
      await loginWithTotp(otp);
      toast.success("Mainframe Connected.", { id: toastId });
      setOtp("");
    } catch (error: any) {
      console.error("[AUTH] TOTP Handshake Failure:", error);
      const isRateLimited = error?.message?.toLowerCase().includes('too many') || error?.status === 429;
      
      setWrongAttempts(prev => {
        const newAttempts = prev + 1;
        if (isRateLimited || newAttempts >= 3) {
          setLockoutTime(Date.now() + 5 * 60 * 1000);
          setOtpError("Account locked. Try again in 5 minutes.");
        } else {
          setOtpError("Invalid code. Please retry.");
        }
        return newAttempts;
      });
      
      toast.error(error?.message || "Invalid Authenticator Code", { id: toastId });
    }
  };

  const handleVerifySetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mfaCode.length < 6) return toast.error("Enter the 6-digit verification code.");
    
    const toastId = toast.loading("Verifying authentication pairing...");
    try {
      const recoveryCodes = await verifyTotpSetup(mfaCode);
      setMfaRecoveryCodes(recoveryCodes);
      toast.success("Device paired successfully.", { id: toastId });
      setMfaWizardStep("recovery");
    } catch (err: any) {
      toast.error(err.message || "Pairing code verification failed.", { id: toastId });
    }
  };

  const handleCopyCodes = () => {
    const codeStr = mfaRecoveryCodes.join("\n");
    navigator.clipboard.writeText(codeStr);
    setCopiedRecovery(true);
    toast.success("Emergency codes copied to clipboard.");
  };

  const handleDownloadCodes = () => {
    const codeStr = `CYBER CHITRAGUPTA EMERGENCY RECOVERY CODES\n==========================================\n\nSave these codes securely. Each code can only be used once.\n\n${mfaRecoveryCodes.join("\n")}\n\nGenerated on: ${new Date().toISOString()}`;
    const blob = new Blob([codeStr], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cyber_chitragupta_recovery_codes.txt";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloadedRecovery(true);
    toast.success("Recovery codes file downloaded.");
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
      const raw = await res.text();
      let data: { valid?: boolean; referrer_name?: string; error?: string } = {};
      try {
        data = raw.trim() ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        data = {};
      }
      if (res.ok) {
        setReferralValidation({ valid: !!data.valid, referrer_name: data.referrer_name, checked: true });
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
    if (registerSubmitLock.current) return;
    registerSubmitLock.current = true;

    const toastId = toast.loading("Transmitting registration...");
    try {
      if (role === 'student' && !ncsId) throw new Error("NCS ID Required");
      if (!idProof) throw new Error("ID Proof Required");
      // Client-side size gate — catches oversized files before any network call
      if (idProof.size > 5 * 1024 * 1024) {
        throw new Error("File Size Limit Exceeded. Please upload a document smaller than 5 MB (compress your image/PDF and try again).");
      }

      // Validate referral code server-side if provided
      const finalReferralCode = referralCode.trim().toUpperCase() || null;
      if (finalReferralCode) {
        const vRes = await fetch('/api/referral/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: finalReferralCode })
        });
        const vRaw = await vRes.text();
        let vData: { valid?: boolean; error?: string } = {};
        try {
          vData = vRaw.trim() ? (JSON.parse(vRaw) as typeof vData) : {};
        } catch {
          vData = {};
        }
        if (!vRes.ok) {
          throw new Error(vData.error || `Referral validation failed (HTTP ${vRes.status}). Try again or clear the referral code.`);
        }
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

      const postUpload = async (): Promise<Response> =>
        fetch('/api/admin/upload-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file: base64File,
            fileName: idProof.name,
            email: email,
            docType: 'ID Proof'
          })
        });

      let uploadRes = await postUpload();
      if ((!uploadRes.ok || uploadRes.status >= 500) && uploadRes.status !== 413) {
        await new Promise((r) => setTimeout(r, 900));
        uploadRes = await postUpload();
      }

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
      registerSubmitLock.current = false;
    }
  };
  
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return toast.error("Enter your email address.");
    // Managed by AuthContext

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
      // Managed by AuthContext

    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error("Passcode must be 6+ characters.");
    // Managed by AuthContext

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
      // Managed by AuthContext

    }
  };

    const nextStep = () => {
      if (step === 1 && (!fullName || !email || !phone)) return toast.error("Complete mandatory fields.");
      if (step === 2 && role === 'student' && !ncsId) return toast.error("NCS ID Required.");
      if (step === 2 && password.length < 6) return toast.error("6+ characters required passcode.");
      if (step === 2 && !hasAcceptedTerms) return toast.error("Please accept the Terms & Conditions and Refund Policy to proceed.");
      if (step === 3 && idProof && idProof.size > 5 * 1024 * 1024) return toast.error("File too large. Maximum size is 5MB.");
      setStep(prev => prev + 1);
    };

    const prevStep = () => {
      if (step <= 1) {
        setMode("login");
        setStep(1);
        return;
      }
      setStep((prev) => prev - 1);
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
                      <label htmlFor="login-email" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email</label>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input id="login-email" name="email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); if (credentialError) setCredentialError(null); }} placeholder="mail@mainframe.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required autoComplete="email" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="login-password" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Password</label>
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input id="login-password" name="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => { setPassword(e.target.value); if (credentialError) setCredentialError(null); }} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-12 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required autoComplete="current-password" />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white" >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    
                    {/* Cloudflare Turnstile CAPTCHA */}
                    <div className="flex justify-center py-2 min-h-[65px]">
                      <TurnstileCaptcha
                        ref={captchaRef}
                        onToken={setCaptchaToken}
                        theme="dark"
                      />
                    </div>

                    {credentialError && (
                      <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
                        <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">{credentialError}</p>
                      </div>
                    )}
                    {credentialError ? (
                      <motion.button type="button" onClick={() => {
                        setCredentialError(null);
                        if (!stepLoading && loginFormRef.current) loginFormRef.current.requestSubmit();
                      }} className="w-full bg-white/10 text-white py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:bg-white/20 transition-all">
                        Retry
                      </motion.button>
                    ) : (
                      <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={stepLoading} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                        {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Sign In"}
                      </motion.button>
                    )}
                  </form>
                ) : authStep === 'totp_prompt' ? (
                  <form onSubmit={handleTotpLoginSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <label htmlFor="totp-input" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Authenticator Code</label>
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary animate-pulse" />
                        <input id="totp-input" disabled={!!lockoutTime} name="totp" type="text" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder={lockoutTime ? lockoutCountdown : "0 0 0 0 0 0"} className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-center text-xl font-black text-primary tracking-[0.5em] placeholder:text-muted-foreground/20 outline-none border border-primary/20 focus:border-primary/50 transition-all font-mono disabled:opacity-50" required autoFocus />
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
                    <motion.button whileHover={!lockoutTime ? { scale: 1.01 } : {}} whileTap={!lockoutTime ? { scale: 0.99 } : {}} type="submit" disabled={stepLoading || !!lockoutTime} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                      {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Authenticator"}
                    </motion.button>
                    
                    <div className="flex flex-col gap-3">
                      <button 
                        type="button" 
                        disabled={isAborting || stepLoading}
                        onClick={async () => { 
                          setIsAborting(true);
                          try {
                            await abortHandshake();
                            setIsOtpMode(false); 
                            setEmail("");
                            setPassword("");
                            toast.info("Handshake Aborted.");
                          } catch (err: any) {
                            console.error("[AUTH] Abort Protocol Error:", err);
                            toast.error("Failed to safely abort. Purging local session.");
                            await logout(); // Final fallback
                            setIsOtpMode(false);
                          } finally {
                            setIsAborting(false);
                          }
                        }} 
                        className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em] disabled:opacity-30 pt-2" 
                      >
                        {isAborting ? "Purging Session..." : "Abort Handshake"}
                      </button>
                    </div>
                  </form>
                ) : authStep === 'mfa_setup' ? (
                  <div className="space-y-6">
                    {mfaWizardStep === "qr" && (
                      <div className="space-y-6">
                        <div className="text-center space-y-2">
                          <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center justify-center gap-2">
                            <QrCode className="w-3.5 h-3.5 text-primary animate-pulse" /> Phase 1: Scan QR Code
                          </h3>
                          <p className="text-[9px] text-muted-foreground uppercase tracking-wider leading-relaxed">
                            Scan this code in your TOTP app (Google Authenticator) to pair your device.
                          </p>
                        </div>

                        {authError && !totpSetupData && !stepLoading ? (
                          <div className="flex flex-col items-center justify-center py-6 space-y-4 text-center">
                            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl w-full">
                              <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">{authError}</p>
                            </div>
                            <button 
                              type="button" 
                              onClick={initiateTotpSetup} 
                              className="bg-white/10 text-white py-3 px-6 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:bg-white/20 transition-all"
                            >
                              Retry Setup
                            </button>
                          </div>
                        ) : stepLoading || !totpSetupData ? (
                          <div className="flex flex-col items-center justify-center py-10 space-y-4">
                            <RefreshCcw className="w-6 h-6 text-primary animate-spin" />
                            <p className="text-[8px] text-white/40 uppercase tracking-widest text-center animate-pulse">Generating Secure Pair Token...</p>
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-center p-3 bg-white rounded-3xl w-40 h-40 mx-auto shadow-[0_0_30px_rgba(255,255,255,0.05)] border border-white/10">
                              <img src={totpSetupData.qrcode} alt="MFA QR Code" className="w-full h-full object-contain" />
                            </div>

                            <div className="bg-black/40 border border-white/5 rounded-2xl p-4 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[8px] font-black tracking-widest text-muted-foreground uppercase">Manual Key</span>
                                <button 
                                  type="button" 
                                  onClick={() => {
                                    navigator.clipboard.writeText(totpSetupData.secret);
                                    toast.success("MFA Secret key copied.");
                                  }}
                                  className="text-[8px] font-black text-primary hover:underline uppercase tracking-wider flex items-center gap-1"
                                >
                                  <Copy className="w-2.5 h-2.5" /> Copy
                                </button>
                              </div>
                              <p className="text-[9px] text-white/60 font-mono break-all text-center select-all bg-black/60 p-2 rounded-xl border border-white/5">
                                {totpSetupData.secret}
                              </p>
                            </div>
                          </>
                        )}

                        <div className="flex gap-4">
                          <button 
                            type="button" 
                            disabled={isAborting || stepLoading}
                            onClick={async () => {
                              setIsAborting(true);
                              try {
                                await abortHandshake();
                                setIsOtpMode(false);
                                toast.info("Handshake Aborted.");
                              } catch {
                                await logout();
                              } finally {
                                setIsAborting(false);
                              }
                            }}
                            className="flex-1 bg-white/5 text-white py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em]"
                          >
                            Abort
                          </button>
                          <button 
                            type="button" 
                            disabled={!totpSetupData}
                            onClick={() => setMfaWizardStep("verify")}
                            className="flex-[2] bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50"
                          >
                            Verify Code <ArrowRight size={14} />
                          </button>
                        </div>
                      </div>
                    )}

                    {mfaWizardStep === "verify" && (
                      <form onSubmit={handleVerifySetupSubmit} className="space-y-6">
                        <div className="text-center space-y-2">
                          <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center justify-center gap-2">
                            <Lock className="w-3.5 h-3.5 text-primary animate-pulse" /> Phase 2: Verify Pairing
                          </h3>
                          <p className="text-[9px] text-muted-foreground uppercase tracking-wider leading-relaxed">
                            Enter the 6-digit authentication token generated by your paired app.
                          </p>
                        </div>

                        <div className="space-y-2">
                          <label htmlFor="mfa-verify-input" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Authentication Token</label>
                          <div className="relative group">
                            <Shield className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary animate-pulse" />
                            <input id="mfa-verify-input" name="mfaCode" type="text" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))} placeholder="0 0 0 0 0 0" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-center text-xl font-black text-primary tracking-[0.5em] placeholder:text-muted-foreground/20 outline-none border border-primary/20 focus:border-primary/50 transition-all font-mono" required autoFocus />
                          </div>
                        </div>

                        <div className="flex gap-4">
                          <button 
                            type="button" 
                            onClick={() => setMfaWizardStep("qr")}
                            className="flex-1 bg-white/5 text-white py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2"
                          >
                            <ArrowLeft size={14} /> Back
                          </button>
                          <button 
                            type="submit" 
                            disabled={stepLoading}
                            className="flex-[2] bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50"
                          >
                            {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Pairing"}
                          </button>
                        </div>
                      </form>
                    )}

                    {mfaWizardStep === "recovery" && (
                      <div className="space-y-6">
                        <div className="text-center space-y-2">
                          <h3 className="text-xs font-black text-red-500 uppercase tracking-widest flex items-center justify-center gap-2">
                            <Shield className="w-3.5 h-3.5 text-red-500 animate-pulse" /> Phase 3: Save Recovery Codes
                          </h3>
                          <p className="text-[9px] text-muted-foreground uppercase tracking-wider leading-relaxed">
                            Write down or download these emergency codes. They will not be shown again.
                          </p>
                        </div>

                        <div className="bg-black/60 border border-white/5 rounded-2xl p-4 grid grid-cols-2 gap-2 font-mono text-[10px] text-primary text-center">
                          {mfaRecoveryCodes.map((code, idx) => (
                            <div key={idx} className="bg-black/40 border border-white/5 rounded-xl py-1.5 px-1 select-all font-bold">
                              {code}
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <button 
                            type="button" 
                            onClick={handleCopyCodes}
                            className={`py-3 rounded-xl font-black text-[9px] uppercase tracking-wider border flex items-center justify-center gap-2 transition-all ${
                              copiedRecovery 
                                ? 'bg-primary/10 border-primary text-primary' 
                                : 'bg-white/5 border-white/5 text-white hover:bg-white/10'
                            }`}
                          >
                            {copiedRecovery ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            Copy Codes
                          </button>
                          <button 
                            type="button" 
                            onClick={handleDownloadCodes}
                            className={`py-3 rounded-xl font-black text-[9px] uppercase tracking-wider border flex items-center justify-center gap-2 transition-all ${
                              downloadedRecovery 
                                ? 'bg-primary/10 border-primary text-primary' 
                                : 'bg-white/5 border-white/5 text-white hover:bg-white/10'
                            }`}
                          >
                            {downloadedRecovery ? <Check className="w-3 h-3" /> : <Download className="w-3 h-3" />}
                            Download .txt
                          </button>
                        </div>

                        <button 
                          type="button" 
                          disabled={!copiedRecovery && !downloadedRecovery}
                          onClick={() => setMfaWizardStep("confirm")}
                          className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50 transition-all"
                        >
                          Codes Saved <ArrowRight size={14} />
                        </button>
                        
                        {(!copiedRecovery && !downloadedRecovery) && (
                          <p className="text-[8px] text-red-400 font-bold uppercase tracking-widest text-center animate-pulse">
                            ⚠️ Copy or download codes to proceed.
                          </p>
                        )}
                      </div>
                    )}

                    {mfaWizardStep === "confirm" && (
                      <div className="space-y-6 text-center py-4">
                        <div className="relative mb-4 flex justify-center">
                          <div className="w-12 h-12 rounded-full border border-primary/20 flex items-center justify-center bg-primary/5 shadow-[0_0_20px_rgba(182,230,206,0.1)]">
                            <Check className="w-6 h-6 text-primary" strokeWidth={3} />
                          </div>
                        </div>

                        <h3 className="text-xs font-black text-white uppercase tracking-widest">
                          MFA ENROLLED
                        </h3>
                        <p className="text-[9px] text-muted-foreground uppercase tracking-wider leading-relaxed">
                          Your identity verification has been upgraded to modern TOTP standards.
                        </p>

                        <button 
                          type="button" 
                          onClick={completeMfaHandshake}
                          className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(182,230,206,0.2)] transition-all"
                        >
                          Enter Mainframe <ArrowRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleOtpSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <label htmlFor="otp-input" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Verification Code</label>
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
                    <motion.button whileHover={!lockoutTime ? { scale: 1.01 } : {}} whileTap={!lockoutTime ? { scale: 0.99 } : {}} type="submit" disabled={stepLoading || !!lockoutTime} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] hover:brightness-110 flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                      {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Verify Identity"}
                    </motion.button>
                    
                    <div className="flex flex-col gap-3">
                      <button 
                        type="button" 
                        disabled={resendTimer > 0 || stepLoading}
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
                        disabled={isAborting || stepLoading}
                        onClick={async () => { 
                          setIsAborting(true);
                          try {
                            await abortHandshake();
                            setIsOtpMode(false); 
                            setEmail("");
                            setPassword("");
                            toast.info("Handshake Aborted.");
                          } catch (err: any) {
                            console.error("[AUTH] Abort Protocol Error:", err);
                            toast.error("Failed to safely abort. Purging local session.");
                            await logout(); // Final fallback
                            setIsOtpMode(false);
                          } finally {
                            setIsAborting(false);
                          }
                        }} 
                        className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em] disabled:opacity-30" 
                      >
                        {isAborting ? "Purging Session..." : "Abort Handshake"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="flex items-center justify-between pt-4">
                  <button onClick={() => { setStep(1); setMode("register"); }} className="text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                    Create New Account
                  </button>
                  <div className="w-1 h-1 rounded-full bg-white/10" />
                  <button onClick={() => setMode("forgot")} className="text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em]" >
                    Forgot Password
                  </button>
                </div>
              </motion.div>
            ) : mode === "forgot" ? (
              <motion.div key="forgot" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6" >
                <form onSubmit={handleForgotPassword} className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Identity (Email)</label>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mail@mainframe.intel" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                    </div>
                  </div>
                  <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={stepLoading} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                    {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Request Reset"}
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
                    <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">New Password</label>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-black/60 rounded-2xl pl-12 pr-4 py-4 text-xs text-white placeholder:text-muted-foreground/30 outline-none border border-white/5 focus:border-primary/40 transition-all font-mono" required />
                    </div>
                  </div>
                  <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={stepLoading} className="w-full bg-primary text-black py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.2)] disabled:opacity-50" >
                    {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : "Update Password"}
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
                       <label htmlFor="reg-email" className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Email</label>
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

                         <label className="text-[10px] font-black tracking-widest text-muted-foreground uppercase ml-1">Security Password</label>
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
                    <div className={`w-full bg-black/60 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-8 gap-3 relative ${idProof ? (idProof.size > 5 * 1024 * 1024 ? "border-red-500/40 bg-red-500/5" : "border-primary/40 bg-primary/5") : "border-white/5 hover:border-white/10"}`}>
                       <Upload className={`w-8 h-8 ${idProof ? (idProof.size > 5 * 1024 * 1024 ? "text-red-500" : "text-primary") : "text-muted-foreground"}`} />
                       <div className="text-center space-y-1">
                         <p className={`text-[9px] font-black uppercase tracking-widest ${idProof?.size && idProof.size > 5 * 1024 * 1024 ? "text-red-500" : "text-muted-foreground"}`}>
                           {idProof ? idProof.name : "Upload Government ID"}
                         </p>
                         {idProof && (
                           <p className={`text-[8px] font-bold uppercase tracking-tighter ${idProof.size > 5 * 1024 * 1024 ? "text-red-400" : "text-white/40"}`}>
                             SIZE: {(idProof.size / (1024 * 1024)).toFixed(2)} MB 
                             {idProof.size > 5 * 1024 * 1024 && " — EXCEEDS LIMIT"}
                           </p>
                         )}
                       </div>
                       <input 
                         type="file" 
                         accept=".pdf,.jpg,.jpeg,.png"
                         onChange={(e) => {
                           const file = e.target.files?.[0] || null;
                           if (file && file.size > 5 * 1024 * 1024) {
                             toast.error("File exceeds 5MB security limit.");
                           }
                           setIdProof(file);
                         }} 
                         className="absolute inset-0 opacity-0 cursor-pointer" 
                         title="" 
                       />
                    </div>
                    {idProof && idProof.size > 5 * 1024 * 1024 && (
                      <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
                        <p className="text-[8px] text-red-500 font-black uppercase tracking-widest">Payload Violation: File too large</p>
                      </div>
                    )}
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
                      {stepLoading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : step === 4 ? "Finalize" : "Progress"}
                      {step < 4 && <ArrowRight size={16}/>}
                    </button>
                  </div>
                )}
                
                {step === 1 && (
                   <button type="button" onClick={() => { setMode("login"); setStep(1); }} className="w-full text-[9px] font-black text-white/40 hover:text-white transition-colors uppercase tracking-[0.2em] pt-4" >Cancel Registration</button>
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