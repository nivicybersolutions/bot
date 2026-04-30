import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from "react";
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
}

interface AuthContextType {
  user: User | null;
  profile: DatabaseProfile | null;
  permissions: Record<string, boolean> | null;
  isLoading: boolean;
  isFetchingProfile: boolean;
  signInWithPassword: (email: string, password: string) => Promise<{ error: Error | null; user: User | null }>;
  signUp: (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string) => Promise<{ error: Error | null; user: User | null }>;
  sendOtp: (phone: string) => Promise<{ error: Error | null }>;
  verifyOtp: (phone: string, token: string) => Promise<{ error: Error | null }>;
  logout: () => Promise<void>;
  fetchProfile: (userId: string) => Promise<DatabaseProfile | null>;
  updateProfile: (updates: Partial<DatabaseProfile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  optimisticUpdateCredits: (newCredits: number) => void;
  hasVerifiedOtp: boolean;
  setHasVerifiedOtp: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DatabaseProfile | null>(null);
  const [permissions, setPermissions] = useState<Record<string, boolean> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingProfile, setIsFetchingProfile] = useState(false);
  const [hasVerifiedOtp, setHasVerifiedOtpState] = useState<boolean>(false);

  const setHasVerifiedOtp = (val: boolean) => {
    console.log(`[AUTH] OTP Status Updated: ${val}`);
    setHasVerifiedOtpState(val);
  };

  useEffect(() => {
    let isMounted = true;
    
    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (isMounted && session?.user) {
          setUser(session.user);
          setIsFetchingProfile(true);
          try {
            await fetchProfile(session.user.id);
          } finally {
            setIsFetchingProfile(false);
          }
        }
      } catch (err: any) {
        if (err.message?.includes('NODE_MISMATCH') || err.message?.includes('HARDWARE_BLOCKED')) {
          console.error("Auth Handshake Terminated: Hardware Protocol Violation");
          await supabase.auth.signOut();
          setUser(null);
          setProfile(null);
          setPermissions(null);
        } else {
          console.warn("Auth Initial Handshake Slow or Offline");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    initAuth();

    // FAILSAFE: Force the loading screen to disappear after 30 seconds 
    // to prevent infinite loading screens on extremely slow production networks.
    const failSafeTimer = setTimeout(() => {
      if (isMounted && isLoading) {
        console.warn("[AUTH] Handshake Protocol Timeout: Forcing UI visibility after 30s hang.");
        setIsLoading(false);
      }
    }, 30000);

    const { data: { subscription: authSubscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log(`[AUTH] Event: ${event}`);
      try {
        if (session?.user) {
          setUser(session.user);
          if (!profile || profile.id !== session.user.id) {
            setIsFetchingProfile(true);
            try {
              await fetchProfile(session.user.id);
            } catch (profileErr: any) {
              if (profileErr.message?.includes('NODE_MISMATCH') || profileErr.message?.includes('HARDWARE_BLOCKED')) {
                await logout();
              }
            } finally {
              setIsFetchingProfile(false);
            }
          }
        } else {
          setUser(null);
          setProfile(null);
          setPermissions(null);
          setHasVerifiedOtp(false);
        }
      } catch (err) {
        console.error("Auth State Change Error:", err);
      } finally {
        setIsLoading(false);
      }
    });

    return () => {
      authSubscription.unsubscribe();
      clearTimeout(failSafeTimer);
    };
  }, []);

  // ─── REALTIME PROFILE SUBSCRIPTION ─────────────────────────────
  // This effect ensures that any changes to the profile (like credit deductions)
  // are reflected in the UI immediately without a manual refresh.
  useEffect(() => {
    if (!user?.id) return;

    let lastUpdateTime = 0;

    const channel = supabase
      .channel(`profile-updates-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`
        },
        (payload) => {
          console.log('[AUTH] Live Profile Update Received: user_id:', payload.new?.id);
          // Throttle updates to prevent race conditions from rapid successive events
          const now = Date.now();
          if (now - lastUpdateTime > 300) {
            lastUpdateTime = now;
            setProfile(prev => prev ? { ...prev, ...payload.new } : (payload.new as DatabaseProfile));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);
  const logout = useCallback(async () => {
    try {
      // 1. Attempt official sign out
      await supabase.auth.signOut().catch((err) => {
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
        keys.forEach(key => {
          if (authPatterns.some(pattern => key.toLowerCase().includes(pattern))) {
            storage.removeItem(key);
          }
        });
      };

      clearTargeted(localStorage);
      clearTargeted(sessionStorage);
      
      // Clear targeted cookies
      document.cookie.split(";").forEach((c) => {
        const name = c.split("=")[0].trim();
        if (authPatterns.some(pattern => name.toLowerCase().includes(pattern))) {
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
  }, []);

  // ─── IDLE TIMEOUT PROTOCOL ──────────────────────────────────────
  // Automatically logs the user out after 5 minutes of inactivity.
  useEffect(() => {
    if (!user) return;

    let timeoutId: ReturnType<typeof setTimeout>;
    const TIMEOUT_DURATION = 30 * 60 * 1000; // 30 minutes

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        console.warn("[AUTH] Idle Protocol Violation: Automatic Session Termination");
        toast.error("Handshake Expired: 5 minutes of inactivity detected.");
        logout();
      }, TIMEOUT_DURATION);
    };

    // Listen for high-level user interaction vectors
    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    
    // Throttle the event listeners to reduce CPU load while tracking activity
    let lastActivity = Date.now();
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivity > 1000) { // Only reset once per second
        lastActivity = now;
        resetTimer();
      }
    };

    events.forEach(event => window.addEventListener(event, handleActivity, { passive: true }));
    resetTimer(); // Start the initial countdown

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach(event => window.removeEventListener(event, handleActivity));
    };
  }, [user, logout]);

  const fetchProfile = async (userId: string) => {
    try {
      // Execute resilient simultaneous fetch for profile data and permissions
      const [adminRes, profileRes, accessRes] = await Promise.all([
        supabase.from("admins").select("*").eq("id", userId).maybeSingle(),
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("access_control").select("*")
      ]);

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
        const { data: { user } } = await supabase.auth.getUser();
        finalProfile = { 
          ...profileData, 
          phone: profileData.phone || user?.phone || "",
          is_admin: false
        };
        const p = accessData?.find((r: any) => r.level === ('L' + finalProfile!.level));
        finalPermissions = p?.permissions || {};
      }

      if (!finalProfile) return null;

      if (finalProfile) {
        // ─── HARDWARE PROTOCOL: ADMIN BYPASS ───────────────────────────
        // If the user has Admin rights, they skip hardware binding checks.
        // This resolves conflicts for users with Admin status + Level clearance.
        if (finalProfile.is_admin) {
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

        if (deviceError) {
          console.error("[AUTH] Device Handshake Fault:", deviceError);
        }

        if (!deviceRecord) {
          // BIND ON FIRST LOGIN: Entry doesn't exist yet
          console.log("[AUTH] New hardware node detected. Establishing binding...");
          const { error: insertError } = await supabase.from('devices').insert({
            user_id: userId,
            mac_address: currentHardwareId, 
            device_name: `Intelligence Node [${currentHardwareId.split('-')[1]}]`,
            status: 'active'
          });
          if (insertError) {
             console.error("[AUTH] FAILED TO BIND DEVICE:", insertError);
             throw new Error("BIND_FAILED: Cannot bind hardware to identity. " + insertError.message);
          }
        } else if (deviceRecord.status === 'blocked') {
          throw new Error("HARDWARE_BLOCKED: This node has been blacklisted by Central Command.");
        } else if (deviceRecord.mac_address !== currentHardwareId) {
          // MISMATCH: User logging in from unauthorized hardware
          throw new Error(`NODE_MISMATCH: Unauthorized Hardware Access Detected. [Hash: ${currentHardwareId} vs Bound: ${deviceRecord.mac_address}]`);
        }

        setProfile(finalProfile);
        setPermissions(finalPermissions);
        return finalProfile;
      }
      
      setProfile(null);
      setPermissions(null);
      return null;
    } catch (err: any) {
      if (err.message && (err.message.includes('NODE_MISMATCH') || err.message.includes('HARDWARE_BLOCKED'))) {
        throw err; // Re-throw to catch in Login.tsx
      }
      return null;
    }
  };

  const signInWithPassword = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      return { error, user: data?.user || null };
    } catch (e: any) {
      return { error: e, user: null };
    }
  };

  const signUp = async (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string) => {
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
          id_proof_url: idProofUrl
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
        if (err.message?.includes('NODE_MISMATCH') || err.message?.includes('HARDWARE_BLOCKED')) {
          toast.error("Hardware Protocol Violation. Session Terminated.");
          await logout();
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
    hasVerifiedOtp,
    setHasVerifiedOtp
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
    hasVerifiedOtp
  ]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full bg-black flex flex-col items-center justify-center p-4">
        <div className="relative">
          <div className="w-24 h-24 rounded-full border-2 border-primary/20 animate-[ping_2s_infinite]" />
          <div className="absolute inset-0 flex items-center justify-center font-bold text-[10px] tracking-[0.4em] text-primary uppercase animate-pulse">
            Chitragupta
          </div>
        </div>
        <p className="mt-8 text-muted-foreground text-[10px] font-bold tracking-[0.3em] uppercase opacity-50">Initializing Secure Intelligence Node</p>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);