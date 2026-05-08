import { motion } from "framer-motion";
import { Shield } from "lucide-react";

export default function TacticalLoadingScreen() {
  return (
    <div className="fixed inset-0 z-[9999] bg-[#050505] flex flex-col items-center justify-center overflow-hidden">
      <div className="relative flex flex-col items-center">
        <motion.div
          animate={{ 
            scale: [1, 1.1, 1],
            opacity: [0.3, 0.6, 0.3]
          }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -inset-8 bg-primary/10 rounded-full blur-2xl"
        />
        
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="relative mb-6"
        >
          <Shield className="w-12 h-12 text-primary" />
        </motion.div>

        <h2 className="text-[10px] font-black text-primary uppercase tracking-[0.5em] animate-pulse">
          Establishing Secure Handshake
        </h2>
        
        <div className="mt-4 w-48 h-[1px] bg-white/5 relative overflow-hidden">
          <motion.div
            animate={{ x: ["-100%", "100%"] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
            className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/50 to-transparent"
          />
        </div>
      </div>
    </div>
  );
}
