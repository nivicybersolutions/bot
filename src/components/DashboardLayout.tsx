import { ReactNode } from "react";
import { AppSidebar } from "./AppSidebar";
import { Search, Bell, User, Wallet } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <main className="flex-1 ml-[60px] transition-all duration-300">
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex items-center justify-between px-6 py-3 border-b border-border bg-background/90 backdrop-blur-sm">
          <div>
            {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-1.5 border border-border">
              <Search className="w-3.5 h-3.5 text-muted-foreground" />
              <input
                placeholder="Search..."
                className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-40"
              />
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-card border border-border text-xs">
              <Wallet className="w-3.5 h-3.5 text-primary" />
              <span className="text-foreground font-medium">₹{user?.credits?.toLocaleString()}</span>
            </div>
            <button className="relative p-1.5 rounded-lg hover:bg-card transition-colors border border-transparent hover:border-border">
              <Bell className="w-4 h-4 text-muted-foreground" />
              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-primary animate-pulse-glow" />
            </button>
            <div className="flex items-center gap-2 pl-2 border-l border-border">
              <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center">
                <User className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="text-xs">
                <p className="font-medium text-foreground">{user?.name}</p>
                <p className="text-[10px] text-muted-foreground">Level {user?.level}</p>
              </div>
            </div>
          </div>
        </header>

        <div className="p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
