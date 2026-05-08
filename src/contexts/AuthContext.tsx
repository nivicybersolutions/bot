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
  const handshakeActive = useRef<boolean>(false);
  const authStepRef = useRef<AuthStep>('idle');

  // Sync ref with state for use in listener closures
  useEffect(() => {
    authStepRef.current = authStep;
  }, [authStep]);

  // --- Auth State Change Handler ---
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log(`[AUTH_EVENT] ${event}`, { 
        hasSession: !!session, 
        handshakeActive: handshakeActive.current,
        currentStep: authStepRef.current 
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
          // If we are in the middle of a manual login handshake, 
          // let the login() function control the authStep transitions.
          if (handshakeActive.current && event === 'SIGNED_IN') {
            console.log("[AUTH] Handshake active. Suppressing listener auto-completion.");
            setSession(session);
            setUser(session.user);
            return;
          }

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
              otpEmailRef.current = session.user.email || "";
              // Restore OTP state if needed
              if (authStepRef.current !== 'otp_verify' && authStepRef.current !== 'otp_sent') {
                console.log("[AUTH] Restoring OTP Challenge State.");
                setAuthStep('otp_sent');
              }
            } else if (!handshakeActive.current) {
              // ONLY set complete if no handshake is currently running
              console.log("[AUTH] Authorization Validated. Session Complete.");
              setAuthStep('complete');
            }
          }
        }
      } catch (err) {
        console.error("[AUTH] Listener Critical Fault:", err);
      } finally {
        setAuthLoading(false);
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
      const emailToVerify = otpEmailRef.current || user?.email;
      if (!emailToVerify) {
        throw new Error("IDENT_RESOLVE_FAULT: No email identity found for verification.");
      }
      
      console.log("[AUTH] Final Phase: Verifying Security Challenge for", emailToVerify);
      
      // Added safety timeout to prevent hanging UI
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('PROTOCOL_TIMEOUT: Verification took too long.')), 20000)
      );

      const verificationPromise = supabase.auth.verifyOtp({
        email: emailToVerify,
        token: code,
        type:  'email',
      });

      const result: any = await Promise.race([verificationPromise, timeoutPromise]);
      const { data: verifyData, error } = result;
      
      if (error) {
        console.error("[AUTH] Security Code Rejected:", error);
        throw error;
      }

      console.log("[AUTH] Code Verified. Authorizing Session Access...");
      const { error: rpcError } = await supabase.rpc('set_pending_mfa', { mfa_value: false });
      if (rpcError) console.error("[AUTH] MFA Flag Cleanup Error:", rpcError);

      // Force a profile refetch with safety
      console.log("[AUTH] Syncing final clearance profile...");
      const targetId = user?.id || verifyData?.user?.id;
      if (!targetId) throw new Error("IDENT_RESOLVE_FAULT: Missing user ID after verification.");

      const profilePromise = supabase
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();

      const { data: finalProfile, error: finalErr } = await Promise.race([profilePromise, timeoutPromise]) as any;

      if (finalErr) console.error("[AUTH] Final Sync Error:", finalErr);

      if (finalProfile) {
        setProfile(finalProfile as DatabaseProfile);
        setPendingMfa(false);
        handshakeActive.current = false;
        setAuthStep('complete');
        console.log("[AUTH] HANDSHAKE COMPLETE. ACCESS GRANTED.");
      } else {
        console.warn("[AUTH] Profile sync delayed, assuming valid session.");
        setPendingMfa(false);
        handshakeActive.current = false;
        setAuthStep('complete');
      }
    } catch (err: any) {
      console.error("[AUTH] Verification sequence failed:", err);
      setError(err.message ?? 'OTP_VERIFY_FAULT');
      setAuthStep('otp_sent'); // Revert to OTP entry on failure
      handshakeActive.current = false;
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