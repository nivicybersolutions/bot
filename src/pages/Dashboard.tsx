import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { SessionsChart } from "@/components/dashboard/SessionsChart";
import { ModuleCards } from "@/components/dashboard/ModuleCards";
import { RecentSearches } from "@/components/dashboard/RecentSearches";
import { Skeleton } from "@/components/ui/skeleton";

const Dashboard = () => {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate API / Database Fetching for 2 seconds to show off the skeleton UI
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-4 animate-slide-in">
        {isLoading ? (
          <div className="space-y-5">
            {/* Stats Cards Skeleton */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map(i => (
                 <Skeleton key={i} className="h-28 w-full rounded-[1.5rem] bg-white/5 border border-white/5" />
              ))}
            </div>
            
            {/* Charts Skeleton */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-[280px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
              <Skeleton className="h-[280px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
            </div>

            {/* Modules Skeleton */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
               {[1, 2, 3, 4, 5, 6].map(i => (
                 <Skeleton key={i} className="h-[120px] w-full rounded-[1.5rem] bg-white/5 border border-white/5" />
               ))}
            </div>

            {/* Recent Searches Skeleton */}
            <Skeleton className="h-[400px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
          </div>
        ) : (
          <>
            <StatsCards />
            <SessionsChart />
            <ModuleCards />
            <RecentSearches />
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;