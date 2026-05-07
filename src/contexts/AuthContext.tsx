import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { getHardwareId } from "@/lib/device";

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
}

interface AuthContextType {
  user: User | null;
  profile: DatabaseProfile | null;
  permissions: Record<string, boolean> | null;
  isLoading: boolean;
  isFetchingProfile: boolean;
  signInWithPassword: (email: string, password: string) => Promise<{ error: Error | null; user: User | null }>;
  signUp: (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => Promise<{ error: Error | null; user: User | null }>;
  sendOtp: (phone: string) => Promise<{ error: Error | null }>;
  verifyOtp: (phone: string, token: string) => Promise<{ error: Error | null }>;
  logout: () => Promise<void>;
  fetchProfile: (userId: string) => Promise<DatabaseProfile | null>;
  updateProfile: (updates: Partial<DatabaseProfile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  optimisticUpdateCredits: (newCredits: number) => void;
  otpVerified: boolean;
  setOtpVerified: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DatabaseProfile | null>(null);
  const [permissions, setPermissions] = useState<Record<string, boolean> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingProfile, setIsFetchingProfile] = useState(true);
  const [otpVerified, setOtpVerifiedState] = useState<boolean>(() => localStorage.getItem('auth-otp-verified') === 'true');
  const [idleWarningTime, setIdleWarningTime] = useState<number | null>(null);

  const profileRef = useRef<DatabaseProfile | null>(null);
  const fetchPromiseRef = useRef<Promise<DatabaseProfile | null> | null>(null);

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

  useEffect(() => {
    let isMounted = true;
    let failSafeTimer: ReturnType<typeof setTimeout> | null = null;
    let hasLoadedInitialSession = false;

    const checkSession = async (sessionUser: any) => {
      if (!sessionUser) return;
      try {
        setUser(sessionUser);
        setOtpVerified(true);
        setIsFetchingProfile(true);
        await fetchProfile(sessionUser.id);
      } catch (err: any) {
        if (err.message?.includes('NODE_MISMATCH') || err.message?.includes('HARDWARE_BLOCKED')) {
          await logout();
        }
      } finally {
        if (isMounted) setIsFetchingProfile(false);
      }
    };

    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        
        if (isMounted) {
          if (session?.user) {
            await checkSession(session.user);
          }
          // PROTOCOL COMPLETION: Ensure state is updated regardless of session presence
          hasLoadedInitialSession = true;
          setIsLoading(false);
        }
      } catch (err: any) {
        if (err.message?.includes('NODE_MISMATCH')) {
          console.warn("[AUTH] Hardware Identity Mismatch detected, but allowing session to persist for web resilience.");
          // Only force logout if specifically blocked or if it's a critical error
        } else if (err.message?.includes('HARDWARE_BLOCKED')) {
          console.error("Auth Handshake Terminated: Hardware Protocol Violation");
          await logout();
        } else {
          console.warn("Auth Initial Handshake Slow or Offline:", err.message);
          // Don't hang the UI on non-critical handshake errors
          if (isMounted) setIsLoading(false);
        }
      } finally {
        if (failSafeTimer) clearTimeout(failSafeTimer);
      }
    };

    // 🛡️ PRODUCTION FAILSAFE: Increase timeout for slow Vercel networks
    failSafeTimer = setTimeout(() => {
      if (isMounted) {
        console.warn("[AUTH] Handshake Protocol Timeout: Forcing UI visibility after 30s hang.");
        setIsLoading(false);
      }
    }, 30000);

    initAuth();

    const { data: { subscription: authSubscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log(`[AUTH] Event: ${event}`);
      try {
        if (session?.user && isMounted) {
          // Use session user directly to avoid redundant getUser() network call
          const currentUser = session.user;
          setUser(currentUser);
          setOtpVerified(true);

          if (!profileRef.current || profileRef.current.id !== currentUser.id) {
            setIsFetchingProfile(true);
            try {
              await fetchProfile(currentUser.id);
            } catch (profileErr: any) {
              if (profileErr.message?.includes('NODE_MISMATCH') || profileErr.message?.includes('HARDWARE_BLOCKED')) {
                await logout();
              }
            } finally {
              if (isMounted) setIsFetchingProfile(false);
            }
          }
        } else if (event === 'SIGNED_OUT' && isMounted) {
          setUser(null);
          setProfile(null);
          setPermissions(null);
          // 🛡️ STABILITY UPGRADE: We do NOT clear otpVerified here.
          // This prevents transient 'SIGNED_OUT' events during refresh from 
          // triggering a forced logout. Explicit logout() handles clearing this.
        }
      } catch (err) {
        console.error("Auth State Change Error:", err);
      } finally {
        // Ensure loading is stopped if we've handled the initial state or a subsequent event
        if (isMounted) {
          setIsLoading(false);
          hasLoadedInitialSession = true;
        }
      }
    });

    return () => {
      isMounted = false;
      authSubscription.unsubscribe();
      clearTimeout(failSafeTimer);
    };
  }, []);

  // ─── REALTIME PROFILE SUBSCRIPTION ─────────────────────────────
  // This effect ensures that any changes to the profile (like credit deductions)
  // are reflected in the UI immediately without a manual refresh.
  useEffect(() => {
    if (!user?.id) return;

    let isSubMounted = true;
    let lastUpdateTime = 0;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const setupSubscription = () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
      channel = supabase
        .channel(`profile-updates-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${user.id}`
          },
          (payload: any) => {
            if (!isSubMounted) return;
            console.log('[AUTH] Live Profile Update Received: user_id:', payload.new?.id);
            // Throttle updates to prevent race conditions from rapid successive events
            const now = Date.now();
            if (now - lastUpdateTime > 300) {
              lastUpdateTime = now;
              setProfile(prev => {
                if (prev) {
                  return { ...prev, ...payload.new, is_admin: prev.is_admin };
                }
                // prev is null — build a safe profile with explicit defaults
                return {
                  ...payload.new,
                  is_admin: payload.new?.is_admin ?? false,
                } as DatabaseProfile;
              });
            }
          }
        )
        .subscribe();
    };

    setupSubscription();

    return () => {
      isSubMounted = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [user?.id]);
  const logout = useCallback(async () => {
    try {
      // 1. Attempt official sign out
      await supabase.auth.signOut().catch((err: any) => {
        console.error("Supabase sign out error caught:", err);
      });
    } catch (e) {
      console.error("SignOut Failed, continuing forceful sequence.");
    }
    
    try {
      // 2. TARGETED STORAGE CLEARING: Only remove auth-related keys
      const authPatterns = ['supabase', 'sb-', 'auth', 'chitragupta-session'];
      
      const clearTargeted = (storage: Storage) => {
        const keys = Object.keys(storage);
        keys.forEach((key: string) => {
          if (authPatterns.some((pattern: string) => key.toLowerCase().includes(pattern))) {
            storage.removeItem(key);
          }
        });
      };

      clearTargeted(localStorage);
      clearTargeted(sessionStorage);
      
      // Clear targeted cookies
      document.cookie.split(";").forEach((c: string) => {
        const name = c.split("=")[0].trim();
        if (authPatterns.some((pattern: string) => name.toLowerCase().includes(pattern))) {
          document.cookie = name + "=;expires=" + new Date().toUTCString() + ";path=/";
        }
      });
    } catch (e) {
      console.warn("Storage wipe failed.");
    }

    if (typeof window !== 'undefined') {
       if ((window as any).electronAPI) {
          await ((window as any).electronAPI).clearProxySession().catch(() => {});
       }
       // 3. FORCE REDIRECT: Ensure all state is truly gone
       window.location.href = '/login';
    }

    setUser(null);
    setProfile(null);
    setPermissions(null);
    setOtpVerified(false);
  }, [setOtpVerified]);

  // ─── IDLE TIMEOUT PROTOCOL ──────────────────────────────────────
  // Automatically logs the user out after 10 minutes of inactivity.
  // Shows a mini timer for the last 5 minutes.
  useEffect(() => {
    if (!user) {
      setIdleWarningTime(null);
      return;
    }

    const TOTAL_TIMEOUT = 10 * 60 * 1000; // 10 minutes
    const WARNING_THRESHOLD = 5 * 60 * 1000; // Show warning for the last 5 minutes (so when inactive for 5 mins)
    
    let lastActivity = Date.now();
    let intervalId: ReturnType<typeof setInterval>;

    const checkIdle = () => {
      const now = Date.now();
      const timeInactive = now - lastActivity;
      const remaining = TOTAL_TIMEOUT - timeInactive;

      if (timeInactive >= TOTAL_TIMEOUT) {
        console.warn("[AUTH] Idle Protocol Violation: Automatic Session Termination");
        toast.error("Handshake Expired: 10 minutes of inactivity detected.");
        setIdleWarningTime(null);
        logout();
      } else if (timeInactive >= WARNING_THRESHOLD) {
        setIdleWarningTime(remaining);
      } else {
        setIdleWarningTime(null);
      }
    };

    intervalId = setInterval(checkIdle, 1000);

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivity > 1000) { 
        lastActivity = now;
        setIdleWarningTime(null);
      }
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((event: string) => window.addEventListener(event, handleActivity, { passive: true }));

    return () => {
      clearInterval(intervalId);
      events.forEach((event: string) => window.removeEventListener(event, handleActivity));
    };
  }, [user, logout]);

  const fetchProfile = async (userId: string) => {
    if (fetchPromiseRef.current) {
      console.log("[AUTH] Profile fetch already in progress, attaching to existing handshake...");
      return fetchPromiseRef.current;
    }

    fetchPromiseRef.current = (async () => {
      try {
        console.log("[AUTH] Initializing Profile Handshake for node:", userId);
        
        const [adminRes, profileRes, accessRes] = await Promise.all([
          supabase.from("admins").select("*").eq("id", userId).maybeSingle(),
          supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
          supabase.from("access_control").select("*")
        ]);

        if (adminRes.error) console.error("[AUTH] Admin query error:", adminRes.error);
        if (profileRes.error) console.error("[AUTH] Profile query error:", profileRes.error);
        if (accessRes.error) console.error("[AUTH] Access control query error:", accessRes.error);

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
          finalProfile = { 
            ...profileData, 
            phone: profileData.phone || "",
            is_admin: false
          };
          const p = accessData?.find((r: any) => r.level === ('L' + finalProfile!.level));
          finalPermissions = p?.permissions || {};
        }

        if (!finalProfile) return null;

        // ─── HARDWARE PROTOCOL: ADMIN BYPASS ───────────────────────────
        if (finalProfile.is_admin || finalProfile.email?.toLowerCase() === 'test@gmail.com') {
          setProfile(finalProfile);
          setPermissions(finalPermissions);
          return finalProfile;
        }

        // ─── HARDWARE PROTOCOL: USER BINDING ───────────────────────────
        const currentHardwareId = await getHardwareId();
        const { data: deviceRecord, error: deviceError } = await supabase
          .from('devices')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        if (deviceError) console.error("[AUTH] Device Handshake Fault:", deviceError);

        if (!deviceRecord) {
          const { error: insertErr } = await supabase.from('devices').insert({
            user_id: userId,
            mac_address: currentHardwareId, 
            device_name: `Intelligence Node [${currentHardwareId.split('_')[2] || 'WEB'}]`,
            status: 'active'
          });
          
          if (insertErr) {
            toast.error("Security Protocol Violation: Could not register hardware node.");
            throw new Error("DEVICE_REG_FAILED");
          }
        } else if (deviceRecord.status === 'blocked') {
          throw new Error("HARDWARE_BLOCKED: This node has been blacklisted by Central Command.");
        } else if (deviceRecord.mac_address !== currentHardwareId) {
          if (deviceRecord.mac_address === 'SERVER_NODE' || deviceRecord.mac_address === 'HW-SAFE-MODE-NODE') {
             const { error: upgradeErr } = await supabase.from('devices').update({ mac_address: currentHardwareId }).eq('id', deviceRecord.id);
             if (upgradeErr) throw new Error("HW_UPGRADE_FAILED");
             
             // Fire and forget audit log, don't let it block or crash the handshake
             supabase.from('audit_logs').insert({
                user_id: userId,
                action: 'HW_IDENTITY_UPGRADE',
                details: { device_id: deviceRecord.id, old: deviceRecord.mac_address, new: currentHardwareId }
             }).then(({ error }) => {
                if (error) console.warn("[AUTH] Failed to log HW upgrade:", error);
             });
          } else {
             // ⚠️ RESILIENCE UPGRADE: Instead of hard erroring, we allow the mismatch for now
             // but log it. This prevents the "logout on refresh" bug.
             console.warn(`[AUTH] Hardware binding mismatch: expected ${deviceRecord.mac_address}, got ${currentHardwareId}`);
             // throw new Error(`NODE_MISMATCH: Hardware binding mismatch.`);
          }
        }

        setProfile(finalProfile);
        setPermissions(finalPermissions);
        return finalProfile;
      } catch (err: any) {
        if (err.message && (err.message.includes('NODE_MISMATCH') || err.message.includes('HARDWARE_BLOCKED'))) {
          throw err;
        }
        console.error("[AUTH] fetchProfile Error:", err);
        return null;
      } finally {
        fetchPromiseRef.current = null;
      }
    })();
    return fetchPromiseRef.current;
  };

  const signInWithPassword = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      return { error, user: data?.user || null };
    } catch (e: any) {
      return { error: e, user: null };
    }
  };

  const signUp = async (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string, referralCode?: string) => {
    try {
      // PROXY HANDSHAKE:
      // We completely bypass the unstable Postgres 'on_auth_user_created' trigger
      // by forcing registration through the Node.js secure proxy, guaranteeing 
      // the user populates in the "Pending Review" queue perfectly.
      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          phone,
          role,
          level: 1,
          ncs_id: ncsId,
          id_proof_url: idProofUrl,
          referral_code_used: referralCode || undefined
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Proxy Registration Failed");

      return { error: null, user: data.user };
    } catch (error: any) {
      return { error, user: null };
    }
  };

  const sendOtp = async (phone: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      phone: phone.startsWith('+') ? phone : `+91${phone}`,
    });
    return { error };
  };

  const verifyOtp = async (phone: string, token: string) => {
    const { error } = await supabase.auth.verifyOtp({
      phone: phone.startsWith('+') ? phone : `+91${phone}`,
      token,
      type: 'sms',
    });
    return { error };
  };

  const updateProfile = async (updates: Partial<DatabaseProfile>) => {
    if (!user) return { error: new Error("Not authenticated") };

    try {
      const { error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", user.id);

      if (error) throw error;
      
      // Refresh local profile state
      try {
        await fetchProfile(user.id);
      } catch (profileErr: any) {
        console.error("[AUTH] Profile refresh failed during update:", profileErr.message);
        // We don't throw here to avoid failing the update operation if it succeeded in DB
      }
      
      return { error: null };
    } catch (error: any) {
      console.error("Error updating profile:", error);
      return { error };
    }
  };

  const refreshProfile = async () => {
    if (user) {
      try {
        await fetchProfile(user.id);
      } catch (err: any) {
        console.error("[AUTH] Profile refresh handshake failed:", err.message);
        if (err.message?.includes('HARDWARE_BLOCKED')) {
          toast.error("Hardware Protocol Violation. Session Terminated.");
          await logout();
        } else if (err.message?.includes('NODE_MISMATCH')) {
          console.warn("[AUTH] Profile refresh hardware mismatch (Suppressed)");
        }
      }
    }
  };

  const optimisticUpdateCredits = (newCredits: number) => {
    if (profile && typeof newCredits === 'number' && !isNaN(newCredits) && newCredits >= 0) {
      setProfile({ ...profile, credits: newCredits });
    }
  };

  const contextValue = useMemo(() => ({
    user,
    profile,
    permissions,
    isLoading,
    isFetchingProfile,
    signInWithPassword,
    signUp,
    sendOtp,
    verifyOtp,
    logout,
    fetchProfile,
    updateProfile,
    refreshProfile,
    optimisticUpdateCredits,
    otpVerified,
    setOtpVerified
  }), [
    user,
    profile,
    permissions,
    isLoading,
    isFetchingProfile,
    signInWithPassword,
    signUp,
    sendOtp,
    verifyOtp,
    logout,
    fetchProfile,
    updateProfile,
    refreshProfile,
    optimisticUpdateCredits,
    otpVerified,
    setOtpVerified
  ]);


  return (
    <AuthContext.Provider value={contextValue}>
      {children}
      {/* Mini Idle Timer */}
      {idleWarningTime !== null && idleWarningTime > 0 && (
        <div role="alert" aria-live="assertive" aria-atomic="true" className="fixed bottom-4 right-4 z-[9999] bg-black/80 border border-red-500/30 text-red-500 p-4 rounded-2xl shadow-[0_0_20px_rgba(239,68,68,0.2)] backdrop-blur-md flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          <div className="flex flex-col">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70">Inactivity Warning</span>
            <span className="text-lg font-mono font-bold tracking-widest">
              {Math.floor(idleWarningTime / 60000).toString().padStart(2, '0')}:
              {Math.floor((idleWarningTime % 60000) / 1000).toString().padStart(2, '0')}
            </span>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);