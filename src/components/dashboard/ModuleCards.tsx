import { Phone, Mail, Car, Building2, Cpu, Wrench, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";
import { MODULES_DATA } from "@/pages/admin/LevelAccessControl";

const modules = [
  { id: "phone", icon: Phone, label: "Phone Intelligence", path: "/phone-intel", color: "text-primary", bg: "bg-primary/10" },
  { id: "email", icon: Mail, label: "Email Intelligence", path: "/email-intel", color: "text-info", bg: "bg-info/10" },
  { id: "vehicle", icon: Car, label: "Vehicle Intelligence", path: "/vehicle-intel", color: "text-success", bg: "bg-success/10" },
  { id: "corporate", icon: Building2, label: "Corporate Intelligence", path: "/corporate-intel", color: "text-warning", bg: "bg-warning/10" },
  { id: "modules", icon: Cpu, label: "Intel Modules", path: "/intel-modules", color: "text-info", bg: "bg-info/10" },
  { id: "standalone", icon: Wrench, label: "Standalone Modules", path: "/standalone", color: "text-muted-foreground", bg: "bg-secondary" },
];

export function ModuleCards() {
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">Intelligence Modules</h3>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
        {modules
          .filter(mod => hasAccess(mod.id))
          .map((mod, index) => {
             const activeCount = MODULES_DATA.find(m => m.id === mod.id)?.subModules.filter(sub => hasAccess(sub.id)).length || 0;
             return (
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
                  <p className="text-[9px] text-muted-foreground">{activeCount} sub-modules</p>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
          </motion.button>
          );
        })}
      </div>
    </div>
  );
}