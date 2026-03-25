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
    <div className="bg-card rounded-xl p-5 border border-border">
      <h3 className="text-sm font-semibold text-foreground mb-3">Recent Searches</h3>
      <div className="space-y-2">
        {searches.map((s, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-border last:border-0">
            <div className="flex items-center gap-2.5">
              {s.status === "success" ? <CheckCircle className="w-3.5 h-3.5 text-success" /> : <XCircle className="w-3.5 h-3.5 text-destructive" />}
              <div>
                <p className="text-xs font-mono text-foreground">{s.query}</p>
                <p className="text-[10px] text-muted-foreground">{s.module}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <Clock className="w-3 h-3" />
              {s.time}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
