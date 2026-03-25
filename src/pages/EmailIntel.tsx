import { DashboardLayout } from "@/components/DashboardLayout";
import { useNavigate } from "react-router-dom";
import { Mail, ChevronRight } from "lucide-react";

const subModules = [
  { id: "social-profiles", name: "Email to Social Profiles", cost: 3, avgTime: "1.5s" },
  { id: "breach-lookup", name: "Email Breach Lookup", cost: 4, avgTime: "2.0s" },
  { id: "universal-intel", name: "Email Universal Intelligence", cost: 8, avgTime: "3.5s" },
];

const EmailIntel = () => {
  const navigate = useNavigate();
  return (
    <DashboardLayout title="Email Intelligence">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-in">
        {subModules.map((mod) => (
          <button key={mod.id} onClick={() => navigate(`/email-intel/${mod.id}`)} className="bg-card rounded-xl p-5 border border-border text-left card-hover group">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center"><Mail className="w-4 h-4 text-primary" /></div>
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

export default EmailIntel;
