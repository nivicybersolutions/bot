import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { DashboardLayout } from "@/components/DashboardLayout";
import { AnimatePresence } from "framer-motion";

import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import PhoneIntel from "./pages/PhoneIntel";
import EmailIntel from "./pages/EmailIntel";
import VehicleIntel from "./pages/VehicleIntel";
import CorporateIntel from "./pages/CorporateIntel";
import IntelModules from "./pages/IntelModules";
import Standalone from "./pages/Standalone";
import SubModuleLaunch from "./pages/SubModuleLaunch";
import SearchHistory from "./pages/SearchHistory";
import Profile from "./pages/Profile";
import WalletPage from "./pages/Wallet";
import AdminDashboard from "./pages/admin/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";
import MACBinding from "./pages/admin/MACBinding";
import AccessControl from "./pages/admin/AccessControl";
import CreditManagement from "./pages/admin/CreditManagement";
import APIManagement from "./pages/admin/APIManagement";
import AuditLogs from "./pages/admin/AuditLogs";
import Reports from "./pages/admin/Reports";

import GlobalBackground from "@/components/GlobalBackground";
import GlobalLoader from "@/components/GlobalLoader";

const queryClient = new QueryClient();

const App = () => {
  const [isAppVisible, setIsAppVisible] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <AnimatePresence mode="wait">
            {!isAppVisible && <GlobalLoader onComplete={() => setIsAppVisible(true)} />}
          </AnimatePresence>
          
          <div className={isAppVisible ? "opacity-100 transition-opacity duration-1000" : "opacity-0 invisible"}>
            <GlobalBackground />
            <Toaster />
            <Sonner />
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <Routes>
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                
                <Route element={<DashboardLayout />}>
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
                  
                  {/* Admin Routes */}
                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/admin/users" element={<UserManagement />} />
                  <Route path="/admin/mac-binding" element={<MACBinding />} />
                  <Route path="/admin/access-control" element={<AccessControl />} />
                  <Route path="/admin/credits" element={<CreditManagement />} />
                  <Route path="/admin/api" element={<APIManagement />} />
                  <Route path="/admin/audit" element={<AuditLogs />} />
                  <Route path="/admin/reports" element={<Reports />} />
                </Route>
                
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
          </div>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
