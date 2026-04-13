import { ChevronRight, Phone, Mail, Car, Building2, Cpu, Wrench } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { DynamicIcon } from "../ui/DynamicIcon";

// Static Fallback Data
const STATIC_MODULES = [
  { id: "phone", icon_name: "Phone", label: "Phone Intelligence", path: "/phone-intel", color: "text-primary", bg_color: "bg-primary/10" },
  { id: "email", icon_name: "Mail", label: "Email Intelligence", path: "/email-intel", color: "text-info", bg_color: "bg-info/10" },
  { id: "vehicle", icon_name: "Car", label: "Vehicle Intelligence", path: "/vehicle-intel", color: "text-success", bg_color: "bg-success/10" },
  { id: "corporate", icon_name: "Building2", label: "Corporate Intelligence", path: "/corporate-intel", color: "text-warning", bg_color: "bg-warning/10" },
  { id: "modules", icon_name: "Cpu", label: "Intel Modules", path: "/intel-modules", color: "text-info", bg_color: "bg-info/10" },
  { id: "standalone", icon_name: "Wrench", label: "Standalone Modules", path: "/standalone", color: "text-muted-foreground", bg_color: "bg-secondary" },
];

export function ModuleCards() {
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();
  const [modules, setModules] = useState<any[]>(STATIC_MODULES);
  const [subCounts, setSubCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    const fetchModules = async () => {
      try {
        const { data: mData } = await supabase.from('modules').select('*').order('sort_order');
        const { data: sData } = await supabase.from('sub_modules').select('module_id');
        
        if (mData && mData.length > 0) {
          setModules(mData);
        }

        if (sData) {
          const counts: Record<string, number> = {};
          sData.forEach(sub => {
            counts[sub.module_id] = (counts[sub.module_id] || 0) + 1;
          });
          setSubCounts(counts);
        }
      } catch (err) {
        console.warn("[MODULES] Using static data. SQL Migration might be missing.");
      }
    };
    fetchModules();
  }, []);

  return (
    <div>
      <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">Intelligence Modules</h3>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
        {modules
          .filter(mod => hasAccess(mod.id))
          .map((mod, index) => {
             const activeCount = subCounts[mod.id] || 0;
             return (
          <motion.button 
            key={mod.id} 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(mod.path)} 
            className="glass-panel-subtle rounded-3xl p-4 border border-white/5 text-left card-hover group relative overflow-hidden"
          >
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl ${mod.bg_color || 'bg-primary/10'} flex items-center justify-center border border-white/5`}>
                  <DynamicIcon name={mod.icon_name} className={`w-4 h-4 ${mod.color || 'text-primary'}`} />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-foreground tracking-tight">{mod.label}</p>
                  <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-black opacity-60 mt-0.5">{activeCount} sub-modules</p>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-all group-hover:translate-x-1" />
            </div>
            
            <div className={`absolute -right-2 -bottom-2 w-12 h-12 rounded-full opacity-5 blur-2xl ${mod.bg_color || 'bg-primary/10'}`} />
          </motion.button>
          );
        })}
      </div>
    </div>
  );
}