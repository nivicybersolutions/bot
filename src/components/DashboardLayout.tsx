import { useState, useEffect, useRef, useMemo } from "react";
import { LeftPanel } from "./LeftPanel";
import { 
  Bell, User, Menu, 
  ChevronRight, Shield, Clock, Zap, ScanSearch,
  CreditCard, Loader2, Database, Phone, Mail, Hash, FileText, Activity
} from 'lucide-react';
import { useLocation, Outlet, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { getRoleFromLevel } from "@/lib/utils";
import type { PostgrestError } from "@supabase/supabase-js";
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

/** Client-side search firewall patterns — advisory only; server-side validation is authoritative. */
const THREAT_PATTERNS = [
  /<script/i, /javascript:/i, /onerror=/i, /onload=/i,
  /UNION SELECT/i, /DROP TABLE/i, /DELETE FROM/i,
  /--\s*(SELECT|DROP|DELETE|INSERT|UPDATE|ALTER|CREATE|EXEC|UNION)/i,
  /;\s*(SELECT|DROP|DELETE|INSERT|UPDATE|ALTER|CREATE|EXEC|UNION)/i,
  /\/\*/i, /\*\//i, /xp_/i
];

interface ProfileSearchRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
}
interface AdminSearchRow {
  id: string;
  full_name: string | null;
  role: string | null;
}
interface HistorySearchRow {
  id: string;
  query: string;
  module: string | null;
  created_at: string;
  result_summary: { preview?: string } | null;
  profiles: { full_name?: string | null } | { full_name?: string | null }[] | null;
}
interface SubscriptionSearchRow {
  id: string;
  amount: number | null;
  status: string | null;
  created_at: string;
  plan_name: string | null;
}

function isThreatQuery(query: string): boolean {
  return THREAT_PATTERNS.some((pattern) => pattern.test(query));
}

function tokenizeSearch(raw: string): string[] {
  return raw.toLowerCase().trim().split(/\s+/).filter(Boolean);
}

function isFuzzyMatchTarget(target: string, search: string): boolean {
  const t = target.toLowerCase();
  const s = search.toLowerCase().trim();
  if (s.length < 2) return t.includes(s);
  if (t.includes(s)) return true;
  let i = 0;
             let j = 0;
  while (i < s.length && j < t.length) {
    if (s[i] === t[j]) i++;
    j++;
  }
  return i === s.length;
}

function matchesAllTokens(tokens: string[], parts: (string | undefined | null)[]): boolean {
  if (tokens.length === 0) return true;
  const clean = parts.filter((p): p is string => !!p && String(p).length > 0);
  return tokens.every((tok) => {
    const tl = tok.toLowerCase();
    if (clean.some((p) => p.toLowerCase().includes(tl))) return true;
    return clean.some((p) => isFuzzyMatchTarget(p, tok));
  });
}

function sanitizeIlikeFragment(q: string): string {
  return q.toLowerCase().replace(/[\\%_]/g, "\\$&").replace(/[<>]/g, "");
}

function dedupeSearchResults(items: SearchResult[]): SearchResult[] {
  const seen = new Set<string>();
  const out: SearchResult[] = [];
  for (const r of items) {
    const k = `${r.type}|${r.path ?? ""}|${r.name}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

function scoreSearchResult(r: SearchResult, query: string, tokens: string[]): number {
  let s = 0;
  const q = query.toLowerCase().trim();
  const n = (r.name || "").toLowerCase();
  const sub = (r.subtitle || "").toLowerCase();
  if (q && n === q) s += 120;
  else if (q && n.includes(q)) s += 55;
  tokens.forEach((t) => {
    if (n.includes(t)) s += 28;
    if (sub.includes(t)) s += 14;
    if ((r.type || "").toLowerCase().includes(t)) s += 6;
  });
  const tier: Record<string, number> = {
    Security: 110,
    Directive: 95,
    Action: 82,
    "Sub-Module": 78,
    Module: 72,
    Subject: 52,
    Staff: 52,
    History: 42,
    Payment: 38
  };
  s += tier[r.type] || 12;
  return s;
}

const OMNIBOX_GROUP_LABEL: Record<string, string> = {
  Security: "Security",
  Directive: "Quick routes",
  Action: "Actions",
  "Sub-Module": "Sub-modules",
  Module: "Navigation",
  Subject: "Subjects",
  Staff: "Command",
  History: "History",
  Payment: "Billing"
};

const OMNIBOX_GROUP_ORDER = ["Security", "Directive", "Action", "Sub-Module", "Module", "Subject", "Staff", "History", "Payment"];

function buildLocalSearchResults(
  query: string,
  tokens: string[],
  subModules: SubModule[],
  hasAccess: (id: string) => boolean,
  profile: { id?: string; is_admin?: boolean } | null
): SearchResult[] {
  const q = query.trim();
  if (!q) return [];

  if (isThreatQuery(q)) {
    return [{
      type: "Security",
      name: "THREAT INTERCEPTED",
      subtitle: "Payload logged for administrative review",
      icon: Shield
    }];
  }

  const results: SearchResult[] = [];
  const seenPhone = new Set<string>();

  const pushPhone = (num: string) => {
    const d = num.replace(/\D/g, "");
    if (d.length < 6 || seenPhone.has(d)) return;
    seenPhone.add(d);
    if (hasAccess("phone")) {
      results.push({
        type: "Directive",
        name: `Analyze Phone: ${d}`,
        path: "/phone-intel",
        icon: Phone,
        subtitle: "Neural handset vector"
      });
    }
  };

  if (/^\d{7,}$/.test(q.replace(/\s/g, ""))) {
    pushPhone(q);
  }
  tokens.forEach((t) => {
    if (/^\d{6,}$/.test(t)) pushPhone(t);
  });

  tokens.forEach((t) => {
    if (t.includes("@") && hasAccess("email")) {
      results.push({
        type: "Directive",
        name: `Trace Email: ${t}`,
        path: "/email-intel",
        icon: Mail,
        subtitle: "Mail routing"
      });
    }
  });

  if (q.includes("@") && hasAccess("email") && !tokens.some((t) => t.includes("@"))) {
    results.push({
      type: "Directive",
      name: `Trace Email: ${q}`,
      path: "/email-intel",
      icon: Mail,
      subtitle: "Mail routing"
    });
  }

  const subModuleMatches = subModules
    .filter((sm) => matchesAllTokens(tokens, [sm.name, sm.module_id]))
    .map((sm) => ({
      type: "Sub-Module",
      name: sm.name,
      subtitle: "Neural pathway",
      path: `/module-selection/${sm.module_id}?sub=${sm.id}`,
      icon: Zap
    }));

  const utilityMatches = UTILITY_SEARCH.filter((item) =>
    matchesAllTokens(tokens, [item.name, ...item.keywords])
  ).map((item) => ({
    type: "Action",
    name: item.name,
    path: item.path,
    icon: item.icon,
    subtitle: "System directive"
  }));

  const navMatches = NAV_ITEMS.filter((item) => {
    if ("id" in item && !hasAccess(item.id as string)) return false;
    return matchesAllTokens(tokens, [item.name, item.category]);
  }).map((item) => ({
    type: "Module",
    name: item.name,
    path: item.path,
    icon: item.icon,
    subtitle: item.category
  }));

  return [...results, ...subModuleMatches, ...utilityMatches, ...navMatches];
}

function mergeAndRankResults(
  local: SearchResult[],
  remote: SearchResult[],
  query: string,
  tokens: string[]
): SearchResult[] {
  const merged = dedupeSearchResults([...local, ...remote]);
  return merged.sort(
    (a, b) =>
      scoreSearchResult(b, query, tokens) - scoreSearchResult(a, query, tokens)
  );
}

export function DashboardLayout() {

  const location = useLocation();
  const navigate = useNavigate();
  const [isLeftOpen, setIsLeftOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [adminNotifications, setAdminNotifications] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const { hasAccess } = useAccessControl();
  const { profile, authLoading } = useAuth();

  const { theme } = useTheme();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!profile?.id) return;

    const fetchUnreadCount = async () => {
      try {
        let countQuery = supabase
          .from('admin_notifications')
          .select('*', { count: 'exact', head: true })
          .eq('read', false);

        let listQuery = supabase
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10);

        if (profile.is_admin) {
          countQuery = countQuery.or(`user_id.is.null,user_id.eq.${profile.id}`);
          listQuery = listQuery.or(`user_id.is.null,user_id.eq.${profile.id}`);
        } else {
          countQuery = countQuery.eq('user_id', profile.id);
          listQuery = listQuery.eq('user_id', profile.id);
        }

        const { count, error: countErr } = await countQuery;
        if (countErr) throw countErr;
        setUnreadCount(count || 0);

        const { data: notifications, error: notifErr } = await listQuery;
        if (notifErr) throw notifErr;
        setAdminNotifications(notifications || []);
      } catch (err: any) {
        console.error('[DashboardLayout] Notification handshake failure:', err.message);
      }
    };

    fetchUnreadCount();

    const channel = supabase
      .channel(`admin-alerts:${profile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_notifications' },
        () => fetchUnreadCount()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, profile?.is_admin]);

  // Admin Route Guard logic will be handled before the final return to avoid Hook violations.
  const isAdminRoute = location.pathname.startsWith("/admin");
  const isForbiddenAdminAccess = !authLoading && isAdminRoute && profile && !profile.is_admin;

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [subModules, setSubModules] = useState<SubModule[]>([]);
  const [remoteSearchResults, setRemoteSearchResults] = useState<SearchResult[]>([]);
  const [isRemoteSearching, setIsRemoteSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);
  const lastThreatLoggedRef = useRef<string>("");

  const trimmedSearch = searchQuery.trim();
  const searchTokens = useMemo(() => tokenizeSearch(searchQuery), [searchQuery]);

  const localSearchResults = useMemo(
    () =>
      buildLocalSearchResults(
        trimmedSearch,
        searchTokens,
        subModules,
        hasAccess,
        profile
      ),
    [trimmedSearch, searchTokens, subModules, hasAccess, profile]
  );

  const baseDisplayResults = useMemo(() => {
    if (!trimmedSearch) return [];
    if (isThreatQuery(trimmedSearch)) return localSearchResults;
    return mergeAndRankResults(
      localSearchResults,
      remoteSearchResults,
      trimmedSearch,
      searchTokens
    );
  }, [
    trimmedSearch,
    searchTokens,
    localSearchResults,
    remoteSearchResults,
  ]);

  const displaySearchResults = useMemo(() => {
    if (!trimmedSearch) return [];
    const digitOnly = /^\d+$/.test(trimmedSearch.replace(/\s/g, ""));
    let out = [...baseDisplayResults];
    if (out.length === 0 || digitOnly) {
      const dup = out.some((x) =>
        x.name?.includes("Global Database Scan")
      );
      if (!dup) {
        out = [
          ...out,
          {
            type: "Directive",
            name: `Perform Global Database Scan for: ${trimmedSearch}`,
            path: profile?.is_admin ? "/admin/audit" : "/search-history",
            icon: Database,
            subtitle: "Execute deep search on mainframe",
          },
        ];
      }
    }
    return out;
  }, [trimmedSearch, baseDisplayResults, profile?.is_admin]);

  const groupedOmnibox = useMemo(() => {
    const byType = new Map<string, SearchResult[]>();
    for (const r of displaySearchResults) {
      const list = byType.get(r.type) || [];
      list.push(r);
      byType.set(r.type, list);
    }
    const sections: { label: string; type: string; items: SearchResult[] }[] = [];
    for (const type of OMNIBOX_GROUP_ORDER) {
      const items = byType.get(type);
      if (items?.length) {
        sections.push({
          label: OMNIBOX_GROUP_LABEL[type] || type,
          type,
          items,
        });
      }
    }
    for (const [type, items] of byType) {
      if (!OMNIBOX_GROUP_ORDER.includes(type)) {
        sections.push({ label: type, type, items });
      }
    }
    return sections;
  }, [displaySearchResults]);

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
  }, [location.pathname]);

  useEffect(() => {
    // DOM Settle Period
    const timer = setTimeout(() => setIsLoading(false), 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!trimmedSearch) {
      lastThreatLoggedRef.current = "";
      return;
    }
    if (!isThreatQuery(trimmedSearch)) {
      lastThreatLoggedRef.current = "";
      return;
    }
    if (lastThreatLoggedRef.current === trimmedSearch) return;
    lastThreatLoggedRef.current = trimmedSearch;
    console.error("[SECURITY] Malicious payload detected in search vector.");
    void supabase
      .from("admin_notifications")
      .insert({
        type: "SECURITY_THREAT",
        node_name: "Search Firewall",
        reason: `High-risk payload detected from user ${profile?.id || "Unknown"}: "${trimmedSearch.substring(0, 50)}${trimmedSearch.length > 50 ? "..." : ""}"`,
        read: false,
      })
      .then(({ error }) => {
        if (error)
          console.error("[SECURITY] Failed to persist threat notification:", error.message);
      });
  }, [trimmedSearch, profile?.id]);

  // Debounced remote index (profiles, history, subscriptions) — local matches are instant.
  useEffect(() => {
    if (!trimmedSearch) {
      setRemoteSearchResults([]);
      setIsRemoteSearching(false);
      return;
    }

    if (isThreatQuery(trimmedSearch)) {
      setRemoteSearchResults([]);
      setIsRemoteSearching(false);
      return;
    }

    setIsRemoteSearching(true);
    const sanitizedFragment = sanitizeIlikeFragment(trimmedSearch);

    const tick = window.setTimeout(() => {
      const run = async () => {
        try {
          const queries: PromiseLike<SearchResult[]>[] = [];

          if (profile?.is_admin) {
            queries.push(
              supabase
                .from("profiles")
                .select("id, full_name, email, role, level")
                .or(
                  `full_name.ilike.%${sanitizedFragment}%,email.ilike.%${sanitizedFragment}%`
                )
                .limit(5)
                .then((res: { data: (ProfileSearchRow & { level?: number })[] | null; error: PostgrestError | null }) => {
                  const { data, error } = res;
                  if (error) {
                    console.error("[Search] Profile Query Error:", error);
                    return [];
                  }
                  return (data || []).map((u) => ({
                    type: "Subject",
                    name: u.full_name ?? u.email ?? "Unknown subject",
                    subtitle: `${getRoleFromLevel(u.level)} • ${u.email}`,
                    id: u.id,
                    path: `/admin/dossier/${u.id}`,
                    icon: User,
                  }));
                })
            );

            queries.push(
              supabase
                .from("admins")
                .select("id, full_name, role, level")
                .ilike("full_name", `%${sanitizedFragment}%`)
                .limit(3)
                .then((res: { data: (AdminSearchRow & { level?: number })[] | null; error: PostgrestError | null }) => {
                  const { data, error } = res;
                  if (error) {
                    console.error("[Search] Admin Query Error:", error);
                    return [];
                  }
                  return (data || []).map((u) => ({
                    type: "Staff",
                    name: u.full_name ?? "Unknown staff",
                    subtitle: `Command Personnel • ${getRoleFromLevel(u.level)}`,
                    id: u.id,
                    path: `/admin/dossier/${u.id}`,
                    icon: Shield,
                  }));
                })
            );
          }

          let historyQuery = supabase
            .from("search_history")
            .select(
              "id, query, module, created_at, result_summary, profiles(full_name)"
            )
            .or(
              `query.ilike.%${sanitizedFragment}%,module.ilike.%${sanitizedFragment}%,ip_address.ilike.%${sanitizedFragment}%,mac_address.ilike.%${sanitizedFragment}%`
            )
            .order("created_at", { ascending: false })
            .limit(10);

          if (!profile?.is_admin && profile?.id) {
            historyQuery = historyQuery.eq("user_id", profile.id);
          }

          queries.push(
            historyQuery.then((res: { data: HistorySearchRow[] | null; error: PostgrestError | null }) => {
              const { data, error } = res;
              if (error) return [];
              return (data || []).map((h) => {
                const profileData = Array.isArray(h.profiles)
                  ? h.profiles[0]
                  : h.profiles;
                const resultPreview = h.result_summary?.preview || "";
                return {
                  type: "History",
                  name: h.query,
                  subtitle: profile?.is_admin
                    ? `By ${profileData?.full_name || "Unknown Agent"} • ${h.module}`
                    : `Recent ${h.module} search`,
                  preview: resultPreview
                    ? `Preview: ${resultPreview.substring(0, 40)}...`
                    : null,
                  path: profile?.is_admin ? `/admin/audit` : `/search-history`,
                  icon: Clock,
                };
              });
            })
          );

          if (profile?.id) {
            let subsQuery = supabase
              .from("subscriptions")
              .select("id, amount, status, created_at, plan_name")
              .or(
                `plan_name.ilike.%${sanitizedFragment}%,status.ilike.%${sanitizedFragment}%`
              )
              .order("created_at", { ascending: false })
              .limit(3);

            if (!profile.is_admin) {
              subsQuery = subsQuery.eq("user_id", profile.id);
            }

            queries.push(
              subsQuery.then((res: { data: SubscriptionSearchRow[] | null; error: PostgrestError | null }) => {
                const { data, error } = res;
                if (error) return [];
                return (data || []).map((s) => {
                  const safeStatus = s.status || "UNKNOWN";
                  return {
                    type: "Payment",
                    name: `₹${s.amount} - ${s.plan_name}`,
                    subtitle: `${safeStatus.toUpperCase()} • ${new Date(s.created_at).toLocaleDateString()}`,
                    path: profile?.is_admin
                      ? `/admin/credits`
                      : `/credit-management`,
                    icon: CreditCard,
                  };
                });
              })
            );
          }

          const dbResults = await Promise.all(queries);
          setRemoteSearchResults(dbResults.flat());
        } catch (err: any) {
          console.error("[DashboardLayout] Remote search failed:", err.message);
          setRemoteSearchResults([]);
        } finally {
          setIsRemoteSearching(false);
        }
      };

      void run();
    }, 380);

    return () => clearTimeout(tick);
  }, [trimmedSearch, profile?.id, profile?.is_admin]);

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
    ? 'border-none bg-black/60 shadow-none backdrop-blur-[60px]' 
    : isMinimal
      ? 'border-none bg-transparent backdrop-blur-none shadow-none'
      : isCompact 
        ? 'border-primary/20 shadow-[0_0_50px_rgba(var(--primary),0.05)] bg-black/85 backdrop-blur-[80px]'
        : 'border-white/5 bg-black/80 backdrop-blur-[80px]';

  if (isForbiddenAdminAccess) {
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
                
                <div className="flex-1 flex justify-center px-2 md:px-4" ref={searchRef}>
                  <div
                    className={`
                    relative flex flex-col rounded-2xl transition-all duration-300 overflow-visible
                    ${isSearchFocused ? 'w-full max-w-xl' : 'w-full max-w-md'}
                    bg-gradient-to-br from-white/[0.07] to-white/[0.02] border border-white/[0.12]
                    shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]
                    focus-within:border-primary/35 focus-within:shadow-[0_0_0_1px_rgba(var(--primary),0.2),0_12px_40px_rgba(0,0,0,0.45)]
                  `}
                    onClick={() => setIsSearchFocused(true)}
                  >
                    <div className="flex items-center gap-2.5 h-10 px-3">
                      <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex-shrink-0">
                        <ScanSearch className={`w-3.5 h-3.5 ${isSearchFocused ? 'text-primary' : 'text-primary/80'}`} />
                      </div>
                      <input
                        placeholder="Omni search — routes, modules, history…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onFocus={() => setIsSearchFocused(true)}
                        onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setSearchQuery('');
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="bg-transparent text-[11px] font-mono w-full text-foreground placeholder:text-muted-foreground/45 outline-none tracking-wide border-none focus:ring-0 min-w-0"
                      />
                      <div className="hidden sm:flex items-center gap-1.5 flex-shrink-0">
                        {trimmedSearch ? (
                          <span className="text-[8px] font-black uppercase tracking-widest text-primary/70 px-1.5 py-0.5 rounded-md bg-primary/10 border border-primary/15">
                            Live
                          </span>
                        ) : null}
                        {isRemoteSearching ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden />
                        ) : null}
                      </div>
                    </div>

                    <AnimatePresence>
                      {trimmedSearch && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.18 }}
                          className="absolute top-[calc(100%+10px)] left-0 right-0 bg-[#070708] border border-white/20 rounded-2xl shadow-[0_32px_80px_rgba(0,0,0,0.9)] overflow-hidden z-[999]"
                        >
                          {isRemoteSearching && (
                            <div className="px-3 py-2 border-b border-white/5 bg-primary/[0.06] flex items-center gap-2">
                              <Loader2 className="w-3 h-3 animate-spin text-primary flex-shrink-0" />
                              <p className="text-[9px] uppercase font-black text-primary/70 tracking-[0.2em]">
                                Syncing remote index…
                              </p>
                            </div>
                          )}
                          <div className="p-2 max-h-[min(420px,70vh)] overflow-y-auto no-scrollbar">
                            {!isRemoteSearching && displaySearchResults.length === 0 ? (
                              <div className="py-10 text-center opacity-40">
                                <p className="text-[9px] font-black uppercase tracking-[0.25em]">No matches</p>
                              </div>
                            ) : displaySearchResults.length > 0 ? (
                              <div className="space-y-3">
                                {groupedOmnibox.map((section) => (
                                  <div key={section.type}>
                                    <p className="px-2 pb-1.5 text-[8px] font-black uppercase tracking-[0.28em] text-muted-foreground/90">
                                      {section.label}
                                    </p>
                                    <div className="space-y-0.5">
                                      {section.items.map((res, i) => (
                                        <button
                                          key={`${section.type}-${res.path ?? ''}-${res.name}-${i}`}
                                          onClick={() => {
                                            if (res.path && (res.type === 'Subject' || res.type === 'Staff')) {
                                              if (profile?.is_admin) {
                                                navigate(res.path);
                                              } else {
                                                toast.error('ACCESS DENIED', {
                                                  description:
                                                    'Neural clearance insufficient for dossier access.',
                                                });
                                              }
                                            } else if (res.path) {
                                              navigate(res.path);
                                            }
                                            setSearchQuery('');
                                          }}
                                          className="w-full flex items-start gap-3 px-2.5 py-2 hover:bg-white/[0.06] rounded-xl transition-all group border border-transparent hover:border-white/[0.07]"
                                        >
                                          <div
                                            className={`p-2 rounded-lg flex-shrink-0 ${
                                              res.type === 'Security'
                                                ? 'bg-destructive/15 text-destructive'
                                                : res.type === 'Directive'
                                                  ? 'bg-emerald-500/10 text-emerald-400'
                                                  : res.type === 'Subject'
                                                    ? 'bg-orange-500/10 text-orange-400'
                                                    : res.type === 'History'
                                                      ? 'bg-blue-500/10 text-blue-400'
                                                      : res.type === 'Payment'
                                                        ? 'bg-violet-500/10 text-violet-400'
                                                        : 'bg-primary/10 text-primary'
                                            }`}
                                          >
                                            {res.icon ? (
                                              <res.icon className="w-3.5 h-3.5" />
                                            ) : (
                                              <Zap className="w-3.5 h-3.5" />
                                            )}
                                          </div>
                                          <div className="text-left min-w-0 flex-1">
                                            <p className="text-[11px] font-bold text-foreground group-hover:text-primary transition-colors leading-snug break-words">
                                              {res.name}
                                            </p>
                                            <p className="text-[8px] text-muted-foreground uppercase tracking-widest font-bold mt-0.5">
                                              {res.subtitle || res.type}
                                            </p>
                                            {res.preview ? (
                                              <p className="text-[9px] text-muted-foreground/80 mt-1 font-mono line-clamp-2">
                                                {res.preview}
                                              </p>
                                            ) : null}
                                          </div>
                                          <ChevronRight className="w-3 h-3 mt-1 flex-shrink-0 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : isRemoteSearching ? (
                              <div className="py-10 text-center">
                                <Loader2 className="w-5 h-5 animate-spin text-primary mx-auto mb-2" />
                                <p className="text-[9px] uppercase font-black text-primary/50 tracking-[0.28em]">Resolving…</p>
                              </div>
                            ) : null}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex items-center gap-2 pr-2 relative">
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
                        className="absolute top-[calc(100%+12px)] right-0 w-80 bg-[#0a0a0a] border border-white/20 rounded-[2.5rem] shadow-[0_30px_70px_rgba(0,0,0,0.8)] overflow-hidden z-[1000]"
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

                        {profile?.is_admin && (
                        <button 
                          onClick={() => { navigate('/admin/audit'); setIsNotificationsOpen(false); }}
                          className="w-full py-4 bg-white/[0.02] hover:bg-white/[0.05] border-t border-white/5 text-[9px] font-black uppercase tracking-[0.3em] text-white/40 hover:text-white transition-all"
                        >
                          Access Audit Logs
                        </button>
                        )}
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

          <div className="glass-panel rounded-2xl flex-1 overflow-hidden flex flex-col relative w-full shadow-inner border border-white/10 no-scrollbar bg-black/40">
            <div className="flex-1 px-4 md:px-6 pb-6 pt-4 overflow-y-auto no-scrollbar relative z-10 w-full h-full">
              <motion.div key={location.pathname} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25, ease: "easeOut" }} className="h-full w-full">
                <Outlet />
              </motion.div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}