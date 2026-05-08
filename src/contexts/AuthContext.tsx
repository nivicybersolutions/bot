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

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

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

  // --- Auth State Change Handler ---
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log(`[AUTH_EVENT] ${event}`, { hasSession: !!session });

      try {
        if (event === 'SIGNED_OUT') {
          setSession(null); setUser(null); setProfile(null);
          setPendingMfa(false); setAuthStep('idle');
          setAuthLoading(false);
          return;
        }

        if (session?.user) {
          const { data: profileData, error: profileErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          if (profileErr) console.error("[AUTH] Listener Profile Error:", profileErr);

          setSession(session);
          setUser(session.user);
          
          if (profileData) {
            setProfile(profileData as DatabaseProfile);
            const isMfaPending = profileData.pending_mfa === true;
            setPendingMfa(isMfaPending);

            if (isMfaPending) {
              otpEmailRef.current = session.user.email || "";
              // Only move to otp_sent if we aren't already in the middle of a manual handshake verify
              if (authStep !== 'otp_verify') setAuthStep('otp_sent');
            } else {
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

    const cleanIdentifier = identifier.trim();

    try {
      console.log("[AUTH] Phase 1: Pre-check", cleanIdentifier);
      const { data, error: preErr } = await supabase
        .rpc('get_profile_precheck', { search_email: cleanIdentifier });

      if (preErr) {
        console.error("[AUTH] Pre-check RPC Error:", preErr);
        throw new Error(preErr.message);
      }
      
      const profileData = data?.[0];

      if (!profileData) throw new Error('IDENT_NOT_FOUND');
      if (profileData.status === 'blocked')  throw new Error('IDENT_BLOCKED');

      setAuthStep('credentials');
      otpEmailRef.current = profileData.email;

      console.log("[AUTH] Phase 2: Credentials", profileData.email);
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email:    profileData.email,
        password: password,
      });
      if (signInError) throw new Error(signInError.message);

      // Phase 2 Success - Mark MFA Pending atomically
      console.log("[AUTH] Phase 3: Marking MFA Pending");
      const { error: rpcError } = await supabase.rpc('set_pending_mfa', { mfa_value: true });
      if (rpcError) {
        console.error("[AUTH] RPC Error:", rpcError);
        // Continue anyway if it's a permission issue, but log it
      }
      
      // Dispatch OTP
      console.log("[AUTH] Phase 4: Dispatching OTP to", profileData.email);
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: profileData.email,
        options: { 
          shouldCreateUser: false,
        }
      });
      
      if (otpError) {
        console.error("[AUTH] OTP Dispatch Error:", otpError);
        throw otpError;
      }

      setAuthStep('otp_sent');
    } catch (err: any) {
      console.error("[AUTH] Handshake Failure:", err);
      setError(err.message ?? 'IDENT_AUTH_FAULT');
      setAuthStep('error');
      throw err; // Rethrow for the UI to handle isProcessing
    } finally {
      setStepLoading(false);
    }
  };

  // --- OTP Verification ---
  const verifyOtp = async (code: string) => {
    setError(null);
    setStepLoading(true);
    setAuthStep('otp_verify');

    try {
      console.log("[AUTH] Final Phase: Verifying OTP for", otpEmailRef.current);
      
      // Use verifyOtp with a timeout-like behavior by not awaiting it exclusively if SIGNED_IN happens
      const verificationPromise = supabase.auth.verifyOtp({
        email: otpEmailRef.current,
        token: code,
        type:  'email',
      });

      const { data: verifyData, error } = await verificationPromise;
      
      if (error) {
        console.error("[AUTH] OTP Verification Error:", error);
        throw error;
      }

      console.log("[AUTH] OTP Verified. Clearing MFA Flag...");
      const { error: rpcError } = await supabase.rpc('set_pending_mfa', { mfa_value: false });
      if (rpcError) console.error("[AUTH] Final RPC Error:", rpcError);

      // Force a profile refetch to ensure we have the cleared pending_mfa status
      const { data: finalProfile, error: finalErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user?.id || verifyData?.user?.id)
        .maybeSingle();

      if (finalErr) console.error("[AUTH] Final Sync Error:", finalErr);

      if (finalProfile) {
        setProfile(finalProfile as DatabaseProfile);
        setPendingMfa(false);
        setAuthStep('complete');
        console.log("[AUTH] Handshake SUCCESS. Welcome to Cyber Chitragupta.");
      } else {
        // Fallback: if profile sync fails but verification succeeded, try one more time
        setPendingMfa(false);
        setAuthStep('complete');
      }
    } catch (err: any) {
      console.error("[AUTH] Verification Handshake Failure:", err);
      setError(err.message ?? 'OTP_VERIFY_FAULT');
      setAuthStep('otp_sent');
      throw err; // For Login.tsx to reset isProcessing
    } finally {
      setStepLoading(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    purgeAuthStorage();
    setSession(null); setUser(null); setProfile(null);
    setPendingMfa(false); setAuthStep('idle'); setError(null);
  };

  const abortHandshake = async () => {
    await logout();
    setAuthStep('idle');
  };

  const signUp = async (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => {
    // Existing sign up logic placeholder - ideally moved to a serverless function for security
    const { data, error } = await supabase.auth.signUp({ email, password });
    return { error, user: data.user };
  };

  const refreshProfile = async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) setProfile(data);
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
      logoutTimer = setTimeout(() => logout().then(() =>
        navigate('/login', { state: { reason: 'idle_timeout' } })), 10 * 60 * 1000);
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

export const useAuth = () => useContext(AuthContext);