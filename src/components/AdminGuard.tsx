import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, profile, isLoading } = useAuth();
  
  if (isLoading) return null;
  
  // If we have a user but no profile yet, wait a bit or show loader (resilience against slow profile fetch)
  if (user && !profile) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-primary/40 animate-pulse">Syncing Authority Matrix...</p>
      </div>
    );
  }
  
  if (!profile?.is_admin && !isLoading) return <Navigate to="/login" replace />;
  
  return <>{children}</>;
}
