import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";

export function useAccessControl() {
  const { profile } = useAuth();
  
  // Default to L1 if profile not loaded
  const level = profile?.level ?? 1;
  const normalizedLevel = `L${level}`;
  
  const [accessState, setAccessState] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem(`access-control-${normalizedLevel}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return {};
      }
    }
    return {};
  });

  useEffect(() => {
    const handleUpdate = () => {
      const saved = localStorage.getItem(`access-control-${normalizedLevel}`);
      if (saved) {
        try {
          setAccessState(JSON.parse(saved));
        } catch (e) {}
      }
    };

    // React to changes dispatched in the same window and across tabs
    window.addEventListener("accessControlUpdated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    
    // Initial fetch in case it changed before mount
    handleUpdate();

    return () => {
      window.removeEventListener("accessControlUpdated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [normalizedLevel]);

  // Helper method: Default everything to TRUE if not previously configured by Admin.
  const hasAccess = (moduleId: string): boolean => {
    // If state is completely empty, it implies no configuration was ever saved, default true
    if (Object.keys(accessState).length === 0) return true;
    return accessState[moduleId] ?? true;
  };

  return { hasAccess, currentLevel: normalizedLevel };
}
