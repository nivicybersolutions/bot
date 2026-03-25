import { DashboardLayout } from "@/components/DashboardLayout";
import { Clock, CheckCircle, XCircle, Filter } from "lucide-react";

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
    <DashboardLayout title="Search History">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs text-muted-foreground">{history.length} searches</p>
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground hover:bg-secondary">
            <Filter className="w-3 h-3" /> Filter
          </button>
        </div>
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">Status</th>
                <th className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">Query</th>
                <th className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">Module</th>
                <th className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">Case ID</th>
                <th className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">Credits</th>
                <th className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s, i) => (
                <tr key={i} className="border-b border-border last:border-0 hover:bg-secondary/50">
                  <td className="px-4 py-3">{s.status === "success" ? <CheckCircle className="w-3.5 h-3.5 text-success" /> : <XCircle className="w-3.5 h-3.5 text-destructive" />}</td>
                  <td className="px-4 py-3 text-xs font-mono text-foreground">{s.query}</td>
                  <td className="px-4 py-3"><span className="text-[10px] text-muted-foreground">{s.module}</span><br /><span className="text-[10px] text-foreground">{s.subModule}</span></td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground">{s.caseId || "—"}</td>
                  <td className="px-4 py-3 text-xs text-primary font-medium">{s.credits}</td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{s.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default SearchHistory;
