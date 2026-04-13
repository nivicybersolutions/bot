import { Clock, CheckCircle, XCircle } from "lucide-react";

const searches = [
  { query: "+91 98765xxxxx", module: "Phone Intel", time: "2 min ago", status: "success" },
  { query: "user@example.com", module: "Email Breach", time: "15 min ago", status: "success" },
  { query: "MH12AB1234", module: "Vehicle Details", time: "1 hr ago", status: "success" },
  { query: "ABCDE1234F", module: "PAN Lookup", time: "3 hr ago", status: "failed" },
  { query: "27AABCU9603R1ZM", module: "GST Details", time: "5 hr ago", status: "success" },
];

export function RecentSearches() {
  return (
    <div className="mt-2">
      <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-3 ml-2 opacity-50">Log: Historical Intelligence</h3>
      <div className="glass-panel-subtle rounded-[2rem] overflow-hidden border border-white/5">
        {searches.map((s, i) => (
          <div key={i} className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.03] last:border-0 hover:bg-white/[0.02] transition-all group cursor-default">
            <div className="flex items-center gap-4">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${s.status === "success" ? 'bg-success/10' : 'bg-destructive/10'}`}>
                {s.status === "success" ? <CheckCircle className="w-3.5 h-3.5 text-success" /> : <XCircle className="w-3.5 h-3.5 text-destructive" />}
              </div>
              <div>
                <p className="text-[11px] font-mono font-bold text-foreground tracking-tighter group-hover:text-primary transition-colors">{s.query}</p>
                <p className="text-[9px] text-muted-foreground uppercase font-black tracking-widest opacity-60">{s.module}</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
               <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground font-bold uppercase tracking-tighter">
                 <Clock className="w-2.5 h-2.5" />
                 {s.time}
               </div>
               <div className={`text-[7px] font-black uppercase tracking-[0.2em] ${s.status === 'success' ? 'text-success/60' : 'text-destructive/60'}`}>
                 {s.status === 'success' ? 'COMPLETED' : 'FAILED'}
               </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}