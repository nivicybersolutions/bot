import { Phone, Mail, Car, Building2, Cpu, Wrench, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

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
      <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">Intelligence Modules</h3>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
        {modules.map((mod, index) => (
          <motion.button 
            key={mod.label} 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(mod.path)} 
            className="bg-secondary rounded-2xl p-3 text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl ${mod.bg} flex items-center justify-center`}>
                  <mod.icon className={`w-3.5 h-3.5 ${mod.color}`} />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-foreground">{mod.label}</p>
                  <p className="text-[9px] text-muted-foreground">{mod.count} sub-modules</p>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}