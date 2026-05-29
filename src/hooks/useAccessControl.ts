import { useAuth } from "@/contexts/AuthContext";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function useAccessControl() {
  const { profile } = useAuth();
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  
  // Default to L1 if profile not loaded
  const level = profile?.level ?? 1;
  const normalizedLevel = `L${level}`;

  useEffect(() => {
    let mounted = true;
    const loadPermissions = async () => {
      if (!profile?.id) {
        if (mounted) {
          setPermissions({});
          setLoaded(true);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('access_control')
          .select('permissions')
          .eq('level', normalizedLevel)
          .maybeSingle();

        if (error) throw error;
        if (!mounted) return;

        let nextPermissions = (data?.permissions && typeof data.permissions === 'object')
          ? (data.permissions as Record<string, boolean>)
          : {};

        if (Object.keys(nextPermissions).length === 0) {
          console.warn("[ACCESS] Empty permissions from DB. Seeding defaults for level:", normalizedLevel);
          if (normalizedLevel === 'L1') {
            nextPermissions = {
              "phone-": true,
              "socials": true,
              "email": true
            };
          } else if (normalizedLevel === 'L2') {
            nextPermissions = {
              "phone-": true,
              "socials": true,
              "email": true,
              "vehicle": true,
              "corporate": true
            };
          } else {
            // L3
            nextPermissions = {
              "phone-": true,
              "socials": true,
              "email": true,
              "vehicle": true,
              "corporate": true,
              "intel": true,
              "standalone": true
            };
          }
        }
        setPermissions(nextPermissions);
      } catch (err) {
        console.error("[ACCESS] Failed to load access_control permissions:", err);
        if (mounted) setPermissions({});
      } finally {
        if (mounted) setLoaded(true);
      }
    };

    loadPermissions();
    return () => {
      mounted = false;
    };
  }, [profile?.id, normalizedLevel]);

  const aliases: Record<string, string[]> = {
    // UI labels and legacy IDs
    socials: ['email'],
    email: ['socials'],
    intel: ['modules'],
    modules: ['intel'],
  };

  // Helper method: Default everything to TRUE if not previously configured by Admin.
  const hasAccess = useCallback((moduleId: string): boolean => {
    const key = String(moduleId || '').toLowerCase();
    // If state is completely empty, it implies no configuration was ever saved, default true
    if (!loaded || !permissions || Object.keys(permissions).length === 0) return true;

    const keysToCheck = [key, ...(aliases[key] || [])];
    for (const k of keysToCheck) {
      if (k in permissions) return permissions[k];
    }
    return true;
  }, [permissions, loaded]);

  return { hasAccess, currentLevel: normalizedLevel };
}
