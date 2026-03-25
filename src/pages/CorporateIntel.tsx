import { DashboardLayout } from "@/components/DashboardLayout";
import { useNavigate } from "react-router-dom";
import { Building2, ChevronRight } from "lucide-react";

const subModules = [
  { id: "gst-advanced", name: "GST Details Advanced", cost: 8, avgTime: "2.5s" },
  { id: "gst-from-pan", name: "GST from PAN", cost: 6, avgTime: "2.0s" },
  { id: "pan-to-din", name: "PAN to DIN", cost: 6, avgTime: "1.8s" },
];

const CorporateIntel = () => {
  const navigate = useNavigate();
  return (
    <DashboardLayout title="Corporate Intelligence">
      <p className="text-xs text-muted-foreground mb-4">Level 3 access required</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-in">
        {subModules.map((mod) => (
          <button key={mod.id} onClick={() => navigate(`/corporate-intel/${mod.id}`)} className="bg-card rounded-xl p-5 border border-border text-left card-hover group">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-warning/10 flex items-center justify-center"><Building2 className="w-4 h-4 text-warning" /></div>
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

export default CorporateIntel;
