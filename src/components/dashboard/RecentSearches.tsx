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
    <div>
      <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">Recent Searches</h3>
      <div className="bg-secondary rounded-2xl overflow-hidden">
        {searches.map((s, i) => (
          <div key={i} className="flex items-center justify-between px-3 py-2.5 border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
            <div className="flex items-center gap-2.5">
              {s.status === "success" ? <CheckCircle className="w-3 h-3 text-success" /> : <XCircle className="w-3 h-3 text-destructive" />}
              <div>
                <p className="text-[11px] font-mono text-foreground">{s.query}</p>
                <p className="text-[9px] text-muted-foreground">{s.module}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
              <Clock className="w-2.5 h-2.5" />
              {s.time}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}