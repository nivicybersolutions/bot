import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useNavigate, useParams } from "react-router-dom";
import { ChevronRight, Database } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { DynamicIcon } from "@/components/ui/DynamicIcon";
import { CyberLoader } from "@/components/ui/CyberLoader";

const DynamicModule = () => {
  const { categoryId } = useParams();
  const lastRefreshed = useAppRefresh();
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();
  
  const [moduleInfo, setModuleInfo] = useState<any>(null);
  const [subModules, setSubModules] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!categoryId) return;
      setIsLoading(true);
      try {
        // 1. Fetch Module Info
        const { data: modData } = await supabase
          .from('modules')
          .select('*')
          .eq('id', categoryId)
          .single();
        
        if (modData) setModuleInfo(modData);

        // 2. Fetch Sub-Modules
        const { data: subData } = await supabase
          .from('sub_modules')
          .select('*')
          .eq('module_id', categoryId)
          .order('sort_order');
        
        if (subData) setSubModules(subData);
      } catch (err) {
        console.error("[DYNAMIC_MODULE] Data retrieval failed:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [categoryId, lastRefreshed]);

  if (isLoading) return (
    <div className="flex h-[60vh] items-center justify-center w-full">
      <CyberLoader label="Scanning Mainframe..." />
    </div>
  );

  if (!moduleInfo || !hasAccess(categoryId!)) return (
    <div className="flex h-64 flex-col items-center justify-center gap-4 text-muted-foreground">
      <Database className="w-12 h-12 opacity-20" />
      <p className="text-[10px] uppercase font-black tracking-widest">Access Denied or Vector Not Found</p>
    </div>
  );

  return (
    <div className="space-y-4 w-full h-full animate-in fade-in duration-500">
      <div className="flex items-center gap-4 mb-6 ml-1">
        <div className={`w-12 h-12 rounded-2xl ${moduleInfo.bg_color || 'bg-primary/10'} flex items-center justify-center border border-white/5`}>
          <DynamicIcon name={moduleInfo.icon_name} className={`w-6 h-6 ${moduleInfo.color || 'text-primary'}`} />
        </div>
        <div>
          <h2 className="text-xl font-black text-foreground uppercase tracking-tight">{moduleInfo.label}</h2>
          <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground opacity-60">Level {moduleInfo.min_level || 1} Clearance Active</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
          .filter((mod) => hasAccess(mod.access_key || `${categoryId}_${mod.id}`))
          .map((mod, index) => (
          <motion.button
            key={mod.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(`/${categoryId}/${mod.id}`)}
            className="glass-panel-subtle rounded-3xl p-6 border border-white/5 text-left card-hover group relative overflow-hidden"
          >
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3">
                <div className={`w-11 h-11 rounded-2xl ${moduleInfo.bg_color || 'bg-primary/10'} flex items-center justify-center border border-white/5`}>
                  <DynamicIcon name={moduleInfo.icon_name} className={`w-5 h-5 ${moduleInfo.color || 'text-primary'}`} />
                </div>
                <div>
                  <p className="text-sm font-black text-foreground tracking-tight uppercase">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[10px] text-primary font-black uppercase tracking-wider">{mod.cost} credits</span>
                    <span className="text-[10px] text-muted-foreground font-black opacity-60">~{mod.avg_time || '1.5s'}</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-all group-hover:translate-x-1" />
            </div>
          </motion.button>
        ))}
      </div>

      {subModules.length === 0 && (
        <div className="py-20 flex flex-col items-center justify-center border border-dashed border-white/5 rounded-[2.5rem] opacity-20">
          <Database className="w-12 h-12 mb-4" />
          <p className="text-[10px] font-black uppercase tracking-widest">No Intelligence Sub-modules Established</p>
        </div>
      )}
    </div>
  );
};

export default DynamicModule;
