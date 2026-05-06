import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useNavigate } from "react-router-dom";
import { Car, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const STATIC_SUBMODULES = [
  { id: "vehicle-details", name: "Vehicle Details", cost: 5, avgTime: "2.0s" },
  { id: "owner-history", name: "Vehicle Owner History", cost: 6, avgTime: "2.5s" },
  { id: "vehicle-to-mobile", name: "Vehicle to Mobile Number", cost: 5, avgTime: "1.8s" },
];

const VehicleIntel = () => {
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
          .eq('module_id', 'vehicle')
          .order('sort_order');
        
        if (data && data.length > 0) {
          setSubModules(data);
        }
      } catch (err) {
        console.warn("[VEHICLE] Using static data.");
      }
    };
    fetchSubModules();
  }, [lastRefreshed]);

  if (!hasAccess("vehicle")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <p className="text-[10px] uppercase font-bold tracking-widest text-success/60 mb-2 drop-shadow-[0_0_8px_rgba(34,197,94,0.2)] ml-1">Level 2 Clearance Required</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
           .filter((mod) => hasAccess(mod.access_key || `vehicle_${mod.id}`))
           .map((mod, index) => (
          <motion.button 
            key={mod.id} 
            initial={{ opacity: 0, x: -15 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(`/vehicle-intel/${mod.id}`)} 
            className="glass-panel-subtle rounded-3xl p-6 border border-white/5 text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-success/10 flex items-center justify-center border border-success/10">
                  <Car className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground tracking-tight">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[10px] text-primary font-bold uppercase tracking-wider">{mod.cost} credits</span>
                    <span className="text-[10px] text-muted-foreground font-medium">~{mod.avg_time || mod.avgTime}</span>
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

export default VehicleIntel;
