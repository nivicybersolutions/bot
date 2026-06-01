import { lazy, Suspense, useState, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { DashboardLayout } from "@/components/DashboardLayout";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, Loader2 } from "lucide-react";
import { CyberLoader } from "@/components/ui/CyberLoader";

// Page Loader Fallback
const PageLoader = () => (
  <div className="flex h-[80vh] w-full items-center justify-center">
    <CyberLoader label="Routing Through Node..." />
  </div>
);

// Lazy Page Imports
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const RefundPolicy = lazy(() => import("./pages/RefundPolicy"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const PhoneIntel = lazy(() => import("./pages/PhoneIntel"));
const EmailIntel = lazy(() => import("./pages/EmailIntel"));
const VehicleIntel = lazy(() => import("./pages/VehicleIntel"));
const CorporateIntel = lazy(() => import("./pages/CorporateIntel"));
const IntelModules = lazy(() => import("./pages/IntelModules"));
const Standalone = lazy(() => import("./pages/Standalone"));
const SubModuleLaunch = lazy(() => import("./pages/SubModuleLaunch"));
const SearchHistory = lazy(() => import("./pages/SearchHistory"));
const Profile = lazy(() => import("./pages/Profile"));
const WalletPage = lazy(() => import("./pages/Wallet"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const UserManagement = lazy(() => import("./pages/admin/UserManagement"));
const MACBinding = lazy(() => import("./pages/admin/MACBinding"));
const AccessControl = lazy(() => import("./pages/admin/AccessControl"));
const LevelAccessControl = lazy(() => import("./pages/admin/LevelAccessControl"));
const CreditManagement = lazy(() => import("./pages/admin/CreditManagement"));
const APIManagement = lazy(() => import("./pages/admin/APIManagement"));
const AuditLogs = lazy(() => import("./pages/admin/AuditLogs"));
const Reports = lazy(() => import("./pages/admin/Reports"));
const Themes = lazy(() => import("./pages/admin/Themes"));
const AddModules = lazy(() => import("./pages/admin/AddModules"));
const UserDossier = lazy(() => import("./pages/admin/UserDossier"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const ReferralManagement = lazy(() => import("./pages/admin/ReferralManagement"));
const SecurityCenter = lazy(() => import("./pages/admin/SecurityCenter"));
const DynamicModule = lazy(() => import("./pages/DynamicModule"));
const PlatformArchitecture = lazy(() => import("./pages/PlatformArchitecture"));

import { AdminGuard } from "./components/AdminGuard";
import GlobalBackground from "@/components/GlobalBackground";
import GlobalLoader from "@/components/GlobalLoader";

import { queryClient } from "@/lib/queryClient";

import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { AlertCircle, Terminal, HelpCircle } from "lucide-react";

import { useTheme } from "./hooks/useTheme";

const ThemeInitializer = () => {
  useTheme();
  return null;
};

import { ThemeProvider } from "@/contexts/ThemeContext";

const ProtectedGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, authLoading, stepLoading, authStep, pendingMfa, handshakeComplete } = useAuth();
  const location = useLocation();
  
  if (authLoading || stepLoading || (user && !handshakeComplete && authStep !== 'complete')) {
    const timestamp = new Date().toISOString();
    console.log(`[AUTH_TRACE][${timestamp}] ProtectedGuard - Loader Active:`, { 
      authLoading, 
      stepLoading, 
      hasUser: !!user,
      handshakeComplete,
      authStep,
      pendingMfa,
      isStuckCondition: (user && !handshakeComplete && authStep !== 'complete')
    });
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center font-sans p-4 text-center">
        <div className="flex flex-col items-center gap-8 relative z-50">
          <CyberLoader label={(stepLoading || (user && !handshakeComplete)) ? "Finalizing Security Handshake..." : "Initializing Session Link..."} />
          
          <div className="space-y-2">
            <span className="text-[10px] uppercase font-black tracking-[0.4em] text-primary animate-pulse block">
              Establishing Secure Node Connection
            </span>
            <div className="text-[9px] text-white/30 uppercase tracking-[0.2em] font-mono">
              Trace: {authStep} // M:{pendingMfa?'Y':'N'} // H:{handshakeComplete?'Y':'N'}
            </div>
          </div>

          {authLoading && !user && (
            <div className="text-[8px] text-white/10 uppercase tracking-widest mt-10 max-w-xs leading-relaxed">
              Verifying credentials against central intelligence gateway...
            </div>
          )}
        </div>
        
        {/* Simplified Background for Loader to ensure visibility */}
        <div className="fixed inset-0 bg-gradient-to-b from-black via-[#050505] to-black z-0 pointer-events-none" />
      </div>
    );
  }

  // Handle case where user is authenticated but profile is still being fetched
  if (user && !profile) {
    console.log("[AUTH_TRACE] ProtectedGuard - Blocking for profile sync:", { hasUser: !!user, hasProfile: !!profile });
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <GlobalBackground />
        <CyberLoader label="Syncing Intelligence Profile..." />
      </div>
    );
  }
  
  // Gate 4: Security Verification
  if (!user || !profile || !handshakeComplete || authStep !== 'complete') {
    // If not loading, and the session is invalid or handshake is incomplete, redirect back to login
    if (!authLoading && !stepLoading) {
      console.log("[AUTH_TRACE] ProtectedGuard - Session invalid or handshake incomplete. Redirecting to login.", {
        hasUser: !!user,
        hasProfile: !!profile,
        handshakeComplete,
        authStep
      });
      return <Navigate to="/login" replace state={{ from: location }} />;
    }

    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <GlobalBackground />
        <CyberLoader label="Finalizing Security Handshake..." />
      </div>
    );
  }
  
  console.log("[AUTH_TRACE] ProtectedGuard - Access Authorized.");
  return <>{children}</>;
}

const AppContent = () => {
  const location = useLocation();
  const isArchitecturePage = location.pathname === "/architecture";
  const { authLoading, stepLoading, authStep } = useAuth();
  const [introFinished, setIntroFinished] = useState(isArchitecturePage);
  const [isAppVisible, setIsAppVisible] = useState(isArchitecturePage);

  // Synchronize Intro Animation with Auth Handshake
  const { handshakeComplete, user } = useAuth();
  useEffect(() => {
    // Emergency Visibility: If intro is finished AND (auth is ready OR we already have a validated handshake)
    if (introFinished && (!authLoading || (user && (handshakeComplete || authStep === 'complete')))) {
      // Small delay to allow the 100% progress to be seen before fading
      const timer = setTimeout(() => setIsAppVisible(true), 500);
      return () => clearTimeout(timer);
    }
  }, [introFinished, authLoading, stepLoading, handshakeComplete, user, authStep]);

  return (
    <div className={isAppVisible ? "opacity-100 transition-opacity duration-1000" : "opacity-0 invisible h-0 overflow-hidden"}>
      <GlobalBackground />
      <Toaster />
      <Sonner />
      <AnimatePresence>
        {!isAppVisible && (
          <GlobalLoader onComplete={() => setIntroFinished(true)} />
        )}
      </AnimatePresence>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/refund-policy" element={<RefundPolicy />} />
          <Route path="/architecture" element={<PlatformArchitecture />} />
          
          <Route element={<ProtectedGuard><DashboardLayout /></ProtectedGuard>}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/phone-intel" element={<PhoneIntel />} />
            <Route path="/email-intel" element={<EmailIntel />} />
            <Route path="/vehicle-intel" element={<VehicleIntel />} />
            <Route path="/corporate-intel" element={<CorporateIntel />} />
            <Route path="/intel-modules" element={<IntelModules />} />
            <Route path="/standalone" element={<Standalone />} />
            <Route path="/:category/:moduleId" element={<SubModuleLaunch />} />
            <Route path="/search-history" element={<SearchHistory />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/wallet" element={<WalletPage />} />
            <Route path="/intel/:categoryId" element={<DynamicModule />} />
            
            <Route path="/admin" element={<AdminGuard><AdminDashboard /></AdminGuard>} />
            <Route path="/admin/users" element={<AdminGuard><UserManagement /></AdminGuard>} />
            <Route path="/admin/dossier/:userId" element={<AdminGuard><UserDossier /></AdminGuard>} />
            <Route path="/admin/mac-binding" element={<AdminGuard><MACBinding /></AdminGuard>} />
            <Route path="/admin/access-control" element={<AdminGuard><AccessControl /></AdminGuard>} />
            <Route path="/admin/access-control/:level" element={<AdminGuard><LevelAccessControl /></AdminGuard>} />
            <Route path="/admin/credits" element={<AdminGuard><CreditManagement /></AdminGuard>} />
            <Route path="/admin/api" element={<AdminGuard><APIManagement /></AdminGuard>} />
            <Route path="/admin/audit" element={<AdminGuard><AuditLogs /></AdminGuard>} />
            <Route path="/admin/reports" element={<AdminGuard><Reports /></AdminGuard>} />
            <Route path="/admin/themes" element={<AdminGuard><Themes /></AdminGuard>} />
            <Route path="/admin/add-modules" element={<AdminGuard><AddModules /></AdminGuard>} />
            <Route path="/admin/settings" element={<AdminGuard><AdminSettings /></AdminGuard>} />
            <Route path="/admin/referrals" element={<AdminGuard><ReferralManagement /></AdminGuard>} />
            <Route path="/admin/security" element={<AdminGuard><SecurityCenter /></AdminGuard>} />
          </Route>
          
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </div>
  );
};

const App = () => {

  // 🛡️ REMOVED REDUNDANT VISIBILITY LISTENER
  // Persistent sessions are now handled via supabase.ts auto-refresh
  // This prevents race conditions and hangs when tabbing back and forth.

  // Vercel Handshake Guard: Stop the blank screen, show high-clearance diagnostics
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center p-8 font-sans selection:bg-primary/30">
        <GlobalBackground />
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className="max-w-xl w-full glass-panel-subtle p-12 border border-white/10 rounded-[3rem] bg-card/20 backdrop-blur-3xl relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 p-8 opacity-5"><Terminal className="w-48 h-48" /></div>
          <div className="relative z-10">
            <div className="w-16 h-16 rounded-3xl bg-destructive/10 border border-destructive/20 flex items-center justify-center mb-8">
              <AlertCircle className="w-8 h-8 text-destructive animate-pulse" />
            </div>
            <h1 className="text-2xl font-black text-foreground uppercase tracking-tight mb-4">Action Required: Environment Handshake Needed</h1>
            <p className="text-[13px] text-muted-foreground uppercase font-black tracking-widest leading-relaxed mb-10 opacity-60">
              The platform is standing in a disconnected state. your Vercel Node is missing the critical Supabase Handshake credentials. 
            </p>
            
            <div className="space-y-4 mb-10">
              {[
                "Login to Vercel Dashboard",
                "Navigate to Project Settings > Environment Variables",
                "Add 'VITE_SUPABASE_URL' and 'VITE_SUPABASE_ANON_KEY'",
                "Redeploy the node to finalize the link."
              ].map((step, i) => (
                <div key={i} className="flex items-center gap-4 text-[10px] uppercase font-black tracking-widest text-white/40">
                  <div className="w-5 h-5 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[8px]">{i + 1}</div>
                  {step}
                </div>
              ))}
            </div>

            <a 
              href="https://vercel.com/dashboard" 
              target="_blank" 
              className="w-full py-5 bg-white text-black rounded-[2rem] text-[11px] font-black uppercase tracking-[0.3em] flex items-center justify-center gap-3 hover:bg-primary transition-all active:scale-95"
            >
              <ExternalLink className="w-4 h-4" /> Open Vercel Terminal
            </a>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <AuthProvider>
            <ThemeProvider>
              <ThemeInitializer />
              <AppContent />
            </ThemeProvider>
          </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
