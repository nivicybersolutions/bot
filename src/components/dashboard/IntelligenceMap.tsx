import { useState, useEffect, useMemo } from "react";
import { Crosshair, Map as MapIcon, ShieldAlert, Activity, Wifi, Terminal } from "lucide-react";

// Types for our live pings
interface Ping {
  id: number;
  x: number;
  y: number;
  type: 'Phone' | 'IP' | 'Bank' | 'Vehicle';
  location: string;
  intensity: 'High' | 'Medium' | 'Low';
  timestamp: number;
}

const LOCATIONS = ["Mumbai, IN", "Delhi, IN", "London, UK", "New York, US", "Dubai, UAE", "Singapore, SG", "Moscow, RU", "Beijing, CN"];
const TYPES = ['Phone', 'IP', 'Bank', 'Vehicle'] as const;

export function IntelligenceMap() {
  const [pings, setPings] = useState<Ping[]>([]);
  const [logs, setLogs] = useState<string[]>(["[SYS] Tactical map initialized.", "[SYS] Establishing node links..."]);

  // Generate random pings for aesthetic
  useEffect(() => {
    const interval = setInterval(() => {
      const newPing: Ping = {
        id: Date.now(),
        x: Math.random() * 80 + 10, // 10% to 90%
        y: Math.random() * 80 + 10,
        type: TYPES[Math.floor(Math.random() * TYPES.length)],
        location: LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)],
        intensity: Math.random() > 0.8 ? 'High' : Math.random() > 0.4 ? 'Medium' : 'Low',
        timestamp: Date.now(),
      };

      setPings(prev => [...prev.slice(-4), newPing]); // Keep last 5 pings
      setLogs(prev => [`[LOG] Intercept: ${newPing.type} scan at ${newPing.location}`, ...prev].slice(0, 6));

    }, 2500);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-[340px]">
      {/* MAP VISUALIZER */}
      <div className="lg:col-span-3 glass-panel-subtle border border-primary/20 relative overflow-hidden rounded-[2rem] group flex flex-col">
        {/* Header */}
        <div className="absolute top-0 left-0 w-full p-5 z-20 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
          <div className="flex items-center gap-2">
            <Crosshair className="w-5 h-5 text-primary animate-pulse" />
            <span className="text-sm font-bold tracking-widest text-foreground uppercase">Global Intercept Array</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
            </span>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Live Tracking</span>
          </div>
        </div>

        {/* The Actual Map / Radar Area */}
        <div className="relative flex-1 bg-[#050505] overflow-hidden flex items-center justify-center">
          
          {/* Aesthetic World / Grid Map Background (CSS Grid Implementation) */}
          <div className="absolute inset-0 bg-[linear-gradient(rgba(108,99,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(108,99,255,0.05)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,#000_20%,transparent_100%)]"></div>
          
          {/* Radar Sweep Animation */}
          <div className="absolute top-1/2 left-1/2 w-[600px] h-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/10"></div>
          <div className="absolute top-1/2 left-1/2 w-[400px] h-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/10"></div>
          <div className="absolute top-1/2 left-1/2 w-[200px] h-[200px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/20"></div>
          
          {/* Radar Scanner Line */}
          <div className="absolute top-1/2 left-1/2 w-[300px] h-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full origin-center animate-[spin_4s_linear_infinite]"
               style={{ background: 'conic-gradient(from 0deg, rgba(108,99,255,0) 0%, rgba(108,99,255,0.1) 80%, rgba(108,99,255,0.6) 100%)', clipPath: 'polygon(50% 50%, 100% 0, 100% 100%)' }}>
          </div>

          {/* Dots/Pings Overlay */}
          {pings.map((ping) => (
             <div 
               key={ping.id} 
               className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
               style={{ left: `${ping.x}%`, top: `${ping.y}%` }}
             >
                {/* Expanding ring */}
                <div className="absolute w-8 h-8 rounded-full border border-primary animate-ping opacity-75"></div>
                {/* Core dot */}
                <div className={`w-2 h-2 rounded-full shadow-[0_0_10px_currentColor] ${
                  ping.intensity === 'High' ? 'bg-destructive text-destructive' : 
                  ping.intensity === 'Medium' ? 'bg-orange-400 text-orange-400' : 
                  'bg-primary text-primary'
                }`}></div>
                
                {/* Tooltip Label */}
                <div className="absolute top-4 left-4 bg-black/80 border border-white/10 px-2 py-1 rounded shadow-lg backdrop-blur-sm z-10 whitespace-nowrap animate-in fade-in zoom-in duration-300">
                  <p className="text-[10px] font-bold text-white uppercase">{ping.location}</p>
                  <p className="text-[8px] text-muted-foreground uppercase tracking-widest">{ping.type} SCAN</p>
                </div>
             </div>
          ))}

          {/* Center Hub */}
          <div className="absolute top-1/2 left-1/2 w-3 h-3 bg-white shadow-[0_0_20px_#fff] rounded-full -translate-x-1/2 -translate-y-1/2 z-10"></div>
        </div>

      </div>

      {/* TACTICAL LOGS / STATUS */}
      <div className="glass-panel-subtle border border-white/5 rounded-[2rem] p-5 flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <Terminal className="w-4 h-4 text-muted-foreground" />
          <h3 className="text-xs font-bold tracking-wider uppercase text-foreground">Operation Feed</h3>
        </div>

        <div className="flex-1 overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black pointer-events-none z-10"></div>
          <div className="space-y-2 font-mono text-[10px]">
            {logs.map((log, idx) => (
              <div key={idx} className={`animate-in slide-in-from-left-2 fade-in duration-300 ${
                idx === 0 ? 'text-primary font-bold' : 'text-muted-foreground opacity-70'
              }`}>
                {log}
              </div>
            ))}
          </div>
        </div>

        {/* Quick Stats Mini */}
        <div className="mt-4 pt-4 border-t border-white/5 grid grid-cols-2 gap-2">
          <div>
            <span className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1 block">Active Traces</span>
            <span className="text-sm font-bold text-white flex items-center gap-1">
              <Activity className="w-3 h-3 text-success" /> 2,491
            </span>
          </div>
          <div>
            <span className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1 block">Network Health</span>
            <span className="text-sm font-bold text-success flex items-center gap-1">
              <Wifi className="w-3 h-3" /> 99.8%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
