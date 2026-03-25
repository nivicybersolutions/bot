import { Phone, Mail, Car, Building2, Cpu, Wrench, ChevronRight } from "lucide-react";

const modules = [
  { icon: Phone, label: "Phone Intelligence", count: 8, color: "text-info", bg: "bg-info/10" },
  { icon: Mail, label: "Email Intelligence", count: 3, color: "text-primary", bg: "bg-primary/10" },
  { icon: Car, label: "Vehicle Intelligence", count: 3, color: "text-success", bg: "bg-success/10" },
  { icon: Building2, label: "Corporate Intelligence", count: 3, color: "text-accent", bg: "bg-accent/10" },
  { icon: Cpu, label: "Intel Modules", count: 4, color: "text-warning", bg: "bg-warning/10" },
  { icon: Wrench, label: "Standalone Modules", count: 4, color: "text-muted-foreground", bg: "bg-muted" },
];

export function ModuleCards() {
  return (
    <div>
      <h3 className="text-base font-semibold text-foreground mb-4">Intelligence Modules</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map((mod) => (
          <button
            key={mod.label}
            className="glass-card rounded-xl p-5 text-left hover:glow-primary transition-all duration-300 group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${mod.bg} flex items-center justify-center`}>
                  <mod.icon className={`w-5 h-5 ${mod.color}`} />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{mod.label}</p>
                  <p className="text-xs text-muted-foreground">{mod.count} sub-modules</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
