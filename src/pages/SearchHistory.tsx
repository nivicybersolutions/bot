import { Clock, CheckCircle, XCircle, Filter, History } from "lucide-react";
import { motion } from "framer-motion";

const history = [
  { query: "+91 98765xxxxx", module: "Phone Intel", subModule: "Director Phone", time: "2 min ago", status: "success", credits: 3, caseId: "CASE-001" },
  { query: "user@example.com", module: "Email Intel", subModule: "Breach Lookup", time: "15 min ago", status: "success", credits: 4, caseId: null },
  { query: "MH12AB1234", module: "Vehicle Intel", subModule: "Vehicle Details", time: "1 hr ago", status: "success", credits: 5, caseId: "CASE-002" },
  { query: "ABCDE1234F", module: "Intel Modules", subModule: "PAN Lookup", time: "3 hr ago", status: "failed", credits: 0, caseId: null },
  { query: "27AABCU9603R1ZM", module: "Corporate Intel", subModule: "GST Advanced", time: "5 hr ago", status: "success", credits: 8, caseId: "CASE-003" },
  { query: "+91 11111xxxxx", module: "Phone Intel", subModule: "Universal Intel", time: "1 day ago", status: "success", credits: 10, caseId: null },
];

const SearchHistory = () => {
  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in overflow-y-auto pr-1">
      <div className="flex items-center justify-between mb-4 px-2">
        <div>
           <h1 className="text-2xl font-black text-foreground uppercase tracking-tight flex items-center gap-3">
             <History className="w-8 h-8 text-primary" /> Intelligence Logs
           </h1>
           <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1 opacity-50">Historical query matrix and execution vectors</p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mr-2">{history.length} Nodes Indexed</p>
          <button className="flex items-center gap-2 px-5 py-2 rounded-xl glass-panel-subtle border border-white/10 text-[10px] font-black uppercase tracking-widest text-foreground hover:bg-white/5 transition-all">
            <Filter className="w-3.5 h-3.5 text-primary" /> Filter
          </button>
        </div>
      </div>

      <div className="glass-panel-subtle rounded-[2.5rem] border border-white/5 bg-black/10 overflow-hidden relative">
        {/* Table Header simulation */}
        <div className="grid grid-cols-12 px-8 py-4 border-b border-white/5 bg-white/[0.02] text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground hidden md:grid">
          <div className="col-span-1">Status</div>
          <div className="col-span-4">Query Target</div>
          <div className="col-span-3">Intelligence Module</div>
          <div className="col-span-2 text-center">Case ID</div>
          <div className="col-span-1 text-center">Cost</div>
          <div className="col-span-1 text-right whitespace-nowrap">Timestamp</div>
        </div>

        <div className="divide-y divide-white/[0.03]">
          {history.map((s, i) => (
            <motion.div 
              key={i} 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="grid grid-cols-1 md:grid-cols-12 px-8 py-5 items-center hover:bg-white/[0.02] transition-colors group relative"
            >
              
              {/* Status */}
              <div className="col-span-1 mb-2 md:mb-0">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${s.status === "success" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                  {s.status === "success" ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                </div>
              </div>

              {/* Query */}
              <div className="col-span-4 mb-2 md:mb-0">
                <p className="text-xs font-mono font-bold text-foreground tracking-tight group-hover:text-primary transition-colors">{s.query}</p>
                <div className="flex md:hidden items-center gap-2 mt-1">
                   <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">{s.module}</span>
                </div>
              </div>

              {/* Module */}
              <div className="col-span-3 mb-2 md:mb-0 hidden md:block">
                <p className="text-[10px] font-black uppercase text-white tracking-widest leading-none mb-1">{s.subModule}</p>
                <p className="text-[8px] font-bold uppercase text-muted-foreground tracking-tighter opacity-60">{s.module}</p>
              </div>

              {/* Case ID */}
              <div className="col-span-2 text-center mb-2 md:mb-0">
                <span className={`px-2.5 py-1 rounded-md text-[9px] font-mono font-bold tracking-tighter ${s.caseId ? "bg-primary/5 text-primary border border-primary/10" : "text-zinc-600"}`}>
                  {s.caseId || "NO_CASE_ID"}
                </span>
              </div>

              {/* Credits */}
              <div className="col-span-1 text-center font-mono font-black text-xs text-primary mb-2 md:mb-0">
                {s.credits > 0 ? `-${s.credits}` : "0"}
              </div>

              {/* Time */}
              <div className="col-span-1 text-right whitespace-nowrap text-[9px] font-bold text-muted-foreground uppercase opacity-60">
                <div className="flex items-center justify-end gap-1.5">
                   {s.time} <Clock className="w-3 h-3" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SearchHistory;
