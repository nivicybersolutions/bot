import { DashboardLayout } from "@/components/DashboardLayout";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { SessionsChart } from "@/components/dashboard/SessionsChart";
import { ModuleCards } from "@/components/dashboard/ModuleCards";
import { RecentSearches } from "@/components/dashboard/RecentSearches";
import { QuickActions } from "@/components/dashboard/QuickActions";

const Dashboard = () => {
  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-5 animate-slide-in">
        <StatsCards />
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2">
            <SessionsChart />
          </div>
          <div>
            <QuickActions />
          </div>
        </div>
        <ModuleCards />
        <RecentSearches />
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
