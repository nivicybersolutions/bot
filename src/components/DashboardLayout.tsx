import { ReactNode, useState, useEffect } from "react";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import { Search, Menu, Bell } from "lucide-react";
import { useLocation, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import FloatingLines from "./FloatingLines";

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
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

  const navPills = isAdminRoute
    ? [
        { label: "Overview", path: "/admin" },
        { label: "Users", path: "/admin/users" },
        { label: "MAC", path: "/admin/mac-binding" },
        { label: "Access", path: "/admin/access-control" },
        { label: "Credits", path: "/admin/credits" },
        { label: "APIs", path: "/admin/api" },
        { label: "Logs", path: "/admin/audit" },
        { label: "Reports", path: "/admin/reports" },
      ]
    : [
        { label: "Dashboard", path: "/dashboard" },
        { label: "Modules", path: "/phone-intel", paths: ["/phone-intel", "/email-intel", "/vehicle-intel", "/corporate-intel", "/intel-modules", "/standalone"] },
        { label: "History", path: "/search-history" },
        { label: "Profile", path: "/profile" },
        { label: "Wallet", path: "/wallet" },
      ];

  return (
    <div className="flex min-h-screen w-full dashboard-bg relative overflow-hidden items-center justify-center p-2 md:p-4 lg:p-6">
      {/* Floating background from user */}
      <div className="absolute inset-0 z-0 pointer-events-auto" style={{ height: '100%', width: '100%' }}>
        <FloatingLines 
          enabledWaves={["top","middle","bottom"]}
          lineCount={20}
          lineDistance={100}
          bendRadius={30}
          bendStrength={-10.5}
          interactive={true}
          parallax={true}
          linesGradient={["#040e0f", "#2b5a4b", "#4a8c76", "#b6e6ce"]}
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
                    {[1, 2, 3, 4, 5].map(i => (
                      <div key={i} className="animate-pulse h-8 w-20 rounded-full bg-white/10" />
                    ))}
                 </div>
                 <div className="ml-auto w-32 h-8 rounded-full bg-white/10 animate-pulse" />
               </div>
            ) : (
              <>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  <button 
                    onClick={() => setIsLeftOpen(true)}
                    className="md:hidden p-2 rounded-full hover:bg-white/10 text-foreground flex-shrink-0"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                  
                  <div className="flex items-center gap-1 pl-1">
                    {navPills.map((pill) => {
                      const isActive = "paths" in pill
                        ? (pill as any).paths.some((p: string) => location.pathname.startsWith(p))
                        : location.pathname === pill.path || (pill.path !== "/dashboard" && pill.path !== "/admin" && location.pathname.startsWith(pill.path));
                      return (
                        <Link
                          key={pill.label}
                          to={pill.path}
                          className={`px-4 py-2 rounded-full text-[12px] font-bold transition-all whitespace-nowrap flex-shrink-0 ${
                            isActive
                              ? "bg-foreground text-background shadow-lg scale-105"
                              : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                          }`}
                        >
                          {pill.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
                
                {/* Search and Notif */}
                <div className="flex items-center gap-2 pr-1">
                  <div className="hidden lg:flex items-center gap-2 bg-black/40 rounded-full px-4 py-2 border border-white/5">
                    <Search className="w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      placeholder="Search modules..."
                      className="bg-transparent text-[11px] font-medium text-foreground placeholder:text-muted-foreground outline-none w-24 xl:w-32"
                    />
                  </div>
                  <button 
                    onClick={() => setIsRightOpen(true)}
                    className="lg:hidden p-2 rounded-full hover:bg-white/10 text-foreground relative flex-shrink-0"
                  >
                    <Bell className="w-5 h-5" />
                  </button>
                </div>
              </>
            )}
          </header>

          {/* Main Content Card (The massive inner box) */}
          <div className="glass-panel rounded-[2rem] flex-1 overflow-hidden flex flex-col relative w-full shadow-inner border border-white/5">
            {title && (
              <div className="px-6 pt-6 pb-2 flex items-center justify-between">
                <h1 className="text-xl font-bold tracking-tight text-foreground">{title}</h1>
              </div>
            )}
            <div className="flex-1 px-4 md:px-6 pb-6 pt-4 overflow-y-auto no-scrollbar">
              <AnimatePresence mode="wait">
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="h-full"
                >
                  {children}
                </motion.div>
              </AnimatePresence>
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