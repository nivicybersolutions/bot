import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useNavigate } from "react-router-dom";
import { Cpu, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const STATIC_SUBMODULES = [
  { id: "pan-lookup", name: "PAN Lookup", cost: 5, avgTime: "1.5s" },
  { id: "upi-investigation", name: "UPI Investigation", cost: 5, avgTime: "1.8s" },
  { id: "telegram", name: "Telegram Investigation", cost: 6, avgTime: "2.5s" },
  { id: "crypto", name: "Crypto Investigation", cost: 8, avgTime: "3.0s" },
];

const IntelModules = () => {
  const lastRefreshed = useAppRefresh();

  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();
  const [subModules, setSubModules] = useState<any[]>(STATIC_SUBMODULES);

  useEffect(() => {
    const fetchSubModules = async () => {
      try {
        const { data } = await supabase
          .from('sub_modules')
          .select('*')
          .eq('module_id', 'modules')
          .order('sort_order');
        
        if (data && data.length > 0) {
          setSubModules(data);
        }
      } catch (err) {
        console.warn("[SUBMODULES] Using static data.");
      }
    };
    fetchSubModules();
  }, [lastRefreshed]);

  if (!hasAccess("modules")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <p className="text-[10px] uppercase font-bold tracking-widest text-info/60 mb-2 drop-shadow-[0_0_8px_rgba(14,165,233,0.2)] ml-1">Level 2 Clearance Required</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
          .filter((mod) => hasAccess(mod.access_key || `modules_${mod.id}`))
          .map((mod, index) => (
          <motion.button 
            key={mod.id} 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(`/intel-modules/${mod.id}`)} 
            className="glass-panel-subtle rounded-3xl p-6 border border-white/5 text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-info/10 flex items-center justify-center border border-info/10">
                  <Cpu className="w-5 h-5 text-info" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground tracking-tight">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[10px] text-primary font-bold uppercase tracking-wider">{mod.cost} credits</span>
                    <span className="text-[10px] text-muted-foreground font-medium">~{mod.avgTime || mod.avg_time}</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-all group-hover:translate-x-1" />
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export default IntelModules;
