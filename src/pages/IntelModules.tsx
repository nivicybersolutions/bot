import { useNavigate } from "react-router-dom";
import { Cpu, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

const subModules = [
  { id: "pan-lookup", name: "PAN Lookup", cost: 5, avgTime: "1.5s" },
  { id: "upi-investigation", name: "UPI Investigation", cost: 5, avgTime: "1.8s" },
  { id: "telegram", name: "Telegram Investigation", cost: 6, avgTime: "2.5s" },
  { id: "crypto", name: "Crypto Investigation", cost: 8, avgTime: "3.0s" },
];

const IntelModules = () => {
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();

  if (!hasAccess("modules")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
          .filter((mod) => hasAccess(`modules_${mod.id}`))
          .map((mod, index) => (
          <motion.button 
            key={mod.id} 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(`/intel-modules/${mod.id}`)} 
            className="bg-card rounded-xl p-5 border border-border text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-info/10 flex items-center justify-center"><Cpu className="w-4 h-4 text-info" /></div>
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

export default IntelModules;
