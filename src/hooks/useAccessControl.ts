import { useAuth } from "@/contexts/AuthContext";
import { useCallback } from "react";

export function useAccessControl() {
  const { profile, permissions } = useAuth();
  
  // Default to L1 if profile not loaded
  const level = profile?.level ?? 1;
  const normalizedLevel = `L${level}`;

  // Helper method: Default everything to TRUE if not previously configured by Admin.
  const hasAccess = useCallback((moduleId: string): boolean => {
    // If state is completely empty, it implies no configuration was ever saved, default true
    if (!permissions || Object.keys(permissions).length === 0) return true;
    return permissions[moduleId] ?? true;
  }, [permissions]);

  return { hasAccess, currentLevel: normalizedLevel };
}
