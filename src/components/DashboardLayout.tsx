import { useState, useEffect, useRef } from "react";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import { 
  Search, Bell, User, Settings, LogOut, Menu, 
  ChevronRight, LayoutGrid, Shield, Clock, Zap, 
  CreditCard, Loader2, Database, Globe, Phone, Mail, Hash, FileText, Activity
} from 'lucide-react';
import { useLocation, Outlet, useNavigate, Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAccessControl } from "@/hooks/useAccessControl";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";

const NAV_ITEMS = [
  { id: "phone", name: "Phone Intelligence", path: "/phone-intel", category: "Engine", icon: Phone },
  { id: "email", name: "Email Intelligence", path: "/email-intel", category: "Engine", icon: Mail },
  { id: "vehicle", name: "Vehicle Intelligence", path: "/vehicle-intel", category: "Engine", icon: Hash },
  { id: "corporate", name: "Corporate Intelligence", path: "/corporate-intel", category: "Engine", icon: Zap },
  { name: "Admin Dashboard", path: "/admin", category: "Admin", icon: Shield },
  { name: "User Management", path: "/admin/users", category: "Admin", icon: Shield },
  { name: "Audit Logs", path: "/admin/audit", category: "Admin", icon: FileText },
  { name: "Reports", path: "/admin/reports", category: "Admin", icon: FileText },
  { name: "Themes", path: "/admin/themes", category: "Admin", icon: Shield },
  { name: "Wallet/Credits", path: "/wallet", category: "System", icon: CreditCard },
  { name: "Profile Settings", path: "/profile", category: "System", icon: User },
];

const UTILITY_SEARCH = [
  { keywords: ["recharge", "pay", "credit", "money", "wallet", "add"], name: "Add Credits / Wallet", path: "/wallet", icon: CreditCard },
  { keywords: ["profile", "settings", "password", "account", "logout"], name: "Account Settings", path: "/profile", icon: User },
  { keywords: ["help", "support", "contact", "issue"], name: "Support Center", path: "/profile", icon: Phone },
  { keywords: ["vehicle", "car", "bike", "rc", "plate"], name: "Vehicle Intelligence", path: "/vehicle-intel", icon: Hash },
  { keywords: ["phone", "mobile", "call", "sim"], name: "Phone Intelligence", path: "/phone-intel", icon: Phone },
  { keywords: ["email", "mail", "gmail", "outlook"], name: "Email Intelligence", path: "/email-intel", icon: Mail },
  { keywords: ["referral", "refer", "invite", "reward", "bonus", "share"], name: "Referral Program", path: "/profile", icon: User },
];

// Search State
interface SubModule {
  id: string;
  name: string;
  module_id: string;
}

interface SearchResult {
  type: string;
  name: string;
  path?: string;
  id?: string;
  icon?: React.ComponentType<{ className?: string }>;
  subtitle?: string;
  preview?: string | null;
}

export function DashboardLayout() {

  const location = useLocation();
  const navigate = useNavigate();
  const [isLeftOpen, setIsLeftOpen] = useState(false);
  const [isRightOpen, setIsRightOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [adminNotifications, setAdminNotifications] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const { hasAccess } = useAccessControl();
  const { profile, isLoading: authLoading } = useAuth();

  const { theme } = useTheme();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!profile?.is_admin) return;

    const fetchUnreadCount = async () => {
      try {
        const { count, error: countErr } = await supabase
          .from('admin_notifications')
          .select('*', { count: 'exact', head: true })
          .eq('read', false);
        
        if (countErr) throw countErr;
        setUnreadCount(count || 0);

        const { data: notifications, error: notifErr } = await supabase
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10);
        
        if (notifErr) throw notifErr;
        setAdminNotifications(notifications || []);
      } catch (err: any) {
        console.error('[DashboardLayout] Notification handshake failure:', err.message);
      }
    };

    fetchUnreadCount();

    // REALTIME PROTOCOL: Subscribe to administrative alerts
    const channel = supabase
      .channel('admin-alerts')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_notifications' },
        () => fetchUnreadCount()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile]);

  // Admin Route Guard: block non-admins from /admin/* paths
  const isAdminRoute = location.pathname.startsWith("/admin");
  if (!authLoading && isAdminRoute && profile && !profile.is_admin) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <div className="text-center space-y-6">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-destructive/10 mb-4">
            <Shield className="w-12 h-12 text-destructive animate-pulse" />
          </div>
          <h1 className="text-7xl font-black text-foreground tracking-tighter">404</h1>
          <div className="space-y-2">
             <p className="text-lg text-foreground uppercase tracking-[0.2em] font-black">ACCESS DENIED / NOT FOUND</p>
             <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold max-w-sm mx-auto leading-relaxed">
               You are attempting to breach a secure sector. Your clearance level is insufficient for this route.
             </p>
          </div>
          <button 
            onClick={() => navigate('/dashboard')}
            className="mt-8 px-8 py-4 bg-primary text-primary-foreground hover:bg-primary/90 rounded-2xl uppercase tracking-[0.2em] text-[11px] font-black transition-all shadow-[0_0_20px_rgba(168,240,198,0.2)]"
          >
            RETURN TO SAFE SECTOR
          </button>
        </div>
      </div>
    );
  }

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [subModules, setSubModules] = useState<SubModule[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);

  // Fetch sub-modules for deep search
  useEffect(() => {
    const fetchSubModules = async () => {
      try {
        const { data, error } = await supabase.from('sub_modules').select('id, name, module_id');
        if (error) throw error;
        if (data) setSubModules(data);
      } catch (err: any) {
        console.error('[DashboardLayout] Failed to fetch sub_modules:', err.message);
        setSubModules([]);
      }
    };
    fetchSubModules();
  }, []);

  useEffect(() => {
    const clockTimer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(clockTimer);
  }, []);

  useEffect(() => {
    setIsLeftOpen(false);
    setIsRightOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    // DOM Settle Period
    const timer = setTimeout(() => setIsLoading(false), 100);
    return () => clearTimeout(timer);
  }, []);

  // Omni-Search Logic
  useEffect(() => {
    const performSearch = async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        return;
      }

      setIsSearching(true);
      const query = searchQuery.trim();
      
      // SECURITY SHIELD: Detect and Intercept Malicious Payloads
      const threatPatterns = [
        /<script/i, /javascript:/i, /onerror=/i, /onload=/i, 
        /UNION SELECT/i, /DROP TABLE/i, /DELETE FROM/i, /--/i, /;/i,
        /\/\*/i, /\*\//i, /xp_/i
      ];
      
      const isThreat = threatPatterns.some(pattern => pattern.test(query));
      
      if (isThreat) {
        console.error("[SECURITY] Malicious payload detected in search vector.");
        // Log alert to admin_notifications
        await supabase.from('admin_notifications').insert({
          type: 'SECURITY_THREAT',
          node_name: 'Search Firewall',
          reason: `High-risk payload detected from user ${profile?.id || 'Unknown'}: "${query.substring(0, 50)}..."`,
          read: false
        });
        setSearchResults([{
          type: "Security",
          name: "THREAT INTERCEPTED",
          subtitle: "Payload logged for administrative review",
          icon: Shield
        }]);
        setIsSearching(false);
        return;
      }

      // A. Sub-Module Matches (Deep Linking)
      const subModuleMatches = subModules
        .filter(sm => sm.name.toLowerCase().includes(query.toLowerCase()))
        .map(sm => ({
          type: "Sub-Module",
          name: sm.name,
          subtitle: "Neural Pathway",
          path: `/module-selection/${sm.module_id}?sub=${sm.id}`,
          icon: Zap
        }));

      const sanitizedQuery = query.toLowerCase()
        .replace(/[\\%_]/g, '\\$&') // SQL Escape
        .replace(/[<>]/g, ''); // Basic XSS Scrub
      const results: any[] = [];

      // A. Intelligent Routing Detection
      const isPhone = /^\d+$/.test(query) && query.length > 5;
      const isEmail = query.includes('@');

      if (isPhone && hasAccess("phone")) {
        results.push({ type: "Directive", name: `Analyze Phone: ${query}`, path: "/phone-intel", icon: Phone });
      }
      if (isEmail && hasAccess("email")) {
        results.push({ type: "Directive", name: `Trace Email: ${query}`, path: "/email-intel", icon: Mail });
      }

      // Helper for fuzzy matching (Subsequence matching for "similar keystrokes")
      const isFuzzyMatch = (target: string, search: string) => {
        const t = target.toLowerCase();
        const s = search.toLowerCase().trim();
        if (s.length < 2) return t.includes(s);
        if (t.includes(s)) return true;
        
        // Character subsequence check
        let i = 0; let j = 0;
        while (i < s.length && j < t.length) {
          if (s[i] === t[j]) i++;
          j++;
        }
        return i === s.length;
      };

      // B. Utility & Keyword Matches
      const utilityMatches = UTILITY_SEARCH.filter(item => 
        item.keywords.some(kw => isFuzzyMatch(kw, query)) || 
        isFuzzyMatch(item.name, query)
      ).map(item => ({ 
        type: "Action", 
        name: item.name, 
        path: item.path, 
        icon: item.icon,
        subtitle: "System Directive"
      }));

      // C. Navigation Menu Matches
      const navMatches = NAV_ITEMS.filter(item => {
        if ("id" in item && !hasAccess(item.id as string)) return false;
        return isFuzzyMatch(item.name, query) || isFuzzyMatch(item.category, query);
      }).map(item => ({ 
        type: "Module", 
        name: item.name, 
        path: item.path, 
        icon: item.icon,
        subtitle: item.category
      }));

      // D. Database Queries (Parallel)
      try {
        const queries: Promise<any>[] = [];
        
        // Search Profiles and Admins (Admins only for deep search)
        if (profile?.is_admin) {
          // Profiles
          let profileQuery = supabase
            .from('profiles')
            .select('id, full_name, email, role');
          
          // Use .or for text fields. UUIDs cannot use ilike in Postgres without casting.
          const orFilter = `full_name.ilike.%${sanitizedQuery}%,email.ilike.%${sanitizedQuery}%`;
          
          queries.push(
            (profileQuery
              .or(orFilter)
              .limit(5) as any).then(({ data, error }: any) => {
                if (error) {
                  console.error("[Search] Profile Query Error:", error);
                  return [];
                }
                return (data || []).map((u: any) => ({
                  type: 'Subject',
                  name: u.full_name,
                  subtitle: u.email || u.role,
                  id: u.id,
                  path: `/admin/dossier/${u.id}`,
                  icon: User
                }));
              })
          );

          // Admins
          queries.push(
            (supabase
              .from('admins')
              .select('id, full_name, role')
              .ilike('full_name', `%${sanitizedQuery}%`)
              .limit(3) as any).then(({ data, error }: any) => {
                if (error) {
                  console.error("[Search] Admin Query Error:", error);
                  return [];
                }
                return (data || []).map((u: any) => ({
                  type: "Staff",
                  name: u.full_name,
                  subtitle: `Command Personnel • ${u.role}`,
                  id: u.id,
                  path: `/admin/dossier/${u.id}`,
                  icon: Shield
                }));
              })
          );
        }

        // History Search (OMNI-SEARCH RLS EXCEPTION)
        // Admins intentionally bypass Row-Level Security (RLS) to perform global searches 
        // across all user history for incident response and oversight.
        // Compensating Controls: Audit logging is triggered on the backend for admin actions. 
        // For standard operators, we strictly enforce scope limits by applying user_id.
        let historyQuery = supabase
          .from('search_history')
          .select('id, query, module, created_at, result_summary, profiles(full_name)')
          .or(`query.ilike.%${sanitizedQuery}%,module.ilike.%${sanitizedQuery}%,ip_address.ilike.%${sanitizedQuery}%,mac_address.ilike.%${sanitizedQuery}%`)
          .order('created_at', { ascending: false })
          .limit(10);

        if (!profile?.is_admin && profile?.id) {
          historyQuery = historyQuery.eq('user_id', profile.id);
        }
        
        queries.push(
          (historyQuery as any).then(({ data, error }: any) => {
            if (error) return [];
            return (data || []).map((h: any) => {
              const profileData = Array.isArray(h.profiles) ? h.profiles[0] : h.profiles;
              const resultPreview = h.result_summary?.preview || '';
              return {
                type: "History",
                name: h.query,
                subtitle: profile?.is_admin 
                  ? `By ${profileData?.full_name || 'Unknown Agent'} • ${h.module}`
                  : `Recent ${h.module} search`,
                preview: resultPreview ? `Preview: ${resultPreview.substring(0, 40)}...` : null,
                path: profile?.is_admin ? `/admin/audit` : `/search-history`,
                icon: Clock
              };
            });
          })
        );
        
        // E. Payment & Subscription History
        if (profile?.id) {
          let subsQuery = supabase
            .from('subscriptions')
            .select('id, amount, status, created_at, plan_name')
            .or(`plan_name.ilike.%${sanitizedQuery}%,status.ilike.%${sanitizedQuery}%`)
            .order('created_at', { ascending: false })
            .limit(3);
            
          if (!profile.is_admin) {
            subsQuery = subsQuery.eq('user_id', profile.id);
          }

          queries.push(
            (subsQuery as any).then(({ data, error }: any) => {
                if (error) return [];
                return (data || []).map((s: any) => {
                  const safeStatus = s.status || 'UNKNOWN';
                  return {
                    type: "Payment",
                    name: `₹${s.amount} - ${s.plan_name}`,
                    subtitle: `${safeStatus.toUpperCase()} • ${new Date(s.created_at).toLocaleDateString()}`,
                    path: profile?.is_admin ? `/admin/credits` : `/credit-management`,
                    icon: CreditCard
                  };
                });
              })
          );
        }

        const dbResults = await Promise.all(queries);
        const flattenedDb = dbResults.flat();

        const allResults = [...results, ...subModuleMatches, ...utilityMatches, ...navMatches, ...flattenedDb];
        
        // Add manual fallback if no matches or always for numbers
        if (allResults.length === 0 || /^\d+$/.test(query)) {
           allResults.push({
             type: "Directive",
             name: `Perform Global Database Scan for: ${query}`,
             path: profile?.is_admin ? "/admin/audit" : "/search-history",
             icon: Search,
             subtitle: "Execute deep search on mainframe"
           });
        }

        setSearchResults(allResults);
      } catch (err: any) {
        console.error('[DashboardLayout] Search queries failed:', err.message);
        setSearchResults([
          ...results,
          ...subModuleMatches,
          ...utilityMatches,
          ...navMatches
        ]);
      } finally {
        setIsSearching(false);
      }
    };

    const delayDebounceFn = setTimeout(() => {
      performSearch();
    }, 400);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, profile?.id, profile?.is_admin, subModules, hasAccess]);

  // Click outside listener for search and notifications
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchQuery("");
      }
      
      const bellBtn = document.getElementById('notification-bell-btn');
      const dropdown = document.getElementById('notification-dropdown');
      if (bellBtn && dropdown && !bellBtn.contains(event.target as Node) && !dropdown.contains(event.target as Node)) {
        setIsNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Compute dynamic layout styles based on theme
  const isImmersive = theme?.layout === 'immersive';
  const isCompact = theme?.layout === 'compact';
  const isMinimal = theme?.layout === 'minimal';
  
  const outerPadding = (isImmersive || isMinimal) ? 'p-0' : 'p-2 md:p-4 lg:p-6';
  const maxWidth = (isImmersive || isMinimal) ? 'max-w-none rounded-none' : isCompact ? 'max-w-[1080px]' : 'max-w-[1600px]';
  // Use `svh` on mobile to avoid address-bar layout jumps
  const heightClass = (isImmersive || isMinimal) ? 'h-full min-h-[100svh]' : 'min-h-[100svh] md:h-[92vh]';
  const borderRadius = isImmersive ? 'rounded-[4rem]' : isMinimal ? 'rounded-none' : 'rounded-[3rem]';
  
  // Immersive Canvas: Elevated Floating Intelligence
  // Fluid Matrix: Translucent Edge-to-Edge Fluidity
  const layoutClass = isImmersive 
    ? 'border-none bg-transparent shadow-none' 
    : isMinimal
      ? 'border-none bg-transparent backdrop-blur-none shadow-none'
      : isCompact 
        ? 'border-primary/20 shadow-[0_0_50px_rgba(var(--primary),0.05)] bg-black/40'
        : 'border-white/5 bg-card/20';

  return (
    <div className={`flex min-h-screen w-full relative overflow-hidden items-center justify-center ${outerPadding}`}>
        {/* Ambient Depth Layer for Immersive Mode */}
        {isImmersive && (
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            <div className="absolute top-[5%] left-[15%] w-[600px] h-[600px] bg-primary/10 rounded-full blur-[180px] animate-pulse" />
            <div className="absolute bottom-[5%] right-[15%] w-[500px] h-[500px] bg-primary/5 rounded-full blur-[150px] animate-pulse transition-all" />
          </div>
        )}

      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.3 }}
        className={`${maxWidth} w-full ${heightClass} ${layoutClass} flex ${isImmersive ? 'p-4 md:p-10 gap-6 md:gap-12' : 'p-5 gap-5'} ${borderRadius} relative z-10 highlight-dashboard transition-all duration-700`}
      >
        {/* Mobile Sidebar Overlay */}
        <AnimatePresence>
          {isLeftOpen && (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={() => setIsLeftOpen(false)} 
              className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70 backdrop-blur-sm z-[150] md:hidden rounded-[2rem]" 
            />
          )}
        </AnimatePresence>

        {/* Mobile Right Panel Overlay */}
        <AnimatePresence>
          {isRightOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsRightOpen(false)}
              className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70 backdrop-blur-sm z-[150] lg:hidden rounded-[2rem]"
            />
          )}
        </AnimatePresence>

        {/* Sidebar Navigation */}
        <div className={`absolute inset-y-0 left-0 z-[200] w-[80vw] max-w-[340px] transform transition-all duration-500 ease-[0.22, 1, 0.36, 1] md:bg-transparent md:backdrop-blur-none md:relative md:transform-none md:flex md:w-[200px] md:max-w-none h-full md:border-none ${isLeftOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
          bg-gradient-to-b from-[#0b0b0b]/85 via-[#070707]/70 to-[#000000]/80 backdrop-blur-3xl border-r border-white/10
          rounded-r-[2.25rem] shadow-[0_30px_80px_rgba(0,0,0,0.8)] ring-1 ring-white/5 p-3
        `}>
          <div className="w-full relative h-full flex flex-col">
            <LeftPanel />
          </div>
        </div>

        <div className="flex-1 flex flex-col min-w-0 h-full gap-5 relative">
          <header className={`glass-panel rounded-full flex items-center justify-between px-3 py-2 flex-shrink-0 border border-white/5 relative z-[100] !overflow-visible ${isLoading ? 'opacity-90' : ''}`}>
            {isLoading ? (
               <div className="flex items-center gap-2 w-full px-2">
                 <div className="flex gap-2"><div className="animate-pulse h-8 w-48 rounded-full bg-white/10" /></div>
                 <div className="ml-auto w-32 md:w-64 h-8 rounded-full bg-white/10 animate-pulse" />
               </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 md:gap-2 pl-1 md:pl-3 py-1 flex-shrink-0">
                  <button onClick={() => setIsLeftOpen(true)} className="md:hidden p-2 rounded-xl hover:bg-white/10 text-white flex-shrink-0 transition-all active:scale-90"><Menu className="w-5 h-5" /></button>
                  <div className="flex items-center gap-2 md:gap-3 font-bold tracking-widest uppercase relative group">
                     <span className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full bg-primary shadow-[0_0_12px_rgba(var(--primary),0.6)] animate-pulse flex-shrink-0" title="System Operational" />
                     <span className="text-[10px] sm:text-xs md:text-[16px] text-white tracking-[0.1em] md:tracking-[0.2em] font-black font-mono whitespace-nowrap overflow-hidden text-ellipsis max-w-[100px] xs:max-w-[140px] sm:max-w-none transition-all">CYBER CHITRAGUPTA</span>
                  </div>
                </div>
                
                <div className="flex-1 flex justify-center px-4" ref={searchRef}>
                  <div className={`
                    relative flex items-center gap-3 h-10 transition-all duration-300
                    ${isSearchFocused ? 'w-full max-w-xl' : 'w-full max-w-md'}
                    bg-white/5 border border-white/10 rounded-xl px-4
                    focus-within:border-primary/40 focus-within:bg-white/[0.08]
                    focus-within:shadow-[0_0_20px_rgba(var(--primary),0.15)]
                  `} onClick={() => setIsSearchFocused(true)}>
                    <Search className={`w-4 h-4 transition-colors ${isSearchFocused ? 'text-primary' : 'text-muted-foreground'}`} />
                    <input
                      placeholder="Search Intelligence..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onFocus={() => setIsSearchFocused(true)}
                      onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
                      className="bg-transparent text-xs font-mono w-full text-foreground placeholder:text-muted-foreground/50 outline-none tracking-widest border-none focus:ring-0"
                    />
                    {isSearching && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                    
                    {/* Tactical Edge Accent */}
                    <div className="absolute inset-y-2 right-0 w-px bg-white/10" />

                    {/* SEARCH RESULTS DROPDOWN */}
                    <AnimatePresence>
                      {searchQuery && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          className="absolute top-[calc(100%+8px)] left-0 right-0 bg-[#0a0a0a]/95 backdrop-blur-3xl border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden z-[999]"
                        >
                          <div className="p-2 max-h-[400px] overflow-y-auto no-scrollbar">
                            {isSearching ? (
                              <div className="py-8 text-center">
                                <Loader2 className="w-5 h-5 animate-spin text-primary mx-auto mb-2" />
                                <p className="text-[9px] uppercase font-black text-primary/40 tracking-[0.3em]">Scanning Matrix...</p>
                              </div>
                            ) : searchResults.length > 0 ? (
                              <div className="space-y-1">
                                {searchResults.map((res, i) => (
                                  <button 
                                    key={i}
                                    onClick={() => { 
                                      if (res.path && (res.type === 'Subject' || res.type === 'Staff')) {
                                        if (profile?.is_admin) {
                                          navigate(res.path);
                                        } else {
                                          toast.error("ACCESS DENIED", { 
                                            description: "Neural clearance insufficient for dossier access." 
                                          });
                                        }
                                      } else {
                                        navigate(res.path || "/");
                                      }
                                      setSearchQuery(""); 
                                    }}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 rounded-xl transition-all group border border-transparent hover:border-white/5"
                                  >
                                    <div className={`p-2 rounded-lg ${
                                      res.type === 'Directive' ? 'bg-success/10 text-success' : 
                                      res.type === 'Subject' ? 'bg-orange-500/10 text-orange-400' :
                                      'bg-primary/10 text-primary'
                                    }`}>
                                      {res.icon ? <res.icon className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
                                    </div>
                                    <div className="text-left">
                                      <p className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">{res.name}</p>
                                      <p className="text-[8px] text-muted-foreground uppercase tracking-widest font-black mt-0.5">{res.type}</p>
                                    </div>
                                    <ChevronRight className="w-3 h-3 ml-auto text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <div className="py-8 text-center opacity-40">
                                <p className="text-[9px] font-black uppercase tracking-[0.3em]">No mainframe matches</p>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex items-center gap-2 pr-2 relative">
                  {/* Mobile quick access to right panel */}
                  {!(isCompact || isMinimal) && (
                    <button
                      onClick={() => setIsRightOpen(true)}
                      className="lg:hidden p-2 rounded-xl hover:bg-white/10 text-foreground flex-shrink-0 transition-all active:scale-90"
                      aria-label="Open right panel"
                      type="button"
                    >
                      <LayoutGrid className="w-5 h-5" />
                    </button>
                  )}

                  <button 
                    id="notification-bell-btn"
                    onClick={() => setIsNotificationsOpen(!isNotificationsOpen)} 
                    className={`p-2 rounded-xl transition-all relative flex-shrink-0 group active:scale-95 ${isNotificationsOpen ? 'bg-primary/20 text-primary' : 'hover:bg-white/10 text-foreground'}`}
                  >
                    {unreadCount > 0 && (
                      <div className="absolute top-1.5 right-1.5 w-3.5 h-3.5 bg-destructive rounded-full flex items-center justify-center text-[7px] font-black text-white shadow-[0_0_10px_#ef4444] group-hover:scale-110 transition-transform z-10 border border-black">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </div>
                    )}
                    <Bell className={`w-4.5 h-4.5 ${isNotificationsOpen ? 'animate-none' : 'group-hover:rotate-12 transition-transform'}`} />
                  </button>

                  <AnimatePresence>
                    {isNotificationsOpen && (
                      <motion.div 
                        id="notification-dropdown"
                        initial={{ opacity: 0, y: 15, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 15, scale: 0.95 }}
                        className="absolute top-[calc(100%+12px)] right-0 w-80 bg-[#0a0a0a]/95 backdrop-blur-3xl border border-white/10 rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden z-[1000]"
                      >
                        <div className="p-6 border-b border-white/5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Activity className="w-3.5 h-3.5 text-primary" />
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white">Neural Alerts</h3>
                          </div>
                          <span className="text-[9px] font-black text-white/20 uppercase tracking-widest">{adminNotifications.length} Signal{adminNotifications.length !== 1 ? 's' : ''}</span>
                        </div>

                        <div className="max-h-[400px] overflow-y-auto cyber-scroll p-3 space-y-2">
                          {adminNotifications.length === 0 ? (
                            <div className="py-12 text-center opacity-30">
                              <Bell className="w-8 h-8 mx-auto mb-3 text-white/20" />
                              <p className="text-[9px] font-black uppercase tracking-[0.3em]">No incoming signals</p>
                            </div>
                          ) : (
                            adminNotifications.map((n, i) => (
                              <motion.button 
                                key={n.id}
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.05 }}
                                onClick={async () => {
                                  try {
                                    const { error } = await supabase.from('admin_notifications').update({ read: true }).eq('id', n.id);
                                    if (error) throw error;
                                    setAdminNotifications(prev => prev.map(notif => notif.id === n.id ? { ...notif, read: true } : notif));
                                    setUnreadCount(prev => Math.max(0, prev - 1));
                                  } catch (err: any) {
                                    console.error('[DashboardLayout] Failed to mark notification as read:', err.message);
                                  }
                                }}
                                className={`w-full text-left p-4 rounded-[1.5rem] border transition-all group relative overflow-hidden ${n.read ? 'bg-black/20 border-white/5 opacity-50' : 'bg-primary/5 border-primary/20 hover:border-primary/40'}`}
                              >
                                {!n.read && <div className="absolute top-0 left-0 w-1 h-full bg-primary" />}
                                <div className="flex items-center justify-between mb-2">
                                  <span className={`text-[8px] font-black uppercase tracking-widest ${n.read ? 'text-zinc-500' : 'text-primary'}`}>
                                    {n.type?.replace(/_/g, ' ') || 'SYSTEM ALERT'}
                                  </span>
                                  <span className="text-[7px] text-zinc-600 font-mono">
                                    {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                                <p className={`text-[10px] leading-tight font-black uppercase tracking-tight ${n.read ? 'text-zinc-400' : 'text-white'}`}>
                                  {n.node_name || 'Central Command'}
                                </p>
                                <p className="text-[9px] text-muted-foreground line-clamp-2 mt-1.5 font-bold">
                                  {n.reason}
                                </p>
                              </motion.button>
                            ))
                          )}
                        </div>

                        <button 
                          onClick={() => { navigate('/admin/audit'); setIsNotificationsOpen(false); }}
                          className="w-full py-4 bg-white/[0.02] hover:bg-white/[0.05] border-t border-white/5 text-[9px] font-black uppercase tracking-[0.3em] text-white/40 hover:text-white transition-all"
                        >
                          Access Audit Logs
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  
                  <div className="hidden lg:flex flex-col items-end pl-3 border-l border-white/10 h-8 justify-center min-w-[80px]">
                    <span className="text-[11px] font-mono font-bold text-white tracking-widest leading-none">
                      {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
                    </span>
                  </div>
                </div>
              </>
            )}
          </header>

          <div className="glass-panel rounded-2xl flex-1 overflow-hidden flex flex-col relative w-full shadow-inner border border-white/5 no-scrollbar">
            <div className="flex-1 px-4 md:px-6 pb-6 pt-4 overflow-y-auto no-scrollbar relative z-10 w-full h-full">
              <motion.div key={location.pathname} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25, ease: "easeOut" }} className="h-full w-full">
                <Outlet />
              </motion.div>
            </div>
          </div>
        </div>

        {!(isCompact || isMinimal) && (
          <div className={`absolute inset-y-0 right-0 z-[200] w-[80vw] max-w-[360px] transform transition-transform duration-300 ease-in-out bg-background/90 backdrop-blur-xl lg:bg-transparent lg:backdrop-blur-none lg:relative lg:transform-none lg:flex lg:w-auto lg:max-w-none h-full ${isImmersive ? 'p-0' : 'p-3 lg:p-0'} ${isRightOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}`}>
            <div className="relative h-full flex flex-col">
               <RightPanel />
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}