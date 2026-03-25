import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { Search, ArrowLeft, Loader2 } from "lucide-react";

const SubModuleLaunch = () => {
  const { category, moduleId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const level = user?.level ?? 1;
  const [query, setQuery] = useState("");
  const [caseId, setCaseId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // Mock API call
    setTimeout(() => {
      setResult({
        status: "success",
        query,
        module: moduleId,
        caseId: caseId || null,
        data: {
          name: "John Doe",
          phone: "+91 98765xxxxx",
          email: "john@example.com",
          address: "123 Main St, Mumbai, MH 400001",
          status: "Active",
          lastSeen: "2025-03-24 14:30:00",
          additionalInfo: { field1: "Value 1", field2: "Value 2", field3: "Value 3" },
        },
        creditsUsed: 5,
        timestamp: new Date().toISOString(),
      });
      setLoading(false);
    }, 2000);
  };

  return (
    <DashboardLayout title={moduleId?.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Module"}>
      <div className="max-w-2xl animate-slide-in">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        {!result ? (
          <div className="bg-card rounded-xl p-6 border border-border">
            <form onSubmit={handleLaunch} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">Query Input</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Enter phone number, email, ID..." className="w-full bg-secondary rounded-lg pl-9 pr-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" required />
                </div>
              </div>

              {level >= 2 && (
                <div>
                  <label className="text-xs font-medium text-foreground mb-1 block">Case ID <span className="text-muted-foreground">(optional)</span></label>
                  <input value={caseId} onChange={(e) => setCaseId(e.target.value)} placeholder="CASE-2025-001" className="w-full bg-secondary rounded-lg px-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none border border-border focus:border-primary" />
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <span className="text-[10px] text-muted-foreground">Cost: <span className="text-primary font-medium">5 credits</span></span>
                <button type="submit" disabled={loading} className="bg-primary text-primary-foreground px-6 py-2 rounded-lg font-semibold text-xs hover:opacity-90 btn-active disabled:opacity-50 flex items-center gap-2">
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {loading ? "Processing..." : "Launch"}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-card rounded-xl p-6 border border-border">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-foreground">Results</h3>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-success/10 text-success">Success</span>
                  <span className="text-[10px] text-muted-foreground">{result.creditsUsed} credits used</span>
                </div>
              </div>
              <div className="space-y-2">
                {Object.entries(result.data).map(([key, value]) => (
                  <div key={key} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                    <span className="text-[10px] text-muted-foreground w-28 flex-shrink-0 capitalize">{key.replace(/([A-Z])/g, " $1")}</span>
                    <span className="text-xs text-foreground">
                      {typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {level >= 2 && (
              <div className="flex gap-2">
                <button className="px-4 py-2 rounded-lg bg-card border border-border text-xs text-foreground hover:bg-secondary btn-active">Download PDF</button>
                <button className="px-4 py-2 rounded-lg bg-card border border-border text-xs text-foreground hover:bg-secondary btn-active">Export CSV</button>
              </div>
            )}
            <button onClick={() => setResult(null)} className="text-xs text-primary hover:underline">← New Search</button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default SubModuleLaunch;
