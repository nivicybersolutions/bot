import { useState, useEffect } from "react";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import { Search, Menu, Bell } from "lucide-react";
import { useLocation, Outlet } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ReactNebula } from "@flodlc/nebula";

export function DashboardLayout() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith("/admin");
  const [isLeftOpen, setIsLeftOpen] = useState(false);
  const [isRightOpen, setIsRightOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Close panels on route change (mobile)
  useEffect(() => {
    setIsLeftOpen(false);
    setIsRightOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);


  const getPageTitle = () => {
    if (location.pathname === "/dashboard") return "Dashboard";
    if (location.pathname.startsWith("/phone-intel")) return "Phone Intelligence";
    if (location.pathname.startsWith("/email-intel")) return "Email Intelligence";
    if (location.pathname.startsWith("/vehicle-intel")) return "Vehicle Intelligence";
    if (location.pathname.startsWith("/corporate-intel")) return "Corporate Intelligence";
    if (location.pathname.startsWith("/intel-modules")) return "Intelligence Modules";
    if (location.pathname.startsWith("/standalone")) return "Standalone Tools";
    if (location.pathname.startsWith("/search-history")) return "Search History";
    if (location.pathname.startsWith("/profile")) return "Profile Settings";
    if (location.pathname.startsWith("/wallet")) return "Wallet & Credits";
    
    if (location.pathname === "/admin") return "Admin Dashboard";
    if (location.pathname.startsWith("/admin/users")) return "User Management";
    if (location.pathname.startsWith("/admin/mac-binding")) return "MAC Binding Config";
    if (location.pathname.startsWith("/admin/access-control")) return "Access Roles";
    if (location.pathname.startsWith("/admin/credits")) return "Credit Distribution";
    if (location.pathname.startsWith("/admin/api")) return "API Gateway Mgmt";
    if (location.pathname.startsWith("/admin/audit")) return "System Audit Logs";
    if (location.pathname.startsWith("/admin/reports")) return "Intelligence Reports";
    
    return "Cyber OSINT Platform";
  };

  const currentTitle = getPageTitle();

  return (
    <div className="flex min-h-screen w-full dashboard-bg relative overflow-hidden items-center justify-center p-2 md:p-4 lg:p-6">
      {/* Premium Nebula Background */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <ReactNebula 
          config={{
            starsCount: 1000,
            starsColor: "#FFFFFF",
            starsRotationSpeed: 10.4,
            cometFrequence: 22,
            nebulasIntensity: 30,
            bgColor: "rgb(0,0,0)",
            sunScale: 2.9,
            planetsScale: 1,
            solarSystemOrbite: 63,
            solarSystemSpeedOrbit: 230
          }}
        />
      </div>

      {/* Main App Container (The DOMIO Glass Window) */}
      <div className="max-w-[1600px] w-full h-[94vh] glass-panel-subtle rounded-[2rem] md:rounded-[2.5rem] flex p-3 md:p-5 gap-3 md:gap-5 relative z-10 overflow-hidden shadow-2xl border border-white/10">
        
        {/* Mobile Overlay - Left */}
        <AnimatePresence>
          {isLeftOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsLeftOpen(false)}
              className="absolute inset-0 bg-black/50 z-40 md:hidden rounded-[2rem]"
            />
          )}
        </AnimatePresence>

        {/* Left Column (Pillar) */}
        <div className={`
          absolute inset-y-0 left-0 z-50 p-3 md:p-0 transform transition-transform duration-300 ease-in-out bg-background/90 backdrop-blur-xl md:bg-transparent md:backdrop-blur-none
          md:relative md:transform-none md:flex h-full
          ${isLeftOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}>
          <LeftPanel />
        </div>

        {/* Center Column */}
        <div className="flex-1 flex flex-col min-w-0 h-full gap-3 md:gap-5">
          
          {/* Top Nav Pill Bar */}
          <header className={`glass-panel rounded-full flex items-center justify-between px-2 md:px-3 py-2 flex-shrink-0 border border-white/5 ${isLoading ? 'opacity-90' : ''}`}>
            {isLoading ? (
               <div className="flex items-center gap-2 w-full px-2">
                 <div className="flex gap-2">
                    <div className="animate-pulse h-8 w-48 rounded-full bg-white/10" />
                 </div>
                 <div className="ml-auto w-32 md:w-64 h-8 rounded-full bg-white/10 animate-pulse" />
               </div>
            ) : (
              <>
                <div className="flex items-center gap-2 pl-2 overflow-x-auto no-scrollbar">
                  <button 
                    onClick={() => setIsLeftOpen(true)}
                    className="md:hidden p-2 rounded-full hover:bg-white/10 text-foreground flex-shrink-0 mr-1"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                  
                  {/* Cyber Chitragupta Logo/Title */}
                  <div className="flex items-center gap-3 font-bold tracking-widest uppercase">
                     <span className="shadow-[0_0_15px_currentColor] w-2 h-2 rounded-full inline-block bg-success animate-pulse" />
                     <span className="text-[15px] sm:text-[16px] text-generic-gradient drop-shadow-[0_0_15px_rgba(182,230,206,0.5)] tracking-[0.2em] font-mono">CYBER CHITRAGUPTA</span>
                  </div>
                </div>
                
                {/* Search and Notif */}
                <div className="flex items-center gap-2 pr-1 ml-auto flex-1 max-w-md xl:max-w-xl justify-end">
                  <div className="hidden sm:flex flex-1 items-center gap-3 bg-black/60 rounded-full px-4 py-2 border border-white/10 focus-within:border-primary/50 transition-colors shadow-inner w-full max-w-sm xl:max-w-md">
                    <Search className="w-3.5 h-3.5 text-primary" />
                    <input
                      placeholder="Global Omni-Search: Enter any target..."
                      className="bg-transparent text-xs font-mono w-full text-foreground placeholder:text-muted-foreground outline-none tracking-widest line-clamp-1 truncate"
                    />
                    <div className="hidden md:flex gap-1 text-[9px] font-bold text-muted-foreground flex-shrink-0">
                      <span className="bg-white/10 px-1.5 py-0.5 rounded border border-white/5">⌘</span>
                      <span className="bg-white/10 px-1.5 py-0.5 rounded border border-white/5">K</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => setIsRightOpen(true)}
                    className="lg:hidden p-2 rounded-full hover:bg-white/10 text-foreground relative flex-shrink-0 ml-1"
                  >
                    <div className="absolute top-2 right-2 w-1.5 h-1.5 bg-destructive rounded-full" />
                    <Bell className="w-5 h-5" />
                  </button>
                </div>
              </>
            )}
          </header>

          {/* Main Content Card (The massive inner box) */}
          <div className="glass-panel rounded-[2rem] flex-1 overflow-hidden flex flex-col relative w-full shadow-inner border border-white/5">
            <div className="flex-1 px-4 md:px-6 pb-6 pt-4 overflow-y-auto no-scrollbar relative z-10 w-full h-full">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="h-full w-full"
              >
                <Outlet />
              </motion.div>
            </div>
          </div>
          
        </div>

        {/* Mobile Overlay - Right */}
        <AnimatePresence>
          {isRightOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsRightOpen(false)}
              className="absolute inset-0 bg-black/50 z-40 lg:hidden rounded-[2rem]"
            />
          )}
        </AnimatePresence>

        {/* Right Column (Pillar) */}
        <div className={`
          absolute inset-y-0 right-0 z-50 p-3 lg:p-0 transform transition-transform duration-300 ease-in-out bg-background/90 backdrop-blur-xl lg:bg-transparent lg:backdrop-blur-none
          lg:relative lg:transform-none lg:flex h-full
          ${isRightOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
        `}>
          <RightPanel />
        </div>
        
      </div>
    </div>
  );
}