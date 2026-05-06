import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useNavigate } from "react-router-dom";
import { Phone, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const STATIC_SUBMODULES = [
  { id: "director-phone", name: "Director Phone Number", cost: 3, avgTime: "1.2s" },
  { id: "vehicle-details", name: "Mobile to Vehicle Details", cost: 5, avgTime: "2.1s" },
  { id: "breach-data", name: "Mobile Breach Data Search", cost: 4, avgTime: "1.8s" },
  { id: "bank-details", name: "Mobile to Bank Details", cost: 6, avgTime: "2.5s" },
  { id: "upi-accounts", name: "Mobile to Multiple UPI Accounts", cost: 5, avgTime: "1.5s" },
  { id: "identity-advanced", name: "Mobile Identity Advanced", cost: 8, avgTime: "3.2s" },
  { id: "lpg-details", name: "Mobile to LPG Details", cost: 3, avgTime: "1.1s" },
  { id: "universal-intel", name: "Mobile Universal Intelligence", cost: 10, avgTime: "4.0s" },
];

const PhoneIntel = () => {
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
          .eq('module_id', 'phone')
          .order('sort_order');
        
        if (data && data.length > 0) {
          setSubModules(data);
        }
      } catch (err) {
        console.warn("[PHONE] Using static data.");
      }
    };
    fetchSubModules();
  }, [lastRefreshed]);
  
  if (!hasAccess("phone")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <p className="text-[10px] uppercase font-bold tracking-widest text-primary/60 mb-2 drop-shadow-[0_0_8px_rgba(168,240,198,0.2)] ml-1">Level 1 Clearance Required</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
          .filter((mod) => hasAccess(mod.access_key || `phone_${mod.id}`))
          .map((mod, index) => (
          <motion.button
            initial={{ opacity: 0, x: -15 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            key={mod.id}
            onClick={() => navigate(`/phone-intel/${mod.id}`)}
            className="glass-panel-subtle rounded-3xl p-6 border border-white/5 text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/10">
                  <Phone className="w-5 h-5 text-primary" />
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

export default PhoneIntel;
