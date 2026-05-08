import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import TacticalLoadingScreen from "./TacticalLoadingScreen";

/**
 * ProtectedRoute component that guards access to authenticated routes.
 * It checks the current session, MFA status, and auth handshake step.
 * If the user is not authenticated, it redirects to the login page,
 * preserving the attempted destination in the location state.
 */
export function ProtectedRoute() {
  const { session, authLoading, pendingMfa, authStep, handshakeComplete } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return <TacticalLoadingScreen />;
  }

  // If no session exists or user is in the middle of a handshake (MFA pending)
  if (!session || pendingMfa || authStep !== 'complete' || !handshakeComplete) {
    // Redirect to login but keep track of where they were trying to go
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
