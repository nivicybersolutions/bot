import { createContext, useContext, useState, useEffect, ReactNode, useRef } from "react";
import { supabase, purgeAuthStorage } from "@/lib/supabase";
import { User, Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";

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

export type AuthStep = 'idle' | 'pre_check' | 'credentials' | 'otp_sent' | 'otp_verify' | 'complete' | 'error';

interface AuthContextValue {
  session:      Session | null;
  user:         User | null;
  profile:      DatabaseProfile | null;
  authLoading:  boolean;   // true ONLY until first onAuthStateChange resolves
  stepLoading:  boolean;   // true during active handshake step
  pendingMfa:   boolean;   // true between Phase 2 success and Phase 4 OTP verify
  authStep:     AuthStep;
  error:        string | null;
  idleWarning:  boolean;
  login:        (identifier: string, password: string) => Promise<void>;
  verifyOtp:    (code: string) => Promise<void>;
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
  const [error, setError] = useState<string | null>(null);
  const [idleWarning, setIdleWarning] = useState(false);
  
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
    authStepRef.current = authStep;
  }, [authStep]);

  // --- Auth State Change Handler ---
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log(`[AUTH_TRACE] Event: ${event}`, { 
        hasSession: !!session, 
        handshakeActive: handshakeActive.current,
        handshakeComplete: handshakeCompleteRef.current,
        currentStep: authStepRef.current,
        authLoading,
        pendingMfa 
      });

      try {
        if (event === 'SIGNED_OUT') {
          console.log("[AUTH] Global Sign Out Detected.");
          setSession(null); setUser(null); setProfile(null);
          setPendingMfa(false); setAuthStep('idle');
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
              console.warn("[AUTH] Stale verification session detected on refresh. Terminating for safety.");
              await supabase.auth.signOut();
              purgeAuthStorage();
              sessionStorage.removeItem('cc_otp_email');
              setSession(null); setUser(null); setProfile(null);
              setPendingMfa(false); setAuthStep('idle');
              setError('Your verification session expired. Please log in again.');
              setAuthLoading(false);
              return;
            }
          }

          // PHASE 2: Handshake & Navigation Protection
          if (event === 'SIGNED_IN') {
            if (handshakeCompleteRef.current) {
              console.log("[AUTH] Navigation in progress. Suppressing duplicate SIGNED_IN event.");
              return;
            }
            if (handshakeActive.current) {
              console.log("[AUTH_TRACE] Handshake active suppression. Setting session/user and returning.");
              setSession(session);
              setUser(session.user);
              return;
            }
          }

          // PHASE 3: Standard Profile Sync
          const { data: profileData, error: profileErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          if (profileErr) console.error("[AUTH] Listener Profile Sync Error:", profileErr);

          setSession(session);
          setUser(session.user);
          
          if (profileData) {
            setProfile(profileData as DatabaseProfile);
            const isMfaPending = profileData.pending_mfa === true;
            setPendingMfa(isMfaPending);

            console.log("[AUTH] Listener Sync:", { isMfaPending, currentStep: authStepRef.current });

            if (isMfaPending) {
              const savedEmail = getOtpEmail();
              otpEmailRef.current = savedEmail;
              
              if (authStepRef.current !== 'otp_verify' && authStepRef.current !== 'otp_sent') {
                console.log("[AUTH] Restoring OTP Challenge State for:", savedEmail);
                setAuthStep('otp_sent');
              }
            } else if (!handshakeActive.current) {
              console.log("[AUTH] Authorization Validated. Session Complete.");
              setAuthStep('complete');
            }
          }
        }
      } catch (err) {
        console.error("[AUTH] Listener Critical Fault:", err);
      } finally {
        setAuthLoading(false);
        // Safety: If authStep is complete, ensure loading is resolved
        if (authStepRef.current === 'complete') {
          setStepLoading(false);
        }
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // --- Login Logic ---
  const login = async (identifier: string, password: string) => {
    setError(null);
    setStepLoading(true);
    setAuthStep('pre_check');
    handshakeActive.current = true; // Lock the listener

    const cleanIdentifier = identifier.trim();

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

      setAuthStep('credentials');
      otpEmailRef.current = profileData.email;
      sessionStorage.setItem('cc_otp_email', profileData.email);

      console.log("[AUTH] Phase 2: Credential Validation for:", profileData.email);
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email:    profileData.email,
        password: password,
      });
      if (signInError) {
        console.error("[AUTH] Credential Error:", signInError.message);
        throw new Error(signInError.message);
      }

      // Phase 2 Success - Mark MFA Pending atomically
      console.log("[AUTH] Phase 3: Marking MFA Required in Database");
      const { error: rpcError } = await supabase.rpc('set_pending_mfa', { mfa_value: true });
      if (rpcError) {
        console.error("[AUTH] MFA Flag RPC Error:", rpcError);
        // CRITICAL: If we cannot mark MFA as pending in the database, we MUST NOT proceed
        // as the session might be bypassable on refresh.
        await logout();
        throw new Error("SECURITY_FAULT: Could not establish MFA handshake lock. Session terminated.");
      }
      
      // Dispatch OTP
      console.log("[AUTH] Phase 4: Dispatching Security Challenge to:", profileData.email);
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: profileData.email,
        options: { 
          shouldCreateUser: false,
        }
      });
      
      if (otpError) {
        console.error("[AUTH] Security Challenge Dispatch Failure:", otpError);
        throw otpError;
      }

      console.log("[AUTH] Handshake Step: OTP_SENT. Awaiting verification.");
      
      // Small delay to ensure DB consistency before releasing lock
      await new Promise(r => setTimeout(r, 500));
      
      setAuthStep('otp_sent');
      handshakeActive.current = false; // Release lock so listener can handle refreshes
    } catch (err: any) {
      console.error("[AUTH] Handshake sequence aborted:", err);
      setError(err.message ?? 'IDENT_AUTH_FAULT');
      setAuthStep('error');
      handshakeActive.current = false; // Release on error
      throw err; 
    } finally {
      setStepLoading(false);
    }
  };

  // --- OTP Verification ---
  const verifyOtp = async (code: string) => {
    setError(null);
    setStepLoading(true);
    setAuthStep('otp_verify');
    handshakeActive.current = true;

    try {
      const emailToVerify = getOtpEmail();
      if (!emailToVerify) {
        throw new Error("IDENT_RESOLVE_FAULT: No email identity found for verification.");
      }
      
      console.log("[AUTH] Final Phase: Verifying Security Challenge for", emailToVerify);
      
      const { data: verifyData, error } = await supabase.auth.verifyOtp({
        email: emailToVerify,
        token: code,
        type:  'email',
      });
      
      if (error) {
        console.error("[AUTH] Security Code Rejected:", error);
        
        // Handle Token Expiry/Invalidity (403 or specific messages)
        if (error.message.includes('expired') || error.message.includes('invalid') || error.status === 403) {
          console.warn("[AUTH_TRACE] Token critical failure. Forcing full reset.");
          await supabase.auth.signOut();
          purgeAuthStorage();
          sessionStorage.removeItem('cc_otp_email');
          setSession(null); setUser(null); setProfile(null);
          setPendingMfa(false); setAuthStep('idle');
          setError('Verification code expired or invalid. Please log in again.');
          return;
        }

        throw error;
      }

      console.log("[AUTH_TRACE] Code Verified. Authorizing Session Access...");
      
      // SUCCESS — clear MFA flag in DB
      await supabase.rpc('set_pending_mfa', { mfa_value: false });

      // PHASE 4: Immediate Profile Hydration & Navigation
      // Use verifyData directly to avoid redundant getSession() call
      const sessionToUse = verifyData.session;
      const userToUse = sessionToUse?.user || user;

      if (!userToUse) {
        console.error("[AUTH_TRACE] Terminal Fault: Identity lost after verification.");
        throw new Error("IDENT_RESOLVE_FAULT: Identity lost after verification.");
      }

      console.log("[AUTH_TRACE] Syncing final clearance profile for:", userToUse.email);
      const { data: finalProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userToUse.id)
        .maybeSingle();

      // Clean up OTP storage
      sessionStorage.removeItem('cc_otp_email');

      const targetRoute = finalProfile?.is_admin ? '/admin' : '/dashboard';
      console.log("[AUTH_TRACE] FINALIZING STATE: authStep=complete, pendingMfa=false, route=", targetRoute);
      
      // Set these BEFORE clearing handshakeActive to ensure listener doesn't fight us
      setProfile(finalProfile as DatabaseProfile);
      setPendingMfa(false);
      setAuthStep('complete');
      if (sessionToUse) setSession(sessionToUse);
      setUser(userToUse);
      
      handshakeCompleteRef.current = true;
      handshakeActive.current = false; 

      console.log("[AUTH_TRACE] HANDSHAKE COMPLETE. REDIRECTING TO:", targetRoute);
      
      // Hard redirect fallback to ensure we move even if React is sluggish
      setTimeout(() => {
        window.location.replace(targetRoute);
      }, 100);
      
    } catch (err: any) {
      console.error("[AUTH] Verification sequence failed:", err);
      setError(err.message ?? 'OTP_VERIFY_FAULT');
      setAuthStep('otp_sent'); // Keep user on OTP screen for retry
      handshakeActive.current = false;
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
      handshakeCompleteRef.current = false;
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
      warnTimer   = setTimeout(() => setIdleWarning(true),          5 * 60 * 1000);
      logoutTimer = setTimeout(() => {
        logout().catch(console.error).finally(() => {
          navigate('/login', { state: { reason: 'idle_timeout' } });
        });
      }, 10 * 60 * 1000);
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
      session, user, profile, authLoading, stepLoading, pendingMfa, authStep, error, idleWarning,
      login, verifyOtp, logout, abortHandshake, signUp, refreshProfile, optimisticUpdateCredits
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