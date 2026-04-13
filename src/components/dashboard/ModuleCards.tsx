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
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(mod.path)} 
            className="glass-panel-subtle rounded-3xl p-4 border border-white/5 text-left card-hover group relative overflow-hidden"
          >
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl ${mod.bg} flex items-center justify-center border border-white/5`}>
                  <mod.icon className={`w-4 h-4 ${mod.color}`} />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-foreground tracking-tight">{mod.label}</p>
                  <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-black opacity-60 mt-0.5">{activeCount} sub-modules</p>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-all group-hover:translate-x-1" />
            </div>
            
            {/* Visual Flare */}
            <div className={`absolute -right-2 -bottom-2 w-12 h-12 rounded-full opacity-5 blur-2xl ${mod.bg}`} />
          </motion.button>
          );
        })}
      </div>
    </div>
  );
}