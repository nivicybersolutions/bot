import { DashboardLayout } from "@/components/DashboardLayout";
import { useNavigate } from "react-router-dom";
import { Phone, ChevronRight } from "lucide-react";

const subModules = [
  { id: "director-phone", name: "Director Phone Number", cost: 3, avgTime: "1.2s" },
  { id: "vehicle-details", name: "Mobile to Vehicle Details", cost: 5, avgTime: "2.1s" },
  { id: "breach-data", name: "Mobile Breach Data Search", cost: 4, avgTime: "1.8s" },
  { id: "bank-details", name: "Mobile to Bank Details", cost: 6, avgTime: "2.5s" },
  { id: "upi-accounts", name: "Mobile to Multiple UPI Accounts", cost: 5, avgTime: "1.5s" },
  { id: "identity-advanced", name: "Mobile Identity Advanced", cost: 8, avgTime: "3.2s" },
  { id: "lpg-details", name: "Mobile to LPG Details", cost: 3, avgTime: "1.1s" },
  { id: "universal-intel", name: "Mobile Universal Intelligence", cost: 10, avgTime: "4.0s" },
];

const PhoneIntel = () => {
  const navigate = useNavigate();
  return (
    <DashboardLayout title="Phone Intelligence">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-in">
        {subModules.map((mod) => (
          <button
            key={mod.id}
            onClick={() => navigate(`/phone-intel/${mod.id}`)}
            className="bg-card rounded-xl p-5 border border-border text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Phone className="w-4 h-4 text-primary" />
                </div>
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

export default PhoneIntel;
