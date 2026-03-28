import { DashboardLayout } from "@/components/DashboardLayout";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { SessionsChart } from "@/components/dashboard/SessionsChart";
import { ModuleCards } from "@/components/dashboard/ModuleCards";
import { RecentSearches } from "@/components/dashboard/RecentSearches";

const Dashboard = () => {
  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-5 animate-slide-in">
        <StatsCards />
        <SessionsChart />
        <ModuleCards />
        <RecentSearches />
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;