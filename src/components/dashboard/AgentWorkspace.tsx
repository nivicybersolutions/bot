import { useState } from "react";
import { Search, ShieldAlert, Crosshair, Target, ChevronRight, Activity, Terminal, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

export function AgentWorkspace() {
  const navigate = useNavigate();
  const [searchType, setSearchType] = useState("Phone");
  const [query, setQuery] = useState("");
  const [isScanning, setIsScanning] = useState(false);

  const handleOmniSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query) return;
    setIsScanning(true);
    
    // Simulate complex scan
    setTimeout(() => {
      toast.success(`Omni-Search Complete for ${searchType}: ${query}`);
      setIsScanning(false);
      setQuery("");
      
      // Auto-route based on type
      if (searchType === "Phone") navigate("/phone-intel/universal-intel");
      if (searchType === "Vehicle") navigate("/vehicle-intel/rc-advanced");
    }, 1500);
  };

  const activeTargets = [
    { target: "+91 98*** **421", type: "Phone", priority: "High", case: "Op-Trident", status: "Active Trace" },
    { target: "DL 01 ** ****", type: "Vehicle", priority: "Medium", case: "Border Intel", status: "Monitoring" },
    { target: "nexus_admin@*", type: "Email", priority: "High", case: "Cyber-Breach", status: "Needs Analysis" },
  ];

  const categories = ["Phone", "Vehicle", "Email", "UPI", "Corporate"];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* Omni-Search Terminal */}
      <div className="lg:col-span-3 glass-panel-subtle p-5 sm:p-6 border border-primary/20 relative overflow-hidden group">
        
        {/* Decorative Grid Background */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,#000_10%,transparent_100%)] opacity-20 group-hover:opacity-40 transition-opacity"></div>

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2 text-primary">
              <Terminal className="w-5 h-5" />
              <h3 className="text-sm font-bold tracking-wider uppercase">Deep Omni-Search</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
              </span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold">Nodes Online</span>
            </div>
          </div>

          <form onSubmit={handleOmniSearch} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSearchType(cat)}
                  className={`px-4 py-1.5 rounded-full text-[10px] font-semibold tracking-wide transition-all ${
                    searchType === cat 
                      ? "bg-primary text-black shadow-[0_0_15px_rgba(108,99,255,0.4)]" 
                      : "bg-black/40 text-muted-foreground hover:bg-white/10 border border-white/5"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative group/input mt-4">
              <div className="absolute inset-0 bg-primary/20 blur-xl opacity-0 group-hover/input:opacity-50 transition-opacity rounded-xl" />
              <div className="relative flex items-center bg-black/60 border border-white/10 rounded-xl overflow-hidden shadow-inner focus-within:border-primary/50 transition-colors">
                <div className="pl-4">
                  <Search className={`w-4 h-4 ${isScanning ? 'text-primary animate-pulse' : 'text-muted-foreground'}`} />
                </div>
                <input 
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Enter ${searchType} Target...`}
                  className="w-full bg-transparent border-none text-sm text-foreground px-4 py-4 focus:outline-none placeholder:text-white/20 font-mono tracking-wider"
                  disabled={isScanning}
                />
                <button 
                  type="submit"
                  disabled={isScanning || !query}
                  className="h-full px-6 bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs uppercase tracking-widest transition-colors disabled:opacity-50 flex items-center gap-2 border-l border-white/5"
                >
                  {isScanning ? 'Tracing...' : 'Execute'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Active Case Tracking */}
      <div className="lg:col-span-2 glass-panel-subtle p-5 sm:p-6 flex flex-col">
        <div className="flex items-center gap-2 mb-5">
          <Activity className="w-5 h-5 text-destructive" />
          <h3 className="text-sm font-bold tracking-wider uppercase text-foreground">Active Monitored Targets</h3>
        </div>

        <div className="space-y-3 flex-1">
          {activeTargets.map((target, idx) => (
            <div key={idx} className="flex flex-col gap-2 p-3 rounded-xl bg-black/40 border border-white/5 hover:border-white/10 cursor-pointer group transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-primary group-hover:text-primary-foreground transition-colors">{target.target}</span>
                <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  target.priority === 'High' ? 'bg-destructive/20 text-destructive border border-destructive/20' : 'bg-orange-500/20 text-orange-400 border border-orange-500/20'
                }`}>
                  {target.priority}
                </span>
              </div>
              <div className="flex items-center justify-between mt-1">
                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <Target className="w-3 h-3" />
                  <span>{target.case}</span>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-foreground font-medium">
                  {target.status}
                  <ChevronRight className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
              </div>
            </div>
          ))}
        </div>
        
        <button className="w-full mt-4 py-2 text-[10px] font-semibold text-muted-foreground hover:text-foreground uppercase tracking-widest border border-white/5 hover:bg-white/5 rounded-lg transition-colors">
          View All Active Cases
        </button>
      </div>
    </div>
  );
}
