import { useState, useEffect } from "react";
import { StatsCards } from "@/components/dashboard/StatsCards";

import { ModuleCards } from "@/components/dashboard/ModuleCards";
import { RecentSearches } from "@/components/dashboard/RecentSearches";
import { Skeleton } from "@/components/ui/skeleton";

const Dashboard = () => {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // We can set this to false almost immediately, 
    // letting sub-components manage their own granular loading states.
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-3 md:space-y-4 px-2 md:px-0">
      {isLoading ? (
        <div className="space-y-4 md:space-y-5">
          {/* Stats Cards Skeleton */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {[1, 2, 3, 4].map(i => (
               <Skeleton key={i} className="h-24 md:h-28 w-full rounded-[1.5rem] bg-white/5 border border-white/5" />
            ))}
          </div>
          
          {/* Charts Skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            <Skeleton className="h-[220px] md:h-[280px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
            <Skeleton className="h-[220px] md:h-[280px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
          </div>

          {/* Modules Skeleton */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 md:gap-4">
             {[1, 2, 3, 4, 5, 6].map(i => (
               <Skeleton key={i} className="h-[100px] md:h-[120px] w-full rounded-[1.5rem] bg-white/5 border border-white/5" />
             ))}
          </div>

          {/* Recent Searches Skeleton */}
          <Skeleton className="h-[300px] md:h-[400px] w-full rounded-[2rem] bg-white/5 border border-white/5" />
        </div>
      ) : (
        <>
          <StatsCards />

          <ModuleCards />
          <RecentSearches />
        </>
      )}
    </div>
  );
};

export default Dashboard;