import { motion } from "framer-motion";
import { Cpu, Zap } from "lucide-react";

interface CyberLoaderProps {
  label?: string;
  className?: string;
}

export const CyberLoader = ({ label = "Intercepting Signal...", className = "" }: CyberLoaderProps) => {
  return (
    <div className={`flex flex-col items-center justify-center gap-6 ${className}`}>
      <div className="relative">
        {/* Outer Hexagon Frame */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
          className="w-20 h-20 border border-primary/20 rounded-[1.5rem] relative flex items-center justify-center"
        >
          {/* Corner Accents */}
          <div className="absolute -top-1 -left-1 w-3 h-3 border-t-2 border-l-2 border-primary shadow-[0_0_10px_rgba(var(--primary),0.5)]" />
          <div className="absolute -bottom-1 -right-1 w-3 h-3 border-b-2 border-r-2 border-primary shadow-[0_0_10px_rgba(var(--primary),0.5)]" />
        </motion.div>

        {/* Middle Rotating Ring */}
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="absolute inset-2 border-2 border-dashed border-primary/40 rounded-full"
        />

        {/* Inner Pulsing Core */}
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            animate={{ 
              scale: [1, 1.2, 1],
              opacity: [0.5, 1, 0.5]
            }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            className="w-8 h-8 bg-primary/10 rounded-xl flex items-center justify-center border border-primary/30"
          >
            <Zap className="w-4 h-4 text-primary" />
          </motion.div>
        </div>

        {/* Orbital HUD Elements */}
        <motion.div
          animate={{ 
            rotate: 360,
          }}
          transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
          className="absolute -inset-4 pointer-events-none"
        >
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-primary rounded-full shadow-[0_0_10px_#B0E4CC]" />
        </motion.div>
      </div>

      {/* Status Text */}
      <div className="flex flex-col items-center gap-2">
        <motion.span 
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className="text-[10px] font-black text-primary uppercase tracking-[0.4em] drop-shadow-[0_0_8px_rgba(176,228,204,0.3)]"
        >
          {label}
        </motion.span>
        
        {/* Progress Bar (Indeterminate) */}
        <div className="w-32 h-[2px] bg-white/5 rounded-full overflow-hidden relative">
          <motion.div 
            animate={{ x: ["-100%", "100%"] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent"
          />
        </div>
      </div>
    </div>
  );
};

export const ButtonLoader = ({ label }: { label: string }) => (
  <div className="flex items-center gap-3">
    <div className="relative w-4 h-4">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        className="absolute inset-0 border-2 border-current/20 border-t-current rounded-full"
      />
      <motion.div
        animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 1, repeat: Infinity }}
        className="absolute inset-1 bg-current rounded-full"
      />
    </div>
    <span>{label}</span>
  </div>
);
