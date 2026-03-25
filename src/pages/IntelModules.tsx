import { DashboardLayout } from "@/components/DashboardLayout";
import { useNavigate } from "react-router-dom";
import { Cpu, ChevronRight } from "lucide-react";

const subModules = [
  { id: "pan-lookup", name: "PAN Lookup", cost: 5, avgTime: "1.5s" },
  { id: "upi-investigation", name: "UPI Investigation", cost: 5, avgTime: "1.8s" },
  { id: "telegram", name: "Telegram Investigation", cost: 6, avgTime: "2.5s" },
  { id: "crypto", name: "Crypto Investigation", cost: 8, avgTime: "3.0s" },
];

const IntelModules = () => {
  const navigate = useNavigate();
  return (
    <DashboardLayout title="Intel Modules">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-in">
        {subModules.map((mod) => (
          <button key={mod.id} onClick={() => navigate(`/intel-modules/${mod.id}`)} className="bg-card rounded-xl p-5 border border-border text-left card-hover group">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-info/10 flex items-center justify-center"><Cpu className="w-4 h-4 text-info" /></div>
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

export default IntelModules;
