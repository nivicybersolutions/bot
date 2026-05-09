import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import logo from "@/assets/logo.png";
import { Shield, Database, Zap, Cpu } from "lucide-react";

const GlobalLoader = ({ onComplete }: { onComplete: () => void }) => {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Initializing Core Node...");
  const [isLowPower, setIsLowPower] = useState(false);

  const statusMessages = [
    "Establishing Secure Handshake...",
    "Scanning Hardware MAC Binding...",
    "Decrypting Intelligence Matrices...",
    "Synchronizing Database Nodes...",
    "Accessing Cyber Chitragupta Mainframe..."
  ];

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia?.('(pointer: coarse)');
    const smallScreen = window.matchMedia?.('(max-width: 768px)');
    const compute = () => {
      const reduce = !!reduceMotion?.matches;
      const coarse = !!coarsePointer?.matches;
      const small = !!smallScreen?.matches;
      setIsLowPower(reduce || coarse || small);
    };
    compute();
    reduceMotion?.addEventListener?.('change', compute);
    coarsePointer?.addEventListener?.('change', compute);
    smallScreen?.addEventListener?.('change', compute);
    return () => {
      reduceMotion?.removeEventListener?.('change', compute);
      coarsePointer?.removeEventListener?.('change', compute);
      smallScreen?.removeEventListener?.('change', compute);
    };
  }, []);

  useEffect(() => {
    const duration = 800;
    const interval = 30;
    const increment = (100 / (duration / interval));

    const loader = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(loader);
          return 100;
        }
        return prev + increment;
      });
    }, interval);

    // Dynamic Status Update - Faster for better flow
    const statusInterval = setInterval(() => {
      setStatus(prev => {
        const nextIdx = (statusMessages.indexOf(prev) + 1) % statusMessages.length;
        return statusMessages[nextIdx];
      });
    }, 200);

    return () => {
      clearInterval(loader);
      clearInterval(statusInterval);
    };
  }, []);

  useEffect(() => {
    if (progress >= 100) {
      const timer = setTimeout(() => {
        onComplete();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [progress, onComplete]);

  return (
    <div className="fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center overflow-hidden">
      {/* 🌌 PARALLAX BACKGROUND LAYERS */}
      <motion.div 
        animate={isLowPower ? { opacity: 0.15 } : { scale: [1, 1.2, 1], rotate: [0, 5, 0] }}
        transition={isLowPower ? { duration: 0.2 } : { duration: 10, repeat: Infinity, ease: "linear" }}
        className="absolute inset-0 opacity-20 pointer-events-none"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary/20 via-transparent to-transparent blur-3xl" />
        <div className="grid grid-cols-12 grid-rows-12 h-screen w-screen opacity-10">
          {Array.from({ length: isLowPower ? 48 : 144 }).map((_, i) => (
            <div key={i} className="border-[0.5px] border-primary/20" />
          ))}
        </div>
      </motion.div>

      {/* 🛰️ CENTER BRANDING NODE */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.8, z: -100 }}
        animate={{ opacity: 1, scale: 1, z: 0 }}
        transition={{ duration: 1, ease: "easeOut" }}
        className="relative z-10 flex flex-col items-center"
      >
        <div className="relative mb-12">
           <motion.div 
             animate={{ rotate: 360 }}
             transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
             className="absolute -inset-10 border border-primary/10 rounded-full border-dashed" 
           />
           <motion.div 
             animate={{ rotate: -360 }}
             transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
             className="absolute -inset-16 border border-primary/5 rounded-full" 
           />
           <div className="bg-black/60 p-6 rounded-[2.5rem] border border-primary/20 shadow-[0_0_50px_rgba(182,230,206,0.1)] backdrop-blur-2xl">
             <img src={logo} alt="Cyber Chitragupta" className="w-28 h-28 object-contain" />
           </div>
           
           {/* Floating HUD Elements */}
           <motion.div 
             animate={{ y: [0, -10, 0] }}
             transition={{ duration: 3, repeat: Infinity }}
             className="absolute -right-20 top-0 bg-primary/10 border border-primary/20 p-2 rounded-xl backdrop-blur-md"
           >
              <Cpu className="w-4 h-4 text-primary" />
           </motion.div>
           <motion.div 
             animate={{ y: [0, 10, 0] }}
             transition={{ duration: 4, repeat: Infinity, delay: 0.5 }}
             className="absolute -left-20 bottom-0 bg-primary/10 border border-primary/20 p-2 rounded-xl backdrop-blur-md"
           >
              <Shield className="w-4 h-4 text-primary" />
           </motion.div>
        </div>

        {/* 📟 INTELLIGENCE STATUS HUD */}
        <div className="w-[300px] space-y-4">
           <div className="flex justify-between items-end">
              <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">{status}</span>
              <span className="text-[14px] font-mono font-bold text-white mb-0.5">{Math.round(progress)}%</span>
           </div>
           <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden border border-white/5 shadow-inner">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                className="h-full bg-primary shadow-[0_0_15px_#B0E4CC]"
              />
           </div>
           <div className="flex justify-center gap-4 pt-2">
              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
              <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-[0.4em]">Hardware-Binding Verified</span>
           </div>
        </div>
      </motion.div>

      {/* DEPTH EFFECT DATA STREAMS */}
      <div className="absolute inset-0 pointer-events-none opacity-30">
         {Array.from({ length: isLowPower ? 8 : 20 }).map((_, i) => (
           <motion.div 
             key={i}
             initial={{ y: -100, x: Math.random() * 100 + "%", opacity: 0 }}
             animate={{ y: "110vh", opacity: [0, 1, 0] }}
             transition={{ duration: Math.random() * (isLowPower ? 2 : 2) + (isLowPower ? 2.2 : 1), repeat: Infinity, delay: Math.random() * (isLowPower ? 3 : 2) }}
             className="absolute w-[1px] h-20 bg-gradient-to-b from-transparent via-primary to-transparent"
           />
         ))}
      </div>
    </div>
  );
};

export default GlobalLoader;
