import { ChevronRight } from "lucide-react";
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

  const { data: moduleData, isLoading } = useQuery({
    queryKey: ['dashboard-modules'],
    queryFn: async () => {
      console.log("[MODULES] Synchronizing Intelligence Inventory...");
      const { data: mData, error: mError } = await supabase.from('modules').select('*').order('sort_order');
      const { data: sData, error: sError } = await supabase.from('sub_modules').select('module_id');

      if (mError) throw mError;
      
      const counts: Record<string, number> = {};
      if (sData) {
        sData.forEach(sub => {
          counts[sub.module_id] = (counts[sub.module_id] || 0) + 1;
        });
      }

      return {
        modules: (mData || []) as Module[],
        subCounts: counts
      };
    },
    staleTime: 60000, // Modules rarely change, cache for 1 minute
  });

  const modules = moduleData?.modules || [];
  const subCounts = moduleData?.subCounts || {};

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