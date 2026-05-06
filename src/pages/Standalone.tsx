import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useNavigate } from "react-router-dom";
import { Wrench, ChevronRight, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const STATIC_SUBMODULES = [
  { id: "aadhaar", name: "Aadhaar Card Lookup", cost: 10, minLevel: 3, access_key: "std_aadhaar" },
  { id: "family-member", name: "Family Member Details", cost: 5, minLevel: 2, access_key: "std_family-member" },
  { id: "ifsc", name: "IFSC Code Details", cost: 2, minLevel: 2, access_key: "std_ifsc" },
  { id: "ip-geolocation", name: "IP Address Geolocation", cost: 3, minLevel: 2, access_key: "std_ip-geolocation" },
  { id: "imei", name: "IMEI Number Info", cost: 4, minLevel: 2, access_key: "std_imei" },
  { id: "owner-mobile", name: "Check Owner Mobile Number", cost: 5, minLevel: 2, access_key: "std_owner-mobile" },
  { id: "mobile-owner", name: "Mobile Number Owner Info", cost: 5, minLevel: 2, access_key: "std_mobile-owner" },
  { id: "gst-details", name: "GST Number Details", cost: 6, minLevel: 3, access_key: "std_gst-details" },
  { id: "pincode", name: "Pincode Lookup", cost: 1, minLevel: 1, access_key: "std_pincode" },
  { id: "cnic", name: "CNIC Lookup", cost: 5, minLevel: 2, access_key: "std_cnic" },
];

const Standalone = () => {
  const lastRefreshed = useAppRefresh();

  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const level = profile?.level ?? 1;
  const { hasAccess } = useAccessControl();
  const [subModules, setSubModules] = useState<any[]>(STATIC_SUBMODULES);

  useEffect(() => {
    const fetchSubModules = async () => {
      try {
        const { data } = await supabase
          .from('sub_modules')
          .select('*')
          .eq('module_id', 'standalone')
          .order('sort_order');
        
        if (data && data.length > 0) {
          setSubModules(data);
        }
      } catch (err) {
        console.warn("[STANDALONE] Using static data.");
      }
    };
    fetchSubModules();
  }, [lastRefreshed]);

  if (!hasAccess("standalone")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <p className="text-[10px] uppercase font-bold tracking-widest text-primary/60 mb-2 drop-shadow-[0_0_8px_rgba(168,240,198,0.2)] ml-1">Standard Utility Modules</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {subModules
          .filter((mod) => hasAccess(mod.access_key || `std_${mod.id}`) && level >= (mod.min_level || mod.minLevel || 0))
          .map((mod, index) => {
          return (
            <motion.button
              key={mod.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.03 }}
              onClick={() => navigate(`/standalone/${mod.id}`)}
              className="glass-panel-subtle rounded-3xl p-6 border border-white/5 text-left card-hover group relative hover:border-primary/20"
            >
              <div className="flex items-center gap-4">
                <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/10">
                  <Wrench className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground tracking-tight">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[10px] text-primary font-bold uppercase tracking-wider">{mod.cost} credits</span>
                  </div>
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};

export default Standalone;
