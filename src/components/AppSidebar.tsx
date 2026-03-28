import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Phone, Mail, Car, Building2, Cpu, Wrench,
  History, User, Wallet, LogOut, Shield, Users, Key, FileText,
  BarChart3, Settings, MonitorSmartphone,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import logo from "@/assets/logo.png";

const userNav = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
  { icon: Phone, label: "Phone Intel", path: "/phone-intel", minLevel: 1 },
  { icon: Mail, label: "Email Intel", path: "/email-intel", minLevel: 1 },
  { icon: Car, label: "Vehicle Intel", path: "/vehicle-intel", minLevel: 2 },
  { icon: Building2, label: "Corporate Intel", path: "/corporate-intel", minLevel: 3 },
  { icon: Cpu, label: "Intel Modules", path: "/intel-modules", minLevel: 2 },
  { icon: Wrench, label: "Standalone", path: "/standalone", minLevel: 1 },
  { icon: History, label: "Search History", path: "/search-history" },
  { icon: User, label: "Profile", path: "/profile" },
  { icon: Wallet, label: "Wallet", path: "/wallet" },
];

const adminNav = [
  { icon: LayoutDashboard, label: "Overview", path: "/admin" },
  { icon: Users, label: "Users", path: "/admin/users" },
  { icon: MonitorSmartphone, label: "MAC Binding", path: "/admin/mac-binding" },
  { icon: Settings, label: "Access Control", path: "/admin/access-control" },
  { icon: Wallet, label: "Credits", path: "/admin/credits" },
  { icon: Key, label: "API Management", path: "/admin/api" },
  { icon: FileText, label: "Audit Logs", path: "/admin/audit" },
  { icon: BarChart3, label: "Reports", path: "/admin/reports" },
];

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const isAdminRoute = location.pathname.startsWith("/admin");
  const navItems = isAdminRoute ? adminNav : userNav;
  const level = user?.level ?? 1;

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-[60px] bg-sidebar border-r border-sidebar-border flex flex-col z-50 group/sidebar hover:w-[220px] transition-all duration-300 overflow-hidden">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-3 py-4 border-b border-sidebar-border h-[56px] flex-shrink-0">
        <img src={logo} alt="Cyber Chitragupta" className="w-8 h-8 object-contain flex-shrink-0" />
        <span className="text-[10px] font-bold tracking-widest text-foreground whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity uppercase">
          Chitragupta
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-2 px-1.5 space-y-0.5 overflow-y-auto overflow-x-hidden">
        {isAdminRoute && (
          <Link
            to="/dashboard"
            className="flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors mb-2"
          >
            <Shield className="w-4 h-4 flex-shrink-0" />
            <span className="whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity text-[11px]">
              ← User View
            </span>
          </Link>
        )}
        {navItems
          .filter((item) => {
            if (!("minLevel" in item)) return true;
            return level >= (item as any).minLevel;
          })
          .map((item) => {
            const isActive = location.pathname === item.path || (item.path !== "/dashboard" && item.path !== "/admin" && location.pathname.startsWith(item.path));
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-2.5 py-2 rounded-lg text-[11px] font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-primary/15 text-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
                title={item.label}
              >
                <item.icon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-primary" : ""}`} />
                <span className="whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity">
                  {item.label}
                </span>
              </Link>
            );
          })}

        {!isAdminRoute && (
          <>
            <div className="border-t border-sidebar-border my-2" />
            <Link
              to="/admin"
              className="flex items-center gap-3 px-2.5 py-2 rounded-lg text-[11px] text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              title="Admin Panel"
            >
              <Shield className="w-4 h-4 flex-shrink-0" />
              <span className="whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity">
                Admin Panel
              </span>
            </Link>
          </>
        )}
      </nav>

      {/* Logout */}
      <div className="px-1.5 py-2 border-t border-sidebar-border">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-2.5 py-2 rounded-lg text-[11px] font-medium text-destructive hover:bg-destructive/10 w-full transition-colors"
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          <span className="whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity">
            Logout
          </span>
        </button>
      </div>
    </aside>
  );
}