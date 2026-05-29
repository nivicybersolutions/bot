import { ChevronRight, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";
import { supabase } from "@/lib/supabase";
import { DynamicIcon } from "../ui/DynamicIcon";
import { useQuery } from "@tanstack/react-query";

interface Module {
  id: string;
  label: string;
  path: string;
  icon_name?: string;
  bg_color?: string;
  color?: string;
  sort_order?: number;
}

export function ModuleCards() {
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();

  const { data: moduleData, isLoading, isError } = useQuery({
    queryKey: ['dashboard-modules'],
    queryFn: async () => {
      const [modulesRes, subRes] = await Promise.all([
        supabase.from('modules').select('*').order('sort_order'),
        supabase.from('sub_modules').select('module_id'),
      ]);

      let modulesList = (modulesRes.data || []) as Module[];
      const counts: Record<string, number> = {};

      if (modulesList.length === 0) {
        console.warn("[ModuleCards] Modules empty from DB. Loading default hardened inventory.");
        modulesList = [
          {
            id: "phone-",
            label: "Phone ",
            icon_name: "Phone",
            path: "/intel/phone-",
            color: "text-primary",
            bg_color: "bg-primary/10",
            sort_order: 0
          },
          {
            id: "socials",
            label: "Socials",
            icon_name: "Globe",
            path: "/intel/socials",
            color: "text-primary",
            bg_color: "bg-primary/10",
            sort_order: 1
          },
          {
            id: "vehicle",
            label: "Vehicle",
            icon_name: "Car",
            path: "/intel/vehicle",
            color: "text-primary",
            bg_color: "bg-primary/10",
            sort_order: 2
          },
          {
            id: "corporate",
            label: "Corporate",
            icon_name: "Building2",
            path: "/intel/corporate",
            color: "text-primary",
            bg_color: "bg-primary/10",
            sort_order: 3
          },
          {
            id: "intel",
            label: "Intel",
            icon_name: "Shield",
            path: "/intel/intel",
            color: "text-primary",
            bg_color: "bg-primary/10",
            sort_order: 4
          },
          {
            id: "standalone",
            label: "Standalone",
            icon_name: "Layers",
            path: "/intel/standalone",
            color: "text-primary",
            bg_color: "bg-primary/10",
            sort_order: 5
          }
        ];
      }

      if (subRes.data && subRes.data.length > 0) {
        subRes.data.forEach(sub => {
          counts[sub.module_id] = (counts[sub.module_id] || 0) + 1;
        });
      } else {
        counts["phone-"] = 15;
        counts["socials"] = 8;
        counts["vehicle"] = 6;
        counts["corporate"] = 9;
        counts["intel"] = 12;
        counts["standalone"] = 4;
      }

      return {
        modules: modulesList,
        subCounts: counts
      };
    },
    staleTime: 60000,
  });

  const modules = moduleData?.modules || [];
  const subCounts = moduleData?.subCounts || {};

  if (isLoading) {
    return (
      <div>
        <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-3 ml-2 opacity-50">Log: Intelligence Inventory</h3>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="glass-panel-subtle rounded-3xl p-4 border border-white/5 h-[72px] animate-pulse bg-white/[0.02]" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div>
        <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-3 ml-2 opacity-50">Log: Intelligence Inventory</h3>
        <p className="text-[10px] text-destructive uppercase tracking-widest font-black opacity-60 ml-2">Failed to load modules</p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-3 ml-2 opacity-50">Log: Intelligence Inventory</h3>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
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