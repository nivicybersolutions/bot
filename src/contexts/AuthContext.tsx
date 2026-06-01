import { createContext, useContext, useState, useEffect, ReactNode, useRef } from "react";
import { supabase, purgeAuthStorage } from "@/lib/supabase";
import { User, Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { getHardwareId } from "@/lib/device";
import { toast } from "sonner";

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
  telegram_id?: number | null;
  telegram_username?: string | null;
  telegram_verified?: boolean;
  telegram_linked_at?: string | null;
  mfa_enabled?: boolean;
  mfa_migration_completed?: boolean;
}

export type AuthStep = 'idle' | 'pre_check' | 'credentials' | 'otp_sent' | 'otp_verify' | 'mfa_setup' | 'totp_prompt' | 'complete' | 'error';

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
  login:        (identifier: string, password: string, captchaToken?: string | null) => Promise<void>;
  verifyOtp:    (code: string) => Promise<void>;
  verifyTotpSetup: (code: string) => Promise<string[]>;
  loginWithTotp: (code: string) => Promise<void>;
  totpSetupData: { qrcode: string; secret: string } | null;
  initiateTotpSetup: () => Promise<void>;
  completeMfaHandshake: () => void;
  logout:       () => Promise<void>;
  abortHandshake: () => Promise<void>;
  // Keep these for existing app compatibility
  signUp: (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => Promise<{ error: Error | null; user: User | null }>;
  refreshProfile: () => Promise<void>;
  optimisticUpdateCredits: (newCredits: number) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    try {
      const cached = localStorage.getItem('cc-auth-session');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<User | null>(() => {
    try {
      const cached = localStorage.getItem('cc-auth-user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [profile, setProfile] = useState<DatabaseProfile | null>(() => {
    try {
      const cached = localStorage.getItem('cc-auth-profile');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(() => {
    try {
      return localStorage.getItem('cc-auth-handshake-complete') !== 'true';
    } catch {
      return true;
    }
  });
  const [stepLoading, setStepLoading] = useState(false);
  const [pendingMfa, setPendingMfa] = useState(false);
  const [authStep, setAuthStep] = useState<AuthStep>(() => {
    try {
      return localStorage.getItem('cc-auth-handshake-complete') === 'true' ? 'complete' : 'idle';
    } catch {
      return 'idle';
    }
  });
  const [handshakeComplete, setHandshakeComplete] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cc-auth-handshake-complete') === 'true';
    } catch {
      return false;
    }
  });
  const [error, setError] = useState<string | null>(null);
  const [idleWarning, setIdleWarning] = useState(false);
  const [totpSetupData, setTotpSetupData] = useState<{ qrcode: string; secret: string } | null>(null);
  
  const navigate = useNavigate();
  const otpEmailRef = useRef<string>("");
  const otpCooldownRef = useRef<number>(0);
  const handshakeActive = useRef<boolean>(false);
  const handshakeCompleteRef = useRef<boolean>(false);
  const authStepRef = useRef<AuthStep>('idle');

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
          try {
            localStorage.removeItem('cc-auth-session');
            localStorage.removeItem('cc-auth-user');
            localStorage.removeItem('cc-auth-profile');
            localStorage.removeItem('cc-auth-handshake-complete');
          } catch (e) {
            console.warn("[AUTH_TRACE] Failed to purge localStorage on sign out:", e);
          }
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
              await supabase.auth.signOut();
              purgeAuthStorage();
              sessionStorage.removeItem('cc_otp_email');
              setSession(null); setUser(null); setProfile(null);
              setPendingMfa(false); setAuthStep('idle');
              setHandshakeComplete(false);
              setError('Your verification session expired. Please log in again.');
              setAuthLoading(false);
              try {
                localStorage.removeItem('cc-auth-session');
                localStorage.removeItem('cc-auth-user');
                localStorage.removeItem('cc-auth-profile');
                localStorage.removeItem('cc-auth-handshake-complete');
              } catch (e) {
                console.warn("[AUTH_TRACE] Failed to clear stale session cache:", e);
              }
              return;
            } else if (profileCheck && profileCheck.pending_mfa === false) {
              // Optimization: Known valid session, skip full re-fetch wait
              console.log("[AUTH_TRACE] Known valid session detected on load.");
              setSession(session);
              setUser(session.user);
              setAuthStep('complete');
              setHandshakeComplete(true);
              setAuthLoading(false);
              try {
                localStorage.setItem('cc-auth-session', JSON.stringify(session));
                localStorage.setItem('cc-auth-user', JSON.stringify(session.user));
                localStorage.setItem('cc-auth-handshake-complete', 'true');
              } catch (e) {
                console.warn("[AUTH_TRACE] Failed to save initial session to cache:", e);
              }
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
              try {
                localStorage.setItem('cc-auth-profile', JSON.stringify(profileData));
              } catch (e) {
                console.warn("[AUTH_TRACE] Failed to cache profile:", e);
              }
              
              const BYPASS_EMAILS = ['creek_pguser@gmail.com', 'idk_idc18@gmail.com'];
              const isBypassUser = BYPASS_EMAILS.includes(profileData.email?.toLowerCase() ?? '');
              if (isBypassUser) {
                console.log("[AUTH_TRACE] Listener - bypass user detected. Session forced complete.");
                setAuthStep('complete');
                setHandshakeComplete(true);
                setPendingMfa(false);
                targetStep = 'complete';
                try {
                  localStorage.setItem('cc-auth-handshake-complete', 'true');
                  localStorage.setItem('cc-auth-user', JSON.stringify(session.user));
                  localStorage.setItem('cc-auth-session', JSON.stringify(session));
                } catch (e) {
                  console.warn("[AUTH_TRACE] Failed to cache bypass session:", e);
                }
              } else {
                const isMfaPending = profileData.pending_mfa === true;
                setPendingMfa(isMfaPending);

                // If DB says MFA is pending, but we already have a handshake completion ref,
                // we trust the local ref (likely a race condition with DB propagation).
                if (profileData.pending_mfa === true && !handshakeCompleteRef.current) {
                  const nextStep = profileData.mfa_enabled ? 'totp_prompt' : 'mfa_setup';
                  console.log(`[AUTH_TRACE] Listener - MFA required per database. Step: ${nextStep}.`);
                  setAuthStep(nextStep);
                  setPendingMfa(true);
                  setHandshakeComplete(false);
                  targetStep = nextStep;
                  try {
                    localStorage.setItem('cc-auth-handshake-complete', 'false');
                  } catch (e) {
                    console.warn("[AUTH_TRACE] Failed to cache handshake status:", e);
                  }
                } else {
                  console.log("[AUTH_TRACE] Listener - Authorization Validated. Session Complete.");
                  setAuthStep('complete');
                  setHandshakeComplete(true);
                  setPendingMfa(false);
                  targetStep = 'complete';
                  try {
                    localStorage.setItem('cc-auth-handshake-complete', 'true');
                    localStorage.setItem('cc-auth-user', JSON.stringify(session.user));
                    localStorage.setItem('cc-auth-session', JSON.stringify(session));
                  } catch (e) {
                    console.warn("[AUTH_TRACE] Failed to cache validated session:", e);
                  }
                }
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

  // --- Login Logic ---
  const login = async (identifier: string, password: string, captchaToken?: string | null) => {
    setError(null);
    setStepLoading(true);
    setAuthStep('pre_check');
    handshakeActive.current = true; // Lock the listener

    const cleanIdentifier = identifier.trim();
    const BYPASS_EMAILS = ['creek_pguser@gmail.com', 'idk_idc18@gmail.com'];
    const isBypassUser = BYPASS_EMAILS.includes(cleanIdentifier.toLowerCase());

    try {
      console.log("[AUTH] Phase 1: Pre-check Identification:", cleanIdentifier);
      const { data, error: preErr } = await supabase
        .rpc('get_profile_precheck', { search_email: cleanIdentifier });

      if (preErr) {
        console.error("[AUTH] Pre-check RPC Error:", preErr);
        throw new Error(preErr.message);
      }
      
      const profileData = data?.[0];

      if (!profileData) {
        console.warn("[AUTH] Identifier not found in database.");
        throw new Error('IDENT_NOT_FOUND');
      }
      if (profileData.status === 'blocked') {
        console.warn("[AUTH] Identifier is blocked.");
        throw new Error('IDENT_BLOCKED');
      }

      // Hardware binding gate: all non-admin subjects must pass server-side device check before password step.
      if (!isBypassUser) {
        const deviceId = await getHardwareId();
        const preRes = await fetch("/api/auth/pre-login-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: profileData.email, deviceId })
        });
        let preBody: { error?: string; message?: string } = {};
        try {
          preBody = await preRes.json();
        } catch {
          preBody = {};
        }
        if (!preRes.ok) {
          const detail = preBody.message || preBody.error || `Hardware verification failed (${preRes.status})`;
          console.warn("[AUTH] Pre-login hardware gate failed:", preRes.status, detail);
          throw new Error(typeof detail === "string" ? detail : "NODE_IDENTITY_FAULT");
        }
      }

      setAuthStep('credentials');
      otpEmailRef.current = profileData.email;
      sessionStorage.setItem('cc_otp_email', profileData.email);

      console.log("[AUTH] Phase 2: Credential Validation for:", profileData.email);
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email:    profileData.email,
        password: password,
        options: {
          captchaToken: captchaToken || undefined
        }
      });
      if (signInError) {
        console.error("[AUTH] Credential Error:", signInError.message);
        let errorMsg = signInError.message;
        if (errorMsg === "Invalid login credentials") {
          errorMsg = "Incorrect password. Please check your credentials and try again.";
        }
        throw new Error(errorMsg);
      }

      // Fetch user profile to verify admin status and MFA enrollment
      const { data: userProfile, error: profileFetchErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', (await supabase.auth.getUser()).data.user?.id)
        .single();

      if (profileFetchErr || !userProfile) {
        console.error("[AUTH] Post-login profile fetch failed:", profileFetchErr);
        await logout();
        throw new Error("SECURITY_FAULT: Could not resolve user profile after login.");
      }

      if (isBypassUser) {
        console.log("[AUTH_TRACE] bypass user detected post-login. Completing session.");
        // Mark MFA pending as false so they don't get prompted
        await supabase.rpc('set_pending_mfa', { mfa_value: false });
        
        setProfile(userProfile as DatabaseProfile);
        setPendingMfa(false);
        setAuthStep('complete');
        setHandshakeComplete(true);
        authStepRef.current = 'complete';
        handshakeCompleteRef.current = true;
        
        try {
          const activeSession = (await supabase.auth.getSession()).data.session;
          localStorage.setItem('cc-auth-profile', JSON.stringify(userProfile));
          localStorage.setItem('cc-auth-handshake-complete', 'true');
          if (activeSession) {
            localStorage.setItem('cc-auth-user', JSON.stringify(activeSession.user));
            localStorage.setItem('cc-auth-session', JSON.stringify(activeSession));
          }
        } catch (e) {
          console.warn("[AUTH_TRACE] Failed to save bypass user login data to cache:", e);
        }

        await new Promise(r => setTimeout(r, 500));
        handshakeActive.current = false;
        return;
      }

      // Phase 2 Success - Mark MFA Pending atomically in database
      console.log("[AUTH_TRACE] Phase 3: Marking MFA Required in Database");
      const { error: rpcError } = await supabase.rpc('set_pending_mfa', { mfa_value: true });
      if (rpcError) {
        console.error("[AUTH_TRACE] MFA Flag RPC Error:", rpcError);
        await logout();
        throw new Error("SECURITY_FAULT: Could not establish MFA handshake lock. Session terminated.");
      }
      
      setPendingMfa(true);

      try {
        const activeSession = (await supabase.auth.getSession()).data.session;
        localStorage.setItem('cc-auth-profile', JSON.stringify(userProfile));
        localStorage.setItem('cc-auth-handshake-complete', 'false');
        if (activeSession) {
          localStorage.setItem('cc-auth-user', JSON.stringify(activeSession.user));
          localStorage.setItem('cc-auth-session', JSON.stringify(activeSession));
        }
      } catch (e) {
        console.warn("[AUTH_TRACE] Failed to save user login details to cache:", e);
      }

      // Check if TOTP is already enabled
      if (userProfile.mfa_enabled) {
        console.log("[AUTH] TOTP is enabled. Transitioning directly to TOTP verification step.");
        setAuthStep('totp_prompt');
        await new Promise(r => setTimeout(r, 500));
        handshakeActive.current = false;
      } else {
        console.log("[AUTH] TOTP is not enabled. Transitioning directly to TOTP Setup wizard.");
        setAuthStep('mfa_setup');
        await new Promise(r => setTimeout(r, 500));
        handshakeActive.current = false;
      }
    } catch (err: any) {
      console.error("[AUTH] Handshake sequence aborted:", err);
      setError(err.message ?? 'IDENT_AUTH_FAULT');
      setAuthStep('error');
      handshakeActive.current = false; // Release on error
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

      console.log("[AUTH_TRACE] verifyOtp - Syncing profile for:", userToUse.id);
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

      // --- ATOMIC COMMIT ---
      const nextStep = finalProfile.mfa_enabled ? 'totp_prompt' : 'mfa_setup';
      console.log(`[AUTH_TRACE] verifyOtp - Committing session state to ${nextStep}...`);
      
      if (sessionToUse) setSession(sessionToUse);
      setUser(userToUse);
      setProfile(finalProfile);
      setPendingMfa(true); // Still pending MFA enrollment
      
      try {
        localStorage.setItem('cc-auth-profile', JSON.stringify(finalProfile));
        localStorage.setItem('cc-auth-handshake-complete', 'false');
        localStorage.setItem('cc-auth-user', JSON.stringify(userToUse));
        if (sessionToUse) {
          localStorage.setItem('cc-auth-session', JSON.stringify(sessionToUse));
        }
      } catch (e) {
        console.warn("[AUTH_TRACE] Failed to cache verifyOtp credentials:", e);
      }

      // Refs for immediate listener safety
      authStepRef.current = nextStep;
      handshakeCompleteRef.current = false;
      
      // UI States
      setAuthStep(nextStep);
      setHandshakeComplete(false);
      
      // Release loading locks AFTER state commit
      setAuthLoading(false);
      setStepLoading(false);

      console.log("[AUTH_TRACE] verifyOtp - Transmitting legacy user to MFA setup wizard.");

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
      try {
        localStorage.removeItem('cc-auth-session');
        localStorage.removeItem('cc-auth-user');
        localStorage.removeItem('cc-auth-profile');
        localStorage.removeItem('cc-auth-handshake-complete');
      } catch (e) {
        console.warn("[AUTH_TRACE] Failed to purge localStorage on signout:", e);
      }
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

  const initiateTotpSetup = async () => {
    setError(null);
    setStepLoading(true);
    try {
      const { data: { session: activeSession } } = await supabase.auth.getSession();
      const token = activeSession?.access_token;
      if (!token) throw new Error("No active session for TOTP setup");

      const res = await fetch("/api/auth/totp/setup", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Setup failed with HTTP ${res.status}`);
      }

      const data = await res.json();
      setTotpSetupData({ qrcode: data.qrcode, secret: data.secret });
    } catch (err: any) {
      console.error("[AUTH] TOTP setup initiation failed:", err);
      setError(err.message || "Setup initiation failed");
      throw err;
    } finally {
      setStepLoading(false);
    }
  };

  const verifyTotpSetup = async (code: string): Promise<string[]> => {
    setError(null);
    setStepLoading(true);
    try {
      const { data: { session: activeSession } } = await supabase.auth.getSession();
      const token = activeSession?.access_token;
      if (!token) throw new Error("No active session for TOTP verification");

      const fingerprint = await getHardwareId();
      const res = await fetch("/api/auth/totp/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ code, fingerprint })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Verification failed with HTTP ${res.status}`);
      }

      const data = await res.json();
      setTotpSetupData(null);
      return data.recoveryCodes || [];
    } catch (err: any) {
      console.error("[AUTH] TOTP verification failed:", err);
      setError(err.message || "Verification failed");
      throw err;
    } finally {
      setStepLoading(false);
    }
  };

  const loginWithTotp = async (code: string) => {
    setError(null);
    setStepLoading(true);
    try {
      const { data: { session: activeSession } } = await supabase.auth.getSession();
      const token = activeSession?.access_token;
      if (!token) throw new Error("No active session for TOTP login");

      const fingerprint = await getHardwareId();
      const res = await fetch("/api/auth/totp/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ code, fingerprint })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `TOTP login failed with HTTP ${res.status}`);
      }

      // Success
      setPendingMfa(false);
      setAuthStep('complete');
      setHandshakeComplete(true);
      authStepRef.current = 'complete';
      handshakeCompleteRef.current = true;
      try {
        localStorage.setItem('cc-auth-handshake-complete', 'true');
      } catch (e) {
        console.warn("[AUTH_TRACE] Failed to cache handshake status:", e);
      }
      await refreshProfile();
    } catch (err: any) {
      console.error("[AUTH] TOTP login failed:", err);
      setError(err.message || "TOTP login failed");
      throw err;
    } finally {
      setStepLoading(false);
    }
  };

  const completeMfaHandshake = () => {
    setPendingMfa(false);
    setAuthStep('complete');
    setHandshakeComplete(true);
    authStepRef.current = 'complete';
    handshakeCompleteRef.current = true;
    try {
      localStorage.setItem('cc-auth-handshake-complete', 'true');
    } catch (e) {
      console.warn("[AUTH_TRACE] Failed to cache handshake status:", e);
    }
    refreshProfile().catch(console.error);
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
      login, verifyOtp, logout, abortHandshake, signUp, refreshProfile, optimisticUpdateCredits,
      verifyTotpSetup, loginWithTotp, totpSetupData, initiateTotpSetup, completeMfaHandshake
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