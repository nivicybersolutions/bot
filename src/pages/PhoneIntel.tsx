import { useNavigate } from "react-router-dom";
import { Phone, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

const subModules = [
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
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();
  
  if (!hasAccess("phone")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
          .filter((mod) => hasAccess(`phone_${mod.id}`))
          .map((mod, index) => (
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            key={mod.id}
            onClick={() => navigate(`/phone-intel/${mod.id}`)}
            className="bg-card rounded-xl p-5 border border-border text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Phone className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{mod.name}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] text-primary font-medium">{mod.cost} credits</span>
                    <span className="text-[10px] text-muted-foreground">~{mod.avgTime}</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export default PhoneIntel;
