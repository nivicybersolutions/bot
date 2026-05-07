import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from "react";
import { supabase, purgeAuthStorage, ensureFreshSession } from "@/lib/supabase";
import { User, Session } from "@supabase/supabase-js";
import { toast } from "sonner";
import { getHardwareId } from "@/lib/device";

export type UserRole = "student" | "law_enforcement" | "digital_forensic";
export type UserLevel = 1 | 2 | 3;
export type UserStatus = "pending" | "active" | "blocked" | "declined";

// ── Auth step enum — single source of truth ──────────────────────────────────
export type AuthStep =
  | 'idle'
  | 'pre_check'
  | 'credentials'
  | 'otp_sent'
  | 'otp_verify'
  | 'complete'
  | 'error'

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
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: DatabaseProfile | null;
  permissions: Record<string, boolean> | null;
  isLoading: boolean;           // Overall auth initialization loading
  stepLoading: boolean;         // Current handshake step loading
  isFetchingProfile: boolean;   // Profile data loading
  authStep: AuthStep;
  error: string | null;
  signInWithPassword: (email: string, password: string) => Promise<{ error: Error | null; user: User | null }>;
  signUp: (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => Promise<{ error: Error | null; user: User | null }>;
  sendOtp: (phone: string) => Promise<{ error: Error | null }>;
  verifyOtp: (phone: string, token: string) => Promise<{ error: Error | null }>;
  logout: () => Promise<void>;
  abortHandshake: () => Promise<void>;
  fetchProfile: (userId: string) => Promise<DatabaseProfile | null>;
  updateProfile: (updates: Partial<DatabaseProfile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  optimisticUpdateCredits: (newCredits: number) => void;
  otpVerified: boolean;
  setOtpVerified: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DatabaseProfile | null>(null);
  const [permissions, setPermissions] = useState<Record<string, boolean> | null>(null);
  
  const [isLoading, setIsLoading] = useState(true);
  const [stepLoading, setStepLoading] = useState(false);
  const [isFetchingProfile, setIsFetchingProfile] = useState(false);
  const [authStep, setAuthStep] = useState<AuthStep>('idle');
  const [error, setError] = useState<string | null>(null);
  
  const [otpVerified, setOtpVerifiedState] = useState<boolean>(() => localStorage.getItem('auth-otp-verified') === 'true');
  const [idleWarningTime, setIdleWarningTime] = useState<number | null>(null);

  const profileRef = useRef<DatabaseProfile | null>(null);
  const fetchPromiseRef = useRef<Promise<DatabaseProfile | null> | null>(null);
  const abortRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const setOtpVerified = useCallback((val: boolean) => {
    console.log(`[AUTH] OTP Status Updated: ${val}`);
    if (val) {
      localStorage.setItem('auth-otp-verified', 'true');
    } else {
      localStorage.removeItem('auth-otp-verified');
    }
    setOtpVerifiedState(val);
  }, []);

  // ── INITIAL HANDSHAKE GATING ──────────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        // Synchronously check for existing session to prevent UI flash
        const { data: { session: initialSession } } = await supabase.auth.getSession();
        
        if (isMounted) {
          if (initialSession?.user) {
            setSession(initialSession);
            setUser(initialSession.user);
            setOtpVerified(true);
            setAuthStep('complete');
            await fetchProfile(initialSession.user.id);
          }
          setIsLoading(false); // Gate unblocked
        }
      } catch (err: any) {
        console.warn("[AUTH] Initial Handshake Protocol Fault:", err.message);
        if (isMounted) setIsLoading(false);
      }
    };

    initAuth();

    const { data: { subscription: authSubscription } } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
      console.log(`[AUTH] Event: ${event}`);
      if (!isMounted) return;

      setSession(currentSession);
      const currentUser = currentSession?.user ?? null;
      setUser(currentUser);

      if (event === 'SIGNED_IN' && currentUser) {
        // 🛡️ MULTI-PHASE PROTECTION: 
        // If we are in the middle of a login handshake (authStep === 'credentials' or 'idle' but form is active),
        // we do NOT auto-verify OTP. The Login.tsx handleLoginSubmit will manage the transition.
        if (localStorage.getItem('auth-otp-verified') === 'true') {
          setOtpVerified(true);
          setAuthStep('complete');
          await fetchProfile(currentUser.id);
        } else {
          // New sign-in detected, stay on credential/pre-check phase in state machine
          // but allow profile fetch to prepare for OTP
          await fetchProfile(currentUser.id);
        }
      } else if (event === 'SIGNED_OUT') {
        setProfile(null);
        setPermissions(null);
        setAuthStep('idle');
        setOtpVerified(false);
        localStorage.removeItem('auth-otp-verified');
      }
      
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      authSubscription.unsubscribe();
    };
  }, [setOtpVerified]);

  // ── REALTIME PROFILE SUBSCRIPTION ──────────────────────────────────────────
  useEffect(() => {
    if (!user?.id) return;

    let isSubMounted = true;
    let lastUpdateTime = 0;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const setupSubscription = () => {
      if (channel) supabase.removeChannel(channel);
      channel = supabase
        .channel(`profile-updates-${user.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` }, (payload: any) => {
          if (!isSubMounted) return;
          const now = Date.now();
          if (now - lastUpdateTime > 300) {
            lastUpdateTime = now;
            setProfile(prev => prev ? { ...prev, ...payload.new } : payload.new);
          }
        })
        .subscribe();
    };

    setupSubscription();
    return () => { isSubMounted = false; if (channel) supabase.removeChannel(channel); };
  }, [user?.id]);

  // ── CORE METHODS ───────────────────────────────────────────────────────────
  const fetchProfile = async (userId: string) => {
    if (fetchPromiseRef.current) return fetchPromiseRef.current;

    fetchPromiseRef.current = (async () => {
      setIsFetchingProfile(true);
      try {
        console.log("[AUTH] Profile Handshake Initialization for node:", userId);
        const [adminRes, profileRes, accessRes] = await withTimeout<any>(
          Promise.all([
            supabase.from("admins").select("*").eq("id", userId).maybeSingle(),
            supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
            supabase.from("access_control").select("*")
          ]),
          10000
        );

        const adminData = adminRes.data;
        const profileData = profileRes.data;
        const accessData = accessRes.data;

        let finalProfile: DatabaseProfile | null = null;
        let finalPermissions: Record<string, boolean> = {};

        if (adminData) {
          finalProfile = {
            id: adminData.id,
            full_name: adminData.full_name || profileData?.full_name || "Master Admin",
            phone: adminData.phone || profileData?.phone || "",
            role: profileData?.role || "digital_forensic",
            level: (profileData?.level || 3) as UserLevel,
            status: (profileData?.status || "active") as UserStatus,
            is_admin: true,
            credits: profileData?.credits ?? 1000000,
            hardware_uid: profileData?.hardware_uid || "",
            created_at: adminData.created_at
          };
          const p = accessData?.find((r: any) => r.level === 'L3');
          finalPermissions = p?.permissions || {};
        } else if (profileData) {
          finalProfile = { ...profileData, is_admin: false };
          const p = accessData?.find((r: any) => r.level === ('L' + finalProfile!.level));
          finalPermissions = p?.permissions || {};
        }

        if (!finalProfile) return null;

        // HARDWARE PROTOCOL
        if (!finalProfile.is_admin && finalProfile.email !== 'test@gmail.com') {
          const currentHardwareId = await getHardwareId();
          const { data: deviceRecord } = await supabase.from('devices').select('*').eq('user_id', userId).maybeSingle();

          if (!deviceRecord) {
            await supabase.from('devices').insert({ user_id: userId, mac_address: currentHardwareId, status: 'active' });
          } else if (deviceRecord.status === 'blocked') {
            throw new Error("HARDWARE_BLOCKED");
          } else if (deviceRecord.mac_address !== currentHardwareId) {
            if (deviceRecord.mac_address === 'SERVER_NODE') {
              await supabase.from('devices').update({ mac_address: currentHardwareId }).eq('id', deviceRecord.id);
            } else {
              console.warn(`[AUTH] Hardware node mismatch: expected ${deviceRecord.mac_address}, got ${currentHardwareId}`);
            }
          }
        }

        setProfile(finalProfile);
        setPermissions(finalPermissions);
        return finalProfile;
      } catch (err: any) {
        console.error("[AUTH] Profile Handshake Error:", err.message);
        if (err.message === "HARDWARE_BLOCKED") logout();
        return null;
      } finally {
        setIsFetchingProfile(false);
        fetchPromiseRef.current = null;
      }
    })();
    return fetchPromiseRef.current;
  };

  const signInWithPassword = async (email: string, password: string) => {
    abortRef.current = false;
    setError(null);
    setStepLoading(true);
    setAuthStep('pre_check');

    try {
      // Phase 1: Identity Lookup
      const { data: preCheck } = await withTimeout<any>(
        supabase.from('profiles').select('email, status').ilike('email', email).single(),
        10000
      );
      if (abortRef.current) return { error: null, user: null };
      if (preCheck?.status === 'blocked') throw new Error('IDENT_BLOCKED');

      setAuthStep('credentials');
      const { data, error } = await withTimeout<any>(
        supabase.auth.signInWithPassword({ email, password }),
        15000
      );
      if (abortRef.current) return { error: null, user: null };
      if (error) throw error;

      return { error: null, user: data.user };
    } catch (e: any) {
      setError(e.message || 'IDENT_AUTH_FAULT');
      setAuthStep('error');
      return { error: e, user: null };
    } finally {
      setStepLoading(false);
    }
  };

  const logout = useCallback(async () => {
    abortRef.current = true;
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn("SignOut protocol failed, forcing storage purge.");
    }
    
    purgeAuthStorage(); // Kill ghost tokens
    setUser(null);
    setSession(null);
    setProfile(null);
    setPermissions(null);
    setOtpVerified(false);
    setAuthStep('idle');
    setError(null);
    
    if (typeof window !== 'undefined') window.location.href = '/login';
  }, [setOtpVerified]);

  const abortHandshake = async () => {
    abortRef.current = true;
    await supabase.auth.signOut();
    purgeAuthStorage();
    setStepLoading(false);
    setAuthStep('idle');
    setError(null);
    setTimeout(() => { abortRef.current = false; }, 500);
  };

  // ── IDLE TIMEOUT ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    const TOTAL_TIMEOUT = 10 * 60 * 1000;
    const WARNING_THRESHOLD = 5 * 60 * 1000;
    let lastActivity = Date.now();

    const interval = setInterval(() => {
      const inactive = Date.now() - lastActivity;
      if (inactive >= TOTAL_TIMEOUT) {
        toast.error("Inactivity Protocol: Session Terminated.");
        logout();
      } else if (inactive >= WARNING_THRESHOLD) {
        setIdleWarningTime(TOTAL_TIMEOUT - inactive);
      } else {
        setIdleWarningTime(null);
      }
    }, 1000);

    const handle = () => { lastActivity = Date.now(); setIdleWarningTime(null); };
    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'click'];
    events.forEach(e => window.addEventListener(e, handle, { passive: true }));

    return () => { clearInterval(interval); events.forEach(e => window.removeEventListener(e, handle)); };
  }, [user, logout]);

  // Utility Promise Wrapper
  function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
    return Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`PROTOCOL_TIMEOUT_${ms}ms`)), ms))
    ]);
  }

  const optimisticUpdateCredits = (newCredits: number) => {
    if (profile) setProfile({ ...profile, credits: newCredits });
  };

  const contextValue = useMemo(() => ({
    user, session, profile, permissions, isLoading, stepLoading, isFetchingProfile, authStep, error,
    signInWithPassword,
    signUp: async (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => {
      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, full_name: fullName, phone, role, ncs_id: ncsId, id_proof_url: idProofUrl, referral_code_used: referralCode })
      });
      const data = await res.json();
      return res.ok ? { error: null, user: data.user } : { error: new Error(data.error), user: null };
    },
    sendOtp: async (identifier: string) => {
      setAuthStep('otp_sent');
      const isEmail = identifier.includes('@');
      if (isEmail) {
        return supabase.auth.signInWithOtp({ 
          email: identifier,
          options: { shouldCreateUser: false }
        });
      }
      return supabase.auth.signInWithOtp({ 
        phone: identifier.startsWith('+') ? identifier : `+91${identifier}` 
      });
    },
    verifyOtp: async (identifier: string, token: string) => {
      setAuthStep('otp_verify');
      const isEmail = identifier.includes('@');
      if (isEmail) {
        return supabase.auth.verifyOtp({ 
          email: identifier, 
          token, 
          type: 'email' 
        });
      }
      return supabase.auth.verifyOtp({ 
        phone: identifier.startsWith('+') ? identifier : `+91${identifier}`, 
        token, 
        type: 'sms' 
      });
    },
    logout,
    abortHandshake,
    fetchProfile,
    updateProfile: async (updates: Partial<DatabaseProfile>) => {
      if (!user) return { error: new Error("Not authenticated") };
      const { error } = await supabase.from("profiles").update(updates).eq("id", user.id);
      if (!error) await fetchProfile(user.id);
      return { error };
    },
    refreshProfile: async () => { if (user) await fetchProfile(user.id); },
    optimisticUpdateCredits,
    otpVerified,
    setOtpVerified
  }), [user, session, profile, permissions, isLoading, stepLoading, isFetchingProfile, authStep, error, logout, otpVerified, setOtpVerified]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
      {idleWarningTime !== null && idleWarningTime > 0 && (
        <div className="fixed bottom-4 right-4 z-[9999] bg-black/80 border border-red-500/30 text-red-500 p-4 rounded-2xl backdrop-blur-md flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          <div className="flex flex-col">
            <span className="text-[10px] font-black uppercase opacity-70">Inactivity Warning</span>
            <span className="text-lg font-mono font-bold">
              {Math.floor(idleWarningTime / 60000).toString().padStart(2, '0')}:{Math.floor((idleWarningTime % 60000) / 1000).toString().padStart(2, '0')}
            </span>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);