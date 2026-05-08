import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import TacticalLoadingScreen from "./TacticalLoadingScreen";

export function ProtectedRoute() {
  const { session, authLoading, pendingMfa, authStep } = useAuth();

  if (authLoading) {
    return <TacticalLoadingScreen />;
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (pendingMfa || authStep !== 'complete') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
