import { useNavigate } from "react-router-dom";
import { Wrench, ChevronRight, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

const modules = [
  { id: "aadhaar", name: "Aadhaar Card Lookup", cost: 10, minLevel: 3 },
  { id: "family-member", name: "Family Member Details", cost: 5, minLevel: 2 },
  { id: "ifsc", name: "IFSC Code Details", cost: 2, minLevel: 2 },
  { id: "ip-geolocation", name: "IP Address Geolocation", cost: 3, minLevel: 2 },
  { id: "imei", name: "IMEI Number Info", cost: 4, minLevel: 2 },
  { id: "owner-mobile", name: "Check Owner Mobile Number", cost: 5, minLevel: 2 },
  { id: "mobile-owner", name: "Mobile Number Owner Info", cost: 5, minLevel: 2 },
  { id: "gst-details", name: "GST Number Details", cost: 6, minLevel: 3 },
  { id: "pincode", name: "Pincode Lookup", cost: 1, minLevel: 1 },
  { id: "cnic", name: "CNIC Lookup", cost: 5, minLevel: 2 },
];

const Standalone = () => {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const level = profile?.level ?? 1;
  const { hasAccess } = useAccessControl();

  if (!hasAccess("standalone")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules
          .filter((mod) => hasAccess(`std_${mod.id}`))
          .map((mod, index) => {
          const locked = level < mod.minLevel;
          return (
            <motion.button
              key={mod.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              onClick={() => !locked && navigate(`/standalone/${mod.id}`)}
              disabled={locked}
              className={`glass-panel-subtle rounded-2xl p-5 border border-white/5 text-left card-hover group relative ${locked ? "opacity-50 cursor-not-allowed" : "hover:border-primary/20"}`}
            >
              {locked && <Lock className="absolute top-3 right-3 w-3.5 h-3.5 text-muted-foreground" />}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/10">
                  <Wrench className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] text-primary font-medium">{mod.cost} credits</span>
                    {locked && <span className="text-[10px] text-warning">L{mod.minLevel}+</span>}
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
