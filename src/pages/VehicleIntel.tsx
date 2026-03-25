import { DashboardLayout } from "@/components/DashboardLayout";
import { useNavigate } from "react-router-dom";
import { Car, ChevronRight } from "lucide-react";

const subModules = [
  { id: "vehicle-details", name: "Vehicle Details", cost: 5, avgTime: "2.0s" },
  { id: "owner-history", name: "Vehicle Owner History", cost: 6, avgTime: "2.5s" },
  { id: "vehicle-to-mobile", name: "Vehicle to Mobile Number", cost: 5, avgTime: "1.8s" },
];

const VehicleIntel = () => {
  const navigate = useNavigate();
  return (
    <DashboardLayout title="Vehicle Intelligence">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-in">
        {subModules.map((mod) => (
          <button key={mod.id} onClick={() => navigate(`/vehicle-intel/${mod.id}`)} className="bg-card rounded-xl p-5 border border-border text-left card-hover group">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-success/10 flex items-center justify-center"><Car className="w-4 h-4 text-success" /></div>
                <div>
                  <p className="text-sm font-medium text-foreground">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] text-primary font-medium">{mod.cost} credits</span>
                    <span className="text-[10px] text-muted-foreground">~{mod.avgTime}</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </DashboardLayout>
  );
};

export default VehicleIntel;
