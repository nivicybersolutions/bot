import { motion, useReducedMotion } from "framer-motion";
import { Shield } from "lucide-react";

export default function TacticalLoadingScreen() {
  const shouldReduceMotion = useReducedMotion();

  // Animation variants based on motion preferences
  const pulseAnimation = shouldReduceMotion 
    ? { opacity: [0.3, 0.6, 0.3] } 
    : { scale: [1, 1.1, 1], opacity: [0.3, 0.6, 0.3] };

  const rotateAnimation = shouldReduceMotion 
    ? {} 
    : { rotate: 360 };

  return (
    <div 
      className="fixed inset-0 z-50 bg-[#050505] flex flex-col items-center justify-center overflow-hidden"
      role="status"
      aria-live="polite"
      aria-label="Secure interface is loading"
    >
      <div className="relative flex flex-col items-center">
        <motion.div
          animate={pulseAnimation}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -inset-8 bg-primary/10 rounded-full blur-2xl"
        />
        
        <motion.div
          animate={rotateAnimation}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="relative mb-6"
        >
          <Shield className="w-12 h-12 text-primary" aria-hidden="true" />
        </motion.div>

        <h2 className="text-xs font-black text-primary uppercase tracking-[0.3em] animate-pulse">
          Establishing Secure Handshake
        </h2>
        
        <div className="mt-4 w-48 h-[1px] bg-white/5 relative overflow-hidden">
          {!shouldReduceMotion && (
            <motion.div
              animate={{ x: ["-100%", "100%"] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/50 to-transparent"
            />
          )}
        </div>
      </div>
    </div>
  );
}
