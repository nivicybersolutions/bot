import { ReactNode } from "react";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import { Search } from "lucide-react";
import { useLocation, Link } from "react-router-dom";

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith("/admin");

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
    <div className="flex min-h-screen bg-background p-2 gap-2">
      {/* Left Panel */}
      <LeftPanel />

      {/* Center Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-card rounded-2xl border border-border overflow-hidden">
        {/* Top nav pills */}
        <header className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-muted-foreground mr-2" />
            {navPills.map((pill) => {
              const isActive = "paths" in pill
                ? (pill as any).paths.some((p: string) => location.pathname.startsWith(p))
                : location.pathname === pill.path || (pill.path !== "/dashboard" && pill.path !== "/admin" && location.pathname.startsWith(pill.path));
              return (
                <Link
                  key={pill.label}
                  to={pill.path}
                  className={`px-4 py-1.5 rounded-full text-[11px] font-medium transition-all ${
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
          <div className="flex items-center gap-2 bg-secondary rounded-full px-3 py-1.5">
            <Search className="w-3 h-3 text-muted-foreground" />
            <input
              placeholder="Search..."
              className="bg-transparent text-[11px] text-foreground placeholder:text-muted-foreground outline-none w-28"
            />
          </div>
        </header>

        {/* Page title */}
        {title && (
          <div className="px-5 pt-4 pb-1">
            <h1 className="text-sm font-semibold text-foreground">{title}</h1>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 p-5 overflow-y-auto">
          {children}
        </div>

        {/* Bottom bar */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-border">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-foreground" />
            <div className="w-2 h-2 rounded-full bg-muted-foreground/50" />
            <div className="w-2 h-2 rounded-full bg-muted-foreground/50" />
            <div className="w-6 h-px bg-border ml-1" />
          </div>
          <div className="w-14 h-7 rounded-full bg-secondary border border-border flex items-center px-1">
            <div className="w-5 h-5 rounded-full bg-foreground ml-auto" />
          </div>
        </div>
      </div>

      {/* Right Panel */}
      <RightPanel />
    </div>
  );
}