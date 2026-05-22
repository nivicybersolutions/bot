import { createContext, useContext, useState, useEffect, ReactNode, useRef } from "react";
import { supabase, purgeAuthStorage } from "@/lib/supabase";
import { User, Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { getHardwareId } from "@/lib/device";
import { sendOtpChallenge, completeMfaVerification, recordOtpFailure, initiateMfaSetupApi, verifyMfaCodeApi } from "@/lib/auth-api";

const SENSITIVE_AUTH_MESSAGE =
  /hardware|fingerprint|mac[_\s-]?addr|device[_\s-]?id|node[_\s-]?id|WEB_NODE_|WEB_HW_|registered[_\s-]?node|current[_\s-]?node/i;

/** Map pre-login API errors to safe user-facing text (no device IDs or internal wording). */
function mapPreLoginFailureMessage(
  preBody: { error?: string; message?: string },
  httpStatus: number
): string {
  const code = String(preBody.error || "").trim();
  const msg = String(preBody.message || "").trim();

  if (SENSITIVE_AUTH_MESSAGE.test(msg) || SENSITIVE_AUTH_MESSAGE.test(code)) {
    return "Device verification is required for this account. Try refreshing the page.";
  }

  switch (code) {
    case "NODE_MISMATCH":
    case "HARDWARE_BLOCKED":
      return "This device is not recognized for your account. Use your usual device or contact support.";
    case "DEVICE_REQUIRED":
      return "We could not verify this browser. Refresh the page and try again.";
    case "IDENTITY_PENDING_APPROVAL":
      return preBody.message || "Your registration is still pending approval.";
    case "IDENT_NOT_FOUND":
      return "No account found for this email.";
    case "IDENTITY_INACTIVE":
      return "This account cannot sign in. Contact support.";
    case "DB_HANDSHAKE_FAILED":
    case "SYSTEM_FAULT":
      return "A server error occurred. Please try again in a few minutes.";
    default:
      if (httpStatus === 401)
        return "Sign-in was blocked for security reasons.";
      if (httpStatus === 403)
        return "Access denied. Check your account status or registration status.";
      if (httpStatus === 404)
        return "No account found for this email.";
      if (httpStatus >= 500)
        return "Something went wrong. Please try again later.";
      return "Sign-in check failed. Please try again.";
  }
}

function isTurnstileConfigured(): boolean {
  return !!(
    import.meta.env.VITE_TURNSTILE_SITE_KEY ||
    import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  );
}

/** Brief pause after OTP verification so the Supabase session propagates before DB calls (avoids race with listeners). */
const PROPAGATION_DELAY_MS = 150;

export type UserRole = "student" | "law_enforcement" | "digital_forensic";
export type UserLevel = 1 | 2 | 3;
export type UserStatus = "pending" | "active" | "blocked" | "declined";

export interface DatabaseProfile {
  id: string;
  full_name: string;
  email?: string;
  phone?: string;
  role: UserRole;
  level: UserLevel;
  status: UserStatus;
  is_admin: boolean;
  credits: number;
  created_at: string;
  ncs_id?: string;
  id_proof_url?: string;
  hardware_uid?: string;
  referral_code?: string;
  pending_mfa: boolean;
}

export type AuthStep = 'idle' | 'pre_check' | 'credentials' | 'await_captcha' | 'otp_sent' | 'otp_verify' | 'totp_verify' | 'mfa_setup' | 'complete' | 'error';

interface AuthContextValue {
  session:      Session | null;
  user:         User | null;
  profile:      DatabaseProfile | null;
  authLoading:  boolean;   // true ONLY until first onAuthStateChange resolves
  stepLoading:  boolean;   // true during active handshake step
  pendingMfa:   boolean;   // true between Phase 2 success and Phase 4 OTP verify
  authStep:     AuthStep;
  handshakeComplete: boolean;
  error:        string | null;
  idleWarning:  boolean;
  mfaSetupData: any | null;
  /** Password + device check only; if Turnstile is configured, call `sendLoginOtp` after CAPTCHA. */
  loginThroughPassword: (identifier: string, password: string) => Promise<void>;
  completeLoginWithPasswordAndOtp: (identifier: string, password: string, captchaToken: string | null) => Promise<void>;
  /** Send email OTP (requires prior `loginThroughPassword`); pass Turnstile token when enabled. */
  sendLoginOtp: (captchaToken?: string | null) => Promise<void>;
  verifyOtp:    (code: string) => Promise<void>;
  verifyTotpCode: (code: string) => Promise<void>;
  initiateMfaSetup: () => Promise<any>;
  finalizeMfaSetup: (code: string, secret: string, recoveryCodes: string[]) => Promise<void>;
  logout:       () => Promise<void>;
  abortHandshake: () => Promise<void>;
  // Keep these for existing app compatibility
  signUp: (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => Promise<{ error: Error | null; user: User | null }>;
  refreshProfile: () => Promise<void>;
  optimisticUpdateCredits: (newCredits: number) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DatabaseProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [stepLoading, setStepLoading] = useState(false);
  const [pendingMfa, setPendingMfa] = useState(false);
  const [authStep, setAuthStep] = useState<AuthStep>('idle');
  const [handshakeComplete, setHandshakeComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idleWarning, setIdleWarning] = useState(false);
  const [mfaSetupData, setMfaSetupData] = useState<any | null>(null);
  
  const navigate = useNavigate();
  const otpEmailRef = useRef<string | null>(null);
  const tempPasswordRef = useRef<string | null>(null);
  const otpCooldownRef = useRef<number>(0);
  const handshakeActive = useRef<boolean>(false);
  const handshakeCompleteRef = useRef<boolean>(false);
  const authStepRef = useRef<AuthStep>('idle');
  const awaitingCaptchaAfterPasswordRef = useRef<boolean>(false);

  // --- Helpers ---
  const getOtpEmail = (): string => {
    return (
      otpEmailRef.current || 
      sessionStorage.getItem('cc_otp_email') || 
      user?.email || 
      ''
    );
  };

  // Sync ref with state for use in listener closures
  useEffect(() => {
    console.log("[AUTH_TRACE] authStep transition:", authStep);
    authStepRef.current = authStep;
  }, [authStep]);

  useEffect(() => {
    console.log("[AUTH_TRACE] handshakeComplete transition:", handshakeComplete);
    handshakeCompleteRef.current = handshakeComplete;
  }, [handshakeComplete]);

  useEffect(() => {
    console.log("[AUTH_TRACE] pendingMfa transition:", pendingMfa);
  }, [pendingMfa]);

  useEffect(() => {
    console.log("[AUTH_TRACE] authLoading transition:", authLoading);
  }, [authLoading]);

  // --- Auth State Change Handler ---
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      const timestamp = new Date().toISOString();
      console.log(`[AUTH_TRACE][${timestamp}] Event: ${event}`, { 
        hasSession: !!session, 
        handshakeActive: handshakeActive.current,
        handshakeComplete: handshakeCompleteRef.current,
        currentStep: authStepRef.current,
        authLoading,
        pendingMfa 
      });

      let targetStep: AuthStep = authStepRef.current;

      try {
        if (event === 'SIGNED_OUT') {
          console.log("[AUTH_TRACE] Global Sign Out Detected.");
          awaitingCaptchaAfterPasswordRef.current = false;
          setSession(null); setUser(null); setProfile(null);
          setPendingMfa(false); setAuthStep('idle');
          setHandshakeComplete(false);
          setAuthLoading(false);
          handshakeActive.current = false;
          return;
        }

        if (session?.user) {
          // Safety: If we have a valid session and no handshake is active, ensure stepLoading is clear
          if (!handshakeActive.current && stepLoading) {
            console.log("[AUTH_TRACE] Safety - Clearing stepLoading in listener.");
            setStepLoading(false);
          }
          // PHASE 1: Handle Initial Session Restoration (The Refresh Gate)
          if (event === 'INITIAL_SESSION') {
            const { data: profileCheck } = await supabase
              .from('profiles')
              .select('pending_mfa')
              .eq('id', session.user.id)
              .maybeSingle();

            if (profileCheck?.pending_mfa === true) {
              console.warn("[AUTH_TRACE] Stale verification session detected on refresh. Terminating for safety.");
              awaitingCaptchaAfterPasswordRef.current = false;
              await supabase.auth.signOut();
              purgeAuthStorage();
              sessionStorage.removeItem('cc_otp_email');
              setSession(null); setUser(null); setProfile(null);
              setPendingMfa(false); setAuthStep('idle');
              setError('Your verification session expired. Please log in again.');
              setAuthLoading(false);
              return;
            } else if (profileCheck && profileCheck.pending_mfa === false) {
              // Optimization: Known valid session, skip full re-fetch wait
              console.log("[AUTH_TRACE] Known valid session detected on load.");
              setSession(session);
              setUser(session.user);
              setAuthStep('complete');
              setHandshakeComplete(true);
              setAuthLoading(false);
            }
          }

          // PHASE 2: Handshake & Navigation Protection
          // If a manual flow (login or verifyOtp) is active, we let it control the state.
          if (handshakeActive.current) {
            console.log(`[AUTH_TRACE] Listener - Suppressing sync for event: ${event}. Handshake lock is ACTIVE.`);
            if (session) {
              setSession(session);
              setUser(session.user);
            }
            // We set targetStep to complete if we were already done, to allow finally block to clear loading
            if (authStepRef.current === 'complete') targetStep = 'complete';
          } else if (handshakeCompleteRef.current && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
            console.log("[AUTH_TRACE] Navigation in progress. Suppressing duplicate session event.");
            return;
          } else {
            // PHASE 3: Standard Profile Sync
            // Set session/user immediately so guards can see them while profile is fetching
            setSession(session);
            setUser(session.user);

            const profileStartTime = performance.now();
            const { data: profileData, error: profileErr } = await Promise.race([
              supabase
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .maybeSingle(),
              new Promise((_, reject) => setTimeout(() => reject(new Error('Profile fetch timeout')), 5000))
            ]) as any;

            console.log(`[AUTH_TRACE] Listener Profile Sync finished in ${Math.round(performance.now() - profileStartTime)}ms`);
            
            if (profileErr) console.error("[AUTH_TRACE] Listener Profile Sync Error:", profileErr);
            
            if (profileData) {
              setProfile(profileData as DatabaseProfile);
              const isMfaPending = profileData.pending_mfa === true;
              setPendingMfa(isMfaPending);

              
              // If DB says MFA is pending, but we already have a handshake completion ref,
              // we trust the local ref (likely a race condition with DB propagation).
              if (profileData.pending_mfa === true && !handshakeCompleteRef.current) {
                if (awaitingCaptchaAfterPasswordRef.current) {
                  console.log("[AUTH_TRACE] Listener - MFA pending; waiting for CAPTCHA before OTP.");
                  setAuthStep('await_captcha');
                  setPendingMfa(true);
                  setHandshakeComplete(false);
                  targetStep = 'await_captcha';
                } else {
                  console.log("[AUTH_TRACE] Listener - MFA required per database. Step: otp_sent.");
                  setAuthStep('otp_sent');
                  setPendingMfa(true);
                  setHandshakeComplete(false);
                  targetStep = 'otp_sent';
                }
              } else {
                console.log("[AUTH_TRACE] Listener - Authorization Validated. Session Complete.");
                setAuthStep('complete');
                setHandshakeComplete(true);
                setPendingMfa(false);
                targetStep = 'complete';
              }
            }
          }
        }
      } catch (err) {
        console.error("[AUTH_TRACE] Listener Critical Fault:", err);
      } finally {
        const isHandshakeInProgress = handshakeActive.current && targetStep !== 'complete';
        
        console.log("[AUTH_TRACE] Listener sequence terminating.", { 
          event,
          isHandshakeInProgress,
          targetStep,
          handshakeActive: handshakeActive.current
        });

        // CRITICAL: Always ensure authLoading is cleared if we are not in a manual handshake
        if (!isHandshakeInProgress) {
          console.log("[AUTH_TRACE] Finalizing authLoading state (Release).");
          setAuthLoading(false);
        } else {
          console.log("[AUTH_TRACE] Premature finalization suppressed. Handshake lock held.");
        }

        // Safety: If authStep is complete or about to be, ensure loading is resolved
        if (targetStep === 'complete' || authStepRef.current === 'complete') {
          setStepLoading(false);
          setAuthLoading(false); // Double tap
        }
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // --- Login: password first, then CAPTCHA (if enabled), then OTP ---
  const sendLoginOtpInternal = async (captchaToken?: string | null) => {
    const email = getOtpEmail();
    if (!email) {
      throw new Error("IDENT_RESOLVE_FAULT: No email identity found for verification.");
    }
    console.log("[AUTH_TRACE] Dispatching Security Challenge to:", email);
    await sendOtpChallenge(email, captchaToken);
    await new Promise((r) => setTimeout(r, 500));
    awaitingCaptchaAfterPasswordRef.current = false;
    setAuthStep("otp_sent");
  };

  const loginThroughPassword = async (identifier: string, password: string) => {
    setError(null);
    setStepLoading(true);
    setAuthStep("pre_check");
    handshakeActive.current = true;
    awaitingCaptchaAfterPasswordRef.current = false;

    const cleanIdentifier = identifier.trim();

    try {
      console.log("[AUTH] Phase 1: Pre-check Identification:", cleanIdentifier);
      const { data, error: preErr } = await supabase.rpc("get_profile_precheck", {
        search_email: cleanIdentifier,
      });

      if (preErr) {
        console.error("[AUTH] Pre-check RPC Error:", preErr);
        throw new Error("We could not verify your account. Try again or contact support.");
      }

      const profileData = data?.[0];

      if (!profileData) {
        console.warn("[AUTH] Identifier not found in database.");
        throw new Error("No account found for this email.");
      }
      if (profileData.status === "blocked") {
        console.warn("[AUTH] Identifier is blocked.");
        throw new Error("This account cannot sign in. Contact support.");
      }

      const preRes = await fetch("/api/auth/pre-login-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: profileData.email }),
      });
      let preBody: { error?: string; message?: string } = {};
      try {
        preBody = await preRes.json();
      } catch {
        preBody = {};
      }
      if (!preRes.ok) {
        console.warn("[AUTH] Pre-login gate failed:", preRes.status, preBody);
        throw new Error(mapPreLoginFailureMessage(preBody, preRes.status));
      }

      // PRE-CHECKS OK
      otpEmailRef.current = profileData.email;
      sessionStorage.setItem("cc_otp_email", profileData.email);

      const captchaRequired = isTurnstileConfigured();
      if (captchaRequired) {
        tempPasswordRef.current = password;
        awaitingCaptchaAfterPasswordRef.current = true;
        setAuthStep("await_captcha");
        console.log("[AUTH_TRACE] Pre-checks OK — awaiting CAPTCHA before password verification.");
      } else {
        awaitingCaptchaAfterPasswordRef.current = false;
        await completeLoginWithPasswordAndOtp(profileData.email, password, null);
      }

      handshakeActive.current = false;
    } catch (err: unknown) {
      console.error("[AUTH] Handshake sequence aborted:", err);
      awaitingCaptchaAfterPasswordRef.current = false;
      const msg = err instanceof Error ? err.message : "IDENT_AUTH_FAULT";
      setError(SENSITIVE_AUTH_MESSAGE.test(msg) ? "Device verification is required for this account." : msg);
      setAuthStep("error");
      handshakeActive.current = false;
      throw err;
    } finally {
      setStepLoading(false);
      setAuthLoading(false);
    }
  };

  const completeLoginWithPasswordAndOtp = async (email: string, password: string, captchaToken: string | null) => {
    console.log("[AUTH] Phase 2: Credential Validation for:", email);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email,
      password: password,
      options: captchaToken ? { captchaToken } : undefined,
    });
    
    if (signInError) {
      console.error("[AUTH] Credential Error:", signInError.message);
      throw new Error(signInError.message);
    }

    // Query profiles to see if they are enrolled in TOTP MFA
    const { data: profileCheck, error: profErr } = await supabase
      .from('profiles')
      .select('mfa_enabled')
      .eq('email', email)
      .maybeSingle();

    if (profErr || !profileCheck) {
      console.error("[AUTH] Profile Check Error during login:", profErr);
      await logout();
      throw new Error("SECURITY_FAULT: Could not establish secure profile session.");
    }

    console.log("[AUTH_TRACE] Phase 3: Marking MFA Required in Database");
    const { error: rpcError } = await supabase.rpc("set_pending_mfa", {
      mfa_value: true,
    });
    if (rpcError) {
      console.error("[AUTH_TRACE] MFA Flag RPC Error:", rpcError);
      awaitingCaptchaAfterPasswordRef.current = false;
      await logout();
      throw new Error("SECURITY_FAULT: Could not establish MFA handshake lock. Session terminated.");
    }

    awaitingCaptchaAfterPasswordRef.current = false;

    if (profileCheck.mfa_enabled === true) {
      console.log("[AUTH] User has MFA enabled. Directing to TOTP Verification.");
      setAuthStep("totp_verify");
      setPendingMfa(true);
    } else {
      console.log("[AUTH] User has legacy OTP enabled. Dispatching email OTP challenge.");
      await sendLoginOtpInternal(captchaToken);
      console.log("[AUTH] Handshake Step: OTP_SENT. Awaiting verification.");
    }
  };

  const sendLoginOtp = async (captchaToken?: string | null) => {
    setError(null);
    setStepLoading(true);
    handshakeActive.current = true;
    try {
      if (tempPasswordRef.current && otpEmailRef.current) {
        // First time verifying password after captcha
        await completeLoginWithPasswordAndOtp(otpEmailRef.current, tempPasswordRef.current, captchaToken || null);
        tempPasswordRef.current = null; // Clear it for security
      } else {
        // Just resending OTP
        await sendLoginOtpInternal(captchaToken);
      }
      handshakeActive.current = false;
    } catch (err: unknown) {
      console.error("[AUTH] OTP dispatch failed:", err);
      awaitingCaptchaAfterPasswordRef.current = true;
      const msg = err instanceof Error ? err.message : "OTP_SEND_FAULT";
      setError(SENSITIVE_AUTH_MESSAGE.test(msg) ? "Device verification is required for this account." : msg);
      setAuthStep("await_captcha");
      handshakeActive.current = false;
      throw err;
    } finally {
      setStepLoading(false);
      setAuthLoading(false);
    }
  };

  // --- OTP Verification ---
  const verifyOtp = async (code: string): Promise<void> => {
    setError(null);
    setStepLoading(true);
    setAuthStep('otp_verify');
    handshakeActive.current = true;

    try {
      const emailToVerify = getOtpEmail();
      if (!emailToVerify) {
        throw new Error("IDENT_RESOLVE_FAULT: No email identity found for verification.");
      }
      
      console.log("[AUTH_TRACE] verifyOtp - Entry. Email:", emailToVerify);
      
      const startTime = performance.now();
      const { data: verifyData, error } = await supabase.auth.verifyOtp({
        email: emailToVerify,
        token: code,
        type:  'email',
      });
      console.log(`[AUTH_TRACE] verifyOtp - supabase.auth.verifyOtp finished in ${Math.round(performance.now() - startTime)}ms`);
      
      if (error) {
        console.error("[AUTH_TRACE] verifyOtp - Security Code Rejected:", error);
        try {
          await recordOtpFailure(
            error.message?.toLowerCase().includes('expired') ? 'expired' : 'invalid'
          );
        } catch {
          /* server lockout best-effort */
        }

        // Handle Token Expiry/Invalidity (403 or specific messages)
        if (error.message.includes('expired') || error.message.includes('invalid') || error.status === 403) {
          console.warn("[AUTH_TRACE] verifyOtp - Token critical failure. Forcing full reset.");
          await supabase.auth.signOut();
          purgeAuthStorage();
          sessionStorage.removeItem('cc_otp_email');
          setSession(null); setUser(null); setProfile(null);
          setPendingMfa(false); setAuthStep('idle');
          setHandshakeComplete(false);
          setError('Verification code expired or invalid. Please log in again.');
          throw new Error('Verification code expired or invalid. Please log in again.');
        }

        throw error;
      }

      console.log("[AUTH_TRACE] verifyOtp - Code Verified. Authorizing Session Access...");
      
      // SAFETY DELAY: Wait for auth session to propagate across all internal listeners
      // to avoid race conditions with the next database requests.
      await new Promise(r => setTimeout(r, PROPAGATION_DELAY_MS));

      let sessionToUse = verifyData.session;
      if (!sessionToUse) {
        const { data: sessionWrap } = await supabase.auth.getSession();
        sessionToUse = sessionWrap.session ?? null;
      }
      let userToUse: User | null = sessionToUse?.user ?? null;
      if (!userToUse && verifyData && typeof verifyData === 'object' && 'user' in verifyData && verifyData.user) {
        userToUse = verifyData.user;
      }
      if (!userToUse) userToUse = user;

      if (!userToUse) {
        console.error("[AUTH_TRACE] verifyOtp - Identity lost after verification.");
        throw new Error("IDENT_RESOLVE_FAULT: Identity lost after verification.");
      }

      // Check if user has MFA setup enabled
      const { data: profileCheck, error: pCheckErr } = await supabase
        .from('profiles')
        .select('mfa_enabled')
        .eq('id', userToUse.id)
        .maybeSingle();

      if (pCheckErr) {
        console.error("[AUTH_TRACE] verifyOtp - profile check error:", pCheckErr);
      }

      const mfaEnabled = profileCheck?.mfa_enabled === true;

      if (!mfaEnabled) {
        console.log("[AUTH_TRACE] verifyOtp - Unmigrated profile. Routing to mandatory MFA setup.");
        setAuthStep('mfa_setup');
        setPendingMfa(true);
        setHandshakeComplete(false);
        handshakeCompleteRef.current = false;
        authStepRef.current = 'mfa_setup';
        
        // Clean up OTP storage
        sessionStorage.removeItem('cc_otp_email');
        setStepLoading(false);
        setAuthLoading(false);
        handshakeActive.current = false;
        return;
      }

      // SUCCESS — clear MFA via server RPC only (client cannot set pending_mfa=false)
      console.log("[AUTH_TRACE] verifyOtp - Finalizing MFA via server...");
      await completeMfaVerification();

      console.log("[AUTH_TRACE] verifyOtp - Syncing final profile for:", userToUse.id);
      let finalProfile: DatabaseProfile | null = null;
      let retryCount = 0;
      const MAX_RETRIES = 3;

      while (retryCount < MAX_RETRIES) {
        const profileStartTime = performance.now();
        try {
          const { data, error: profileFetchError } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userToUse.id)
            .maybeSingle();
          
          console.log(`[AUTH_TRACE] verifyOtp - Profile fetch (Attempt ${retryCount + 1}) finished in ${Math.round(performance.now() - profileStartTime)}ms`);

          if (profileFetchError) throw profileFetchError;
          if (data) {
            finalProfile = data as DatabaseProfile;
            break;
          }
          
          // If data is null, the profile might still be creating in the backend
          console.warn(`[AUTH_TRACE] verifyOtp - Profile not found yet. Retrying in ${500 * (retryCount + 1)}ms...`);
        } catch (fErr) {
          console.error(`[AUTH_TRACE] verifyOtp - Profile fetch attempt ${retryCount + 1} failed:`, fErr);
        }
        
        retryCount++;
        if (retryCount < MAX_RETRIES) {
          await new Promise(r => setTimeout(r, 500 * retryCount));
        }
      }

      if (!finalProfile) {
        console.error("[AUTH_TRACE] verifyOtp - FAILED to sync profile after retries. Forcing re-authentication.");
        handshakeActive.current = false;
        sessionStorage.removeItem('cc_otp_email');
        setError("Could not load your profile after verification. Please sign in again.");
        setAuthStep("idle");
        setHandshakeComplete(false);
        handshakeCompleteRef.current = false;
        authStepRef.current = "idle";
        setPendingMfa(false);
        await supabase.auth.signOut();
        purgeAuthStorage();
        setSession(null);
        setUser(null);
        setProfile(null);
        setAuthLoading(false);
        setStepLoading(false);
        navigate("/login", { replace: true, state: { reason: "profile_sync_failed" } });
        return;
      }

      // Clean up OTP storage
      sessionStorage.removeItem('cc_otp_email');

      const targetRoute = finalProfile.is_admin ? "/admin" : "/dashboard";
      
      // --- ATOMIC COMMIT ---
      console.log("[AUTH_TRACE] verifyOtp - Committing session state...");
      
      if (sessionToUse) setSession(sessionToUse);
      setUser(userToUse);
      setProfile(finalProfile);
      setPendingMfa(false);
      
      // Refs for immediate listener safety
      authStepRef.current = 'complete';
      handshakeCompleteRef.current = true;
      
      // UI States
      setAuthStep('complete');
      setHandshakeComplete(true);
      
      // Release loading locks AFTER state commit
      setAuthLoading(false);
      setStepLoading(false);

      console.log("[AUTH_TRACE] verifyOtp - HANDSHAKE COMPLETE. REDIRECTING TO:", targetRoute);

      navigate(targetRoute, { replace: true });
      queueMicrotask(() => {
        handshakeActive.current = false;
        console.log("[AUTH_TRACE] verifyOtp - Handshake lock RELEASED.");
      });
      
    } catch (err: any) {
      console.error("[AUTH_TRACE] verifyOtp - Fatal Error:", err);
      setError(err.message ?? 'OTP_VERIFY_FAULT');
      setAuthStep('otp_sent'); // Keep user on OTP screen for retry
      handshakeActive.current = false;
      throw err;
    } finally {
      setStepLoading(false);
      setAuthLoading(false);
    }
  };

  const initiateMfaSetup = async () => {
    setError(null);
    setStepLoading(true);
    try {
      const data = await initiateMfaSetupApi();
      setMfaSetupData(data);
      return data;
    } catch (err: any) {
      console.error("[AUTH] MFA Setup initiation failed:", err);
      setError(err.message || "Failed to initiate MFA setup.");
      throw err;
    } finally {
      setStepLoading(false);
    }
  };

  const finalizeMfaSetup = async (code: string, secret: string, recoveryCodes: string[]) => {
    setError(null);
    setStepLoading(true);
    try {
      await verifyMfaCodeApi(code, 'setup');
      setMfaSetupData(null);
      
      await refreshProfile();
      
      setAuthStep('complete');
      setHandshakeComplete(true);
      setPendingMfa(false);
    } catch (err: any) {
      console.error("[AUTH] MFA Setup finalization failed:", err);
      setError(err.message || "Invalid setup code. Scan QR again.");
      throw err;
    } finally {
      setStepLoading(false);
    }
  };

  const verifyTotpCode = async (code: string) => {
    setError(null);
    setStepLoading(true);
    try {
      await verifyMfaCodeApi(code, 'login');
      
      await refreshProfile();
      
      setAuthStep('complete');
      setHandshakeComplete(true);
      setPendingMfa(false);
      
      sessionStorage.removeItem('cc_otp_email');
    } catch (err: any) {
      console.error("[AUTH] TOTP login verification failed:", err);
      setError(err.message || "Invalid authenticator code. Check your device clock.");
      throw err;
    } finally {
      setStepLoading(false);
    }
  };

  const logout = async () => {
    try {
      console.log("[AUTH] Initiating terminal sign-out sequence.");
      await supabase.auth.signOut();
    } catch (err) {
      console.error("[AUTH] Sign-out protocol warning:", err);
      // We continue to clear local state even if server-side signout fails
      // to ensure the UI doesn't hang in an inconsistent state.
    } finally {
      purgeAuthStorage();
      awaitingCaptchaAfterPasswordRef.current = false;
      setHandshakeComplete(false);
      setSession(null); 
      setUser(null); 
      setProfile(null);
      setPendingMfa(false); 
      setAuthStep('idle'); 
      setError(null);
      handshakeActive.current = false;
    }
  };

  const abortHandshake = async () => {
    console.log("[AUTH] Aborting handshake and purging session.");
    handshakeActive.current = false;
    setStepLoading(false);
    await logout();
    // setAuthStep('idle') is redundant as logout() handles it
  };

  const signUp = async (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: {
          data: {
            full_name: fullName,
            role: role,
            phone: phone,
            ncs_id: ncsId,
            referral_code_used: referralCode
          }
        }
      });
      return { error, user: data.user };
    } catch (err: any) {
      return { error: err, user: null };
    }
  };

  const refreshProfile = async () => {
    if (!user?.id) return;
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) throw error;
      if (data) {
        setProfile(data as DatabaseProfile);
        setPendingMfa(data.pending_mfa === true);
      }
    } catch (err) {
      console.error("[AUTH] Profile refresh failed:", err);
    }
  };

  const optimisticUpdateCredits = (newCredits: number) => {
    if (profile) setProfile({ ...profile, credits: newCredits });
  };

  // --- Idle Timeout ---
  useEffect(() => {
    if (authStep !== 'complete') return;

    let warnTimer:    ReturnType<typeof setTimeout>;
    let logoutTimer:  ReturnType<typeof setTimeout>;

    const reset = () => {
      clearTimeout(warnTimer);
      clearTimeout(logoutTimer);
      setIdleWarning(false);
      // Warn at 55 minutes of inactivity
      warnTimer   = setTimeout(() => setIdleWarning(true),          55 * 60 * 1000);
      logoutTimer = setTimeout(() => {
        logout().catch(console.error).finally(() => {
          navigate('/login', { state: { reason: 'idle_timeout' } });
        });
      }, 60 * 60 * 1000);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, reset, { passive: true }));
    reset();

    return () => {
      clearTimeout(warnTimer);
      clearTimeout(logoutTimer);
      events.forEach(e => window.removeEventListener(e, reset));
    };
  }, [authStep, navigate]);

  return (
    <AuthContext.Provider value={{
      session, user, profile, authLoading, stepLoading, pendingMfa, authStep, handshakeComplete, error, idleWarning,
      mfaSetupData, verifyTotpCode, initiateMfaSetup, finalizeMfaSetup,
      loginThroughPassword, completeLoginWithPasswordAndOtp, sendLoginOtp, verifyOtp, logout, abortHandshake, signUp, refreshProfile, optimisticUpdateCredits
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};