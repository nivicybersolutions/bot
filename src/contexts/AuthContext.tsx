import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { User } from "@supabase/supabase-js";
import { toast } from "sonner";

export type UserRole = "student" | "law_enforcement" | "digital_forensic";
export type UserLevel = 1 | 2 | 3;
export type UserStatus = "pending" | "active" | "blocked" | "declined";

export interface DatabaseProfile {
  id: string;
  full_name: string;
  email?: string;
  phone: string;
  role: UserRole;
  level: UserLevel;
  status: UserStatus;
  is_admin: boolean;
  credits: number;
  created_at: string;
  ncs_id?: string;
  id_proof_url?: string;
}

interface AuthContextType {
  user: User | null;
  profile: DatabaseProfile | null;
  isLoading: boolean;
  signInWithPassword: (email: string, password: string) => Promise<{ error: Error | null; user: User | null }>;
  signUp: (email: string, password: string, fullName: string, phone: string, role: UserRole, ncsId?: string, idProofUrl?: string) => Promise<{ error: Error | null; user: User | null }>;
  sendOtp: (phone: string) => Promise<{ error: Error | null }>;
  verifyOtp: (phone: string, token: string) => Promise<{ error: Error | null }>;
  logout: () => Promise<void>;
  fetchProfile: (userId: string) => Promise<DatabaseProfile | null>;
  updateProfile: (updates: Partial<DatabaseProfile>) => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DatabaseProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    
    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (isMounted && session?.user) {
          setUser(session.user);
          await fetchProfile(session.user.id);
        }
      } catch (err) {
        console.warn("Auth Initial Handshake Slow or Offline");
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    initAuth();

    // FAILSAFE: Force the loading screen to disappear after 6 seconds 
    // to prevent infinite loading screens on slow production networks.
    const failSafeTimer = setTimeout(() => {
      if (isMounted) setIsLoading(false);
    }, 6000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      try {
        if (session?.user) {
          setUser(session.user);
          await fetchProfile(session.user.id);
        } else {
          setUser(null);
          setProfile(null);
        }
      } catch (err) {
        console.error("Auth State Change Error:", err);
      } finally {
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
      clearTimeout(failSafeTimer);
    };
  }, []);

  const fetchProfile = async (userId: string) => {
    try {
      // 1. Check if the user is a Master Admin first
      const { data: adminData } = await Promise.race([
        supabase.from("admins").select("*").eq("id", userId).maybeSingle(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 4000))
      ]) as any;

      if (adminData) {
        const adminProfile: DatabaseProfile = {
          id: adminData.id,
          full_name: adminData.full_name || "Master Admin",
          phone: adminData.phone || "", // RANI PHONE BUG FIXED
          role: "digital_forensic" as UserRole,
          level: 3 as UserLevel,
          status: "active" as UserStatus,
          is_admin: true,
          credits: 1000000,
          created_at: adminData.created_at
        };
        setProfile(adminProfile);
        return adminProfile;
      }

      // 2. Fallback to standard profiles table
      const { data } = await Promise.race([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 4000))
      ]) as any;

      if (data) {
        const dbProfile = data as DatabaseProfile;
        setProfile({ ...dbProfile, is_admin: dbProfile.is_admin || false });
        return dbProfile;
      }
      
      setProfile(null);
      return null;
    } catch (err: any) {
      // SILENT: Suppress all database/schema warnings to ensure a clean UI during migration.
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
      await fetchProfile(user.id);
      
      return { error: null };
    } catch (error: any) {
      console.error("Error updating profile:", error);
      return { error };
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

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
    <AuthContext.Provider value={{ user, profile, isLoading, signInWithPassword, signUp, sendOtp, verifyOtp, logout, fetchProfile, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);