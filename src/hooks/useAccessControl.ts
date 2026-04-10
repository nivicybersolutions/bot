import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";

export function useAccessControl() {
  const { profile } = useAuth();
  
  // Default to L1 if profile not loaded
  const level = profile?.level ?? 1;
  const normalizedLevel = `L${level}`;
  
  const [accessState, setAccessState] = useState<Record<string, boolean>>({});

  const fetchPermissions = useCallback(async () => {
    try {
      // Adding a fast-timeout to prevents hangs
      const { data, error } = await Promise.race([
        supabase.from('access_control').select('permissions').eq('level', normalizedLevel).maybeSingle(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 4000))
      ]) as any;

      if (data?.permissions) {
        setAccessState(data.permissions as Record<string, boolean>);
      }
    } catch (err) {
      console.warn("[ACCESS CONTROL] DB handshake failed/timeout, using local fallback state.");
    }
  }, [normalizedLevel]);

  useEffect(() => {
    fetchPermissions();

    // REMOVED REALTIME SUBSCRIPTION AS IT WAS CAUSING CRASHES DUE TO CSP WEBSOCKET BLOCKS
  }, [normalizedLevel]);

  // Helper method: Default everything to TRUE if not previously configured by Admin.
  const hasAccess = (moduleId: string): boolean => {
    // If state is completely empty, it implies no configuration was ever saved, default true
    if (Object.keys(accessState).length === 0) return true;
    return accessState[moduleId] ?? true;
  };

  return { hasAccess, currentLevel: normalizedLevel };
}
