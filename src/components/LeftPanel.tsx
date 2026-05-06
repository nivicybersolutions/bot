import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  LayoutDashboard, Phone, Mail, Car, Building2, Cpu, Wrench,
  History, User, Wallet, LogOut, Shield, Users, Key, FileText,
  BarChart3, Settings, MonitorSmartphone, Zap, Palette, Layers, SlidersHorizontal
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAccessControl } from "@/hooks/useAccessControl";
import logo from "@/assets/logo.png";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/lib/supabase";
import { DynamicIcon } from "@/components/ui/DynamicIcon";

interface NavItem {
  id?: string;
  icon?: React.ComponentType<{ className?: string }>;
  icon_name?: string;
  label: string;
  path: string;
  minLevel?: number;
}

const userNav = [
  { id: "dashboard", icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
  { id: "history", icon: History, label: "History", path: "/search-history" },
  { id: "profile", icon: User, label: "Profile", path: "/profile" },
  { id: "wallet", icon: Wallet, label: "Wallet", path: "/wallet" },
];

const adminNav = [
  { icon: LayoutDashboard, label: "Overview", path: "/admin" },
  { icon: Users, label: "Users", path: "/admin/users" },
  { icon: MonitorSmartphone, label: "MAC Binding", path: "/admin/mac-binding" },
  { icon: SlidersHorizontal, label: "Access", path: "/admin/access-control" },
  { icon: Wallet, label: "Credits", path: "/admin/credits" },
  { icon: Key, label: "API Mgmt", path: "/admin/api" },
  { icon: FileText, label: "Audit Logs", path: "/admin/audit" },
  { icon: BarChart3, label: "Reports", path: "/admin/reports" },
  { icon: Palette, label: "Themes", path: "/admin/themes" },
  { icon: Layers, label: "Add Modules", path: "/admin/add-modules" },
  { icon: Settings, label: "Settings", path: "/admin/settings" },
];

export function LeftPanel() {
  const lastRefreshed = useAppRefresh();


  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, logout, isLoading: authLoading } = useAuth();
  const { hasAccess } = useAccessControl();
  const isAdminRoute = location.pathname.startsWith("/admin");
  const [dynamicUserNav, setDynamicUserNav] = useState<NavItem[]>(userNav);
  const navItems = isAdminRoute ? adminNav : dynamicUserNav;
  const level = profile?.level ?? 1;

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchNav = async () => {
      try {
        const { data, error } = await supabase.from('modules').select('*').order('sort_order');
        if (error) {
          console.error('[LeftPanel] Failed to fetch nav modules:', error);
          return;
        }
        const top: NavItem[] = [{ id: "dashboard", icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" }];
        const bottom: NavItem[] = [
          { id: "history", icon: History, label: "History", path: "/search-history" },
          { id: "profile", icon: User, label: "Profile", path: "/profile" },
          { id: "wallet", icon: Wallet, label: "Wallet", path: "/wallet" },
        ];
        
        let dynamicModules: NavItem[] = [];
        if (data && data.length > 0) {
           dynamicModules = data.map(m => ({
             id: m.id,
             icon_name: m.icon_name,
             label: m.label,
             path: m.path,
             minLevel: m.min_level || 1
           }));
        }
        
        setDynamicUserNav([...top, ...dynamicModules, ...bottom]);
      } catch (e) {
         console.warn("Could not fetch dynamic modules for navigation, falling back to static base");
      }
    };
    if (!isAdminRoute) fetchNav();
  }, [isAdminRoute, lastRefreshed]);

  useEffect(() => {
    // Synchronize skeleton timing with dashboard; show skeleton on each refresh
    setIsLoading(true);
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 100);
    return () => clearTimeout(timer);
  }, [lastRefreshed]);

  const [healthStatus, setHealthStatus] = useState<'healthy' | 'degraded' | 'down'>('healthy');
  const currencySymbol = useMemo(() => {
    try {
      return new Intl.NumberFormat(navigator.language, {
        style: 'currency',
        currency: 'INR'
      }).formatToParts(0).find(p => p.type === 'currency')?.value || '₹';
    } catch {
      return '₹';
    }
  }, [lastRefreshed]);

  useEffect(() => {
    const checkHealth = async () => {
      try {
        const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
        if (error) setHealthStatus('degraded');
        else setHealthStatus('healthy');
      } catch {
        setHealthStatus('down');
      }
    };
    checkHealth();
    const interval = setInterval(() => {
      if (!document.hidden) checkHealth();
    }, 60000);
    
    const handleVisibilityChange = () => {
      if (!document.hidden) checkHealth();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [lastRefreshed]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  if (isLoading || authLoading) {
    return (
      <div className="w-[200px] flex-shrink-0 flex flex-col gap-3 h-full">
        {/* Logo Skeleton */}
        <Skeleton className="glass-panel flex-shrink-0 rounded-[1rem] px-4 py-3 h-[48px] w-full bg-white/5" />
        
        {/* Nav list Skeleton */}
        <div className="glass-panel rounded-2xl flex-1 flex flex-col p-3 overflow-hidden">
          <div className="space-y-2 mt-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
              <Skeleton key={i} className="h-8 w-full rounded-2xl bg-white/10" />
            ))}
          </div>
          <div className="mt-auto">
            <Skeleton className="h-8 w-full rounded-2xl bg-white/10" />
          </div>
        </div>

        {/* Quick Launch Skeleton */}
        <Skeleton className="glass-panel flex-shrink-0 rounded-[1.5rem] h-[90px] w-full bg-white/5" />
      </div>
    );
  }

  return (
    <div className="w-[200px] flex-shrink-0 flex flex-col gap-3 h-full">
      {/* Logo / brand pill */}
      <div className="glass-panel rounded-2xl px-2 py-1 flex items-center justify-center overflow-visible">
        <img src={logo} alt="Cyber Chitragupta" className="w-[88px] h-[88px] object-contain drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]" />
      </div>

      {/* Navigation card */}
      <div className="glass-panel rounded-2xl flex-1 flex flex-col overflow-hidden">
        <nav className="flex-1 py-2 px-2 space-y-0.5 overflow-y-auto">
          {isAdminRoute && (
            <Link
              to="/dashboard"
              className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[11px] text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors mb-1"
            >
              <Shield className="w-3.5 h-3.5 flex-shrink-0" />
              <span>← User View</span>
            </Link>
          )}
          {navItems
            .filter((item) => {
               if ("minLevel" in item && level < (item as any).minLevel) return false;
               if (!isAdminRoute && "id" in item) return hasAccess(item.id as string);
               return true;
            })
            .map((item, index) => {
              const isActive = location.pathname === item.path || (item.path !== "/dashboard" && item.path !== "/admin" && location.pathname.startsWith(item.path));
              return (
                <motion.div
                  key={item.path}
                  initial={{ opacity: 0, x: -15 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.04 + 0.3 }}
                >
                  <Link
                    to={item.path}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[11px] font-medium transition-all ${
                      isActive
                        ? "bg-foreground text-background shadow-[0_0_15px_rgba(255,255,255,0.1)]"
                        : "text-secondary-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {item.icon ? (
                       <item.icon className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? "text-background" : ""}`} />
                    ) : (
                       <DynamicIcon name={item.icon_name} className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? "text-background" : ""}`} />
                    )}
                    <span>{item.label}</span>
                  </Link>
                </motion.div>
              );
            })}

          {!isAdminRoute && profile?.is_admin && (
            <>
              <div className="border-t border-border my-1.5 mx-2" />
              <Link
                to="/admin"
                className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[11px] text-secondary-foreground hover:bg-secondary hover:text-foreground transition-colors"
              >
                <Shield className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Admin Panel</span>
              </Link>
            </>
          )}
        </nav>

        {/* Logout at bottom */}
        <div className="px-2 py-2 border-t border-border">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[11px] font-medium text-destructive hover:bg-destructive/10 w-full transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Bottom info card - Useful Wallet Widget */}
      <div className="glass-panel-subtle rounded-2xl p-4 border border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.05)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20 shadow-[0_0_10px_rgba(245,158,11,0.1)]">
              <Wallet className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Credits</span>
          </div>
          <Link to="/wallet" className="text-[9px] font-bold text-amber-500 hover:underline uppercase tracking-tighter">Top Up</Link>
        </div>
        <div className="bg-black/40 rounded-2xl p-3 border border-white/5 flex flex-col gap-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs font-black text-emerald-500/70">{currencySymbol}</span>
            <p className="text-2xl font-mono font-black text-foreground tracking-tighter leading-none">
              {profile?.credits?.toLocaleString() ?? "0"}
            </p>
          </div>
          <div className="flex items-center gap-1.5 mt-1 opacity-80">
            <div className={`w-1.5 h-1.5 rounded-full animate-pulse shadow-[0_0_8px] ${
              healthStatus === 'healthy' ? 'bg-emerald-500 shadow-emerald-500' : 
              healthStatus === 'degraded' ? 'bg-amber-500 shadow-amber-500' : 
              'bg-destructive shadow-destructive'
            }`} />
            <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest whitespace-nowrap">
              {healthStatus === 'healthy' ? 'System Operational' : 
               healthStatus === 'degraded' ? 'System Degraded' : 
               'System Offline'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}