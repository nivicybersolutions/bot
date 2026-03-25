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
    <div className="glass-card rounded-xl p-6">
      <h3 className="text-base font-semibold text-foreground mb-4">Recent Searches</h3>
      <div className="space-y-3">
        {searches.map((s, i) => (
          <div key={i} className="flex items-center justify-between py-3 border-b border-border last:border-0">
            <div className="flex items-center gap-3">
              {s.status === "success" ? (
                <CheckCircle className="w-4 h-4 text-success flex-shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-destructive flex-shrink-0" />
              )}
              <div>
                <p className="text-sm font-medium text-foreground font-mono">{s.query}</p>
                <p className="text-xs text-muted-foreground">{s.module}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="w-3 h-3" />
              {s.time}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
