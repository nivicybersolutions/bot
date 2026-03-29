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

  // Close panels on route change (mobile)
  useEffect(() => {
    setIsLeftOpen(false);
    setIsRightOpen(false);
  }, [location.pathname]);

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
    <div className="flex min-h-screen dashboard-bg p-2 gap-2 relative overflow-hidden">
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
      {/* Mobile Overlay - Left */}
      <AnimatePresence>
        {isLeftOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsLeftOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Left Panel - Responsive */}
      <div className={`
        fixed inset-y-0 left-0 z-50 p-2 transform transition-transform duration-300 ease-in-out md:relative md:transform-none md:p-0 md:flex
        ${isLeftOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        <LeftPanel />
      </div>

      {/* Center Content */}
      <div className="flex-1 flex flex-col min-w-0 glass-panel rounded-2xl overflow-hidden relative z-10 w-full">
        {/* Top nav pills */}
        <header className="flex items-center justify-between px-3 md:px-4 py-3 border-b border-border">
          <div className="flex items-center gap-1 md:gap-2 overflow-x-auto no-scrollbar">
            <button 
              onClick={() => setIsLeftOpen(true)}
              className="md:hidden p-1.5 rounded-md hover:bg-secondary text-foreground flex-shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden md:block w-2 h-2 rounded-full bg-muted-foreground mr-1" />
            {navPills.map((pill) => {
              const isActive = "paths" in pill
                ? (pill as any).paths.some((p: string) => location.pathname.startsWith(p))
                : location.pathname === pill.path || (pill.path !== "/dashboard" && pill.path !== "/admin" && location.pathname.startsWith(pill.path));
              return (
                <Link
                  key={pill.label}
                  to={pill.path}
                  className={`px-3 md:px-4 py-1.5 rounded-full text-[11px] font-medium transition-all whitespace-nowrap flex-shrink-0 ${
                    isActive
                      ? "bg-foreground text-background"
                      : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {pill.label}
                </Link>
              );
            })}
          </div>
          <div className="flex items-center gap-2 pl-2">
            <div className="hidden lg:flex items-center gap-2 bg-secondary rounded-full px-3 py-1.5">
              <Search className="w-3 h-3 text-muted-foreground" />
              <input
                placeholder="Search..."
                className="bg-transparent text-[11px] text-foreground placeholder:text-muted-foreground outline-none w-20 xl:w-28"
              />
            </div>
            <button 
              onClick={() => setIsRightOpen(true)}
              className="lg:hidden p-1.5 rounded-md hover:bg-secondary text-foreground relative flex-shrink-0"
            >
              <Bell className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Page title */}
        {title && (
          <div className="px-5 pt-4 pb-1">
            <h1 className="text-sm font-semibold text-foreground">{title}</h1>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 p-3 md:p-5 overflow-y-auto">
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

        {/* Bottom bar */}
        <div className="flex items-center justify-between px-4 md:px-5 py-3 border-t border-border">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-foreground" />
            <div className="w-2 h-2 rounded-full bg-muted-foreground/50" />
            <div className="w-2 h-2 rounded-full bg-muted-foreground/50" />
            <div className="w-6 h-px bg-border ml-1" />
          </div>
          <div className="w-14 h-7 rounded-full bg-secondary border border-border flex items-center px-1">
            <div className="w-5 h-5 rounded-full bg-generic-gradient ml-auto shadow-sm" />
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
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Right Panel - Responsive */}
      <div className={`
        fixed inset-y-0 right-0 z-50 p-2 transform transition-transform duration-300 ease-in-out lg:relative lg:transform-none lg:p-0 lg:flex
        ${isRightOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
      `}>
        <RightPanel />
      </div>
    </div>
  );
}