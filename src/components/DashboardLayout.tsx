import { ReactNode } from "react";
import { AppSidebar } from "./AppSidebar";
import { RightPanel } from "./RightPanel";
import { Search, Bell } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "react-router-dom";

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const { user } = useAuth();
  const location = useLocation();

  // Determine active section for top nav pills
  const navPills = [
    { label: "Dashboard", path: "/dashboard" },
    { label: "Modules", paths: ["/phone-intel", "/email-intel", "/vehicle-intel", "/corporate-intel", "/intel-modules", "/standalone"] },
    { label: "History", path: "/search-history" },
    { label: "Profile", path: "/profile" },
    { label: "Wallet", path: "/wallet" },
  ];

  const isAdminRoute = location.pathname.startsWith("/admin");

  const adminPills = [
    { label: "Overview", path: "/admin" },
    { label: "Users", path: "/admin/users" },
    { label: "MAC", path: "/admin/mac-binding" },
    { label: "Credits", path: "/admin/credits" },
    { label: "APIs", path: "/admin/api" },
    { label: "Logs", path: "/admin/audit" },
    { label: "Reports", path: "/admin/reports" },
  ];

  const pills = isAdminRoute ? adminPills : navPills;

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <main className="flex-1 ml-[60px] mr-[260px] transition-all duration-300 flex flex-col">
        {/* Top bar with pills */}
        <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
          <div className="flex items-center justify-between px-5 h-[56px]">
            <div className="flex items-center gap-1.5">
              {pills.map((pill) => {
                const isActive = "paths" in pill
                  ? (pill as any).paths.some((p: string) => location.pathname.startsWith(p))
                  : location.pathname === pill.path || (pill.path !== "/dashboard" && pill.path !== "/admin" && location.pathname.startsWith(pill.path!));
                return (
                  <a
                    key={pill.label}
                    href={("paths" in pill ? (pill as any).paths[0] : pill.path)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-medium transition-all ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                    }`}
                  >
                    {pill.label}
                  </a>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-1.5 border border-border">
                <Search className="w-3 h-3 text-muted-foreground" />
                <input
                  placeholder="Search..."
                  className="bg-transparent text-[11px] text-foreground placeholder:text-muted-foreground outline-none w-32"
                />
              </div>
              <button className="relative p-1.5 rounded-lg hover:bg-card transition-colors">
                <Bell className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-primary" />
              </button>
            </div>
          </div>
          {title && (
            <div className="px-5 pb-3">
              <h1 className="text-sm font-semibold text-foreground">{title}</h1>
            </div>
          )}
        </header>

        <div className="flex-1 p-5 overflow-y-auto">
          {children}
        </div>
      </main>
      <RightPanel />
    </div>
  );
}