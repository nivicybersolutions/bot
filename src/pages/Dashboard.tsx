import { StatsCards } from "@/components/dashboard/StatsCards";
import { ModuleCards } from "@/components/dashboard/ModuleCards";
import { RecentSearches } from "@/components/dashboard/RecentSearches";

const Dashboard = () => {
  // Dashboard sub-components now manage their own granular loading states via React Query.
  return (
    <div className="space-y-3 md:space-y-4 px-2 md:px-0">
      <StatsCards />
      <ModuleCards />
      <RecentSearches />
    </div>
  );
};

export default Dashboard;