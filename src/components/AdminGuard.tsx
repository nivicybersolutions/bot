import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { profile, isLoading } = useAuth();
  
  if (isLoading) return null;
  if (!profile?.is_admin) return <Navigate to="/dashboard" replace />;
  
  return <>{children}</>;
}
