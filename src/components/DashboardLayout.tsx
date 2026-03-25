import { ReactNode } from "react";
import { AppSidebar } from "./AppSidebar";
import { Search, Bell, User } from "lucide-react";

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <main className="flex-1 ml-[240px] transition-all duration-300">
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex items-center justify-between px-8 py-4 border-b border-border bg-background/80 backdrop-blur-xl">
          <div>
            {title && <h2 className="text-lg font-semibold text-foreground">{title}</h2>}
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-secondary rounded-lg px-3 py-2">
              <Search className="w-4 h-4 text-muted-foreground" />
              <input
                placeholder="Search modules..."
                className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none w-48"
              />
            </div>
            <button className="relative p-2 rounded-lg hover:bg-secondary transition-colors">
              <Bell className="w-5 h-5 text-muted-foreground" />
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-primary animate-pulse-glow" />
            </button>
            <div className="flex items-center gap-3 pl-3 border-l border-border">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <User className="w-4 h-4 text-primary" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-foreground">Agent K</p>
                <p className="text-xs text-muted-foreground">Level 3</p>
              </div>
            </div>
          </div>
        </header>

        <div className="p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
