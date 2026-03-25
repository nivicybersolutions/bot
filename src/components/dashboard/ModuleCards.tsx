import { Phone, Mail, Car, Building2, Cpu, Wrench, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

const modules = [
  { icon: Phone, label: "Phone Intelligence", count: 8, path: "/phone-intel", color: "text-primary", bg: "bg-primary/10" },
  { icon: Mail, label: "Email Intelligence", count: 3, path: "/email-intel", color: "text-info", bg: "bg-info/10" },
  { icon: Car, label: "Vehicle Intelligence", count: 3, path: "/vehicle-intel", color: "text-success", bg: "bg-success/10" },
  { icon: Building2, label: "Corporate Intelligence", count: 3, path: "/corporate-intel", color: "text-warning", bg: "bg-warning/10" },
  { icon: Cpu, label: "Intel Modules", count: 4, path: "/intel-modules", color: "text-info", bg: "bg-info/10" },
  { icon: Wrench, label: "Standalone Modules", count: 10, path: "/standalone", color: "text-muted-foreground", bg: "bg-secondary" },
];

export function ModuleCards() {
  const navigate = useNavigate();
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground mb-3">Intelligence Modules</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map((mod) => (
          <button key={mod.label} onClick={() => navigate(mod.path)} className="bg-card rounded-xl p-4 border border-border text-left card-hover group">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-lg ${mod.bg} flex items-center justify-center`}>
                  <mod.icon className={`w-4 h-4 ${mod.color}`} />
                </div>
                <div>
                  <p className="text-xs font-medium text-foreground">{mod.label}</p>
                  <p className="text-[10px] text-muted-foreground">{mod.count} sub-modules</p>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
