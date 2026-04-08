import { useNavigate } from "react-router-dom";
import { Mail, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAccessControl } from "@/hooks/useAccessControl";

const subModules = [
  { id: "social-profiles", name: "Email to Social Profiles", cost: 3, avgTime: "1.5s" },
  { id: "breach-lookup", name: "Email Breach Lookup", cost: 4, avgTime: "2.0s" },
  { id: "universal-intel", name: "Email Universal Intelligence", cost: 8, avgTime: "3.5s" },
];

const EmailIntel = () => {
  const navigate = useNavigate();
  const { hasAccess } = useAccessControl();

  if (!hasAccess("email")) return null;

  return (
    <div className="space-y-4 w-full h-full">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {subModules
          .filter((mod) => hasAccess(`email_${mod.id}`))
          .map((mod, index) => (
          <motion.button 
            key={mod.id} 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            onClick={() => navigate(`/email-intel/${mod.id}`)} 
            className="bg-card rounded-xl p-5 border border-border text-left card-hover group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center"><Mail className="w-4 h-4 text-primary" /></div>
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

export default EmailIntel;
