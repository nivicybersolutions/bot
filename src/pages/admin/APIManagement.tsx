import { DashboardLayout } from "@/components/DashboardLayout";
import { Key, CheckCircle, XCircle, AlertTriangle, Plus, ExternalLink } from "lucide-react";

const apis = [
  { name: "Phone API", envKey: "PHONE_API_ENDPOINT", module: "Phone Intelligence", level: "L1+", cost: 3, status: "active", calls: 12430, successRate: 98.5 },
  { name: "Aadhaar API", envKey: "AADHAAR_API_ENDPOINT", module: "Standalone", level: "L3", cost: 10, status: "active", calls: 2340, successRate: 99.1 },
  { name: "Vehicle API", envKey: "VEHICLE_API_ENDPOINT", module: "Vehicle Intelligence", level: "L2+", cost: 5, status: "active", calls: 5670, successRate: 97.2 },
  { name: "GST API", envKey: "GST_API_ENDPOINT", module: "Corporate Intelligence", level: "L3", cost: 8, status: "active", calls: 1890, successRate: 96.8 },
  { name: "SMS Bomber API", envKey: "SMS_BOMBER_API_ENDPOINT", module: "Admin Only", level: "Admin", cost: 0, status: "restricted", calls: 45, successRate: 100 },
  { name: "Telegram API", envKey: "TELEGRAM_INFO_API_ENDPOINT", module: "Intel Modules", level: "L2+", cost: 6, status: "inactive", calls: 890, successRate: 94.5 },
];

const APIManagement = () => {
  return (
    <DashboardLayout title="API Management">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs text-muted-foreground">{apis.length} endpoints configured</p>
          <button className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 btn-active">
            <Plus className="w-3.5 h-3.5" /> Add API
          </button>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["Name", "Module", "Level", "Cost", "Status", "Calls", "Success", ""].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {apis.map((a) => (
                <tr key={a.envKey} className="border-b border-border last:border-0 hover:bg-secondary/50">
                  <td className="px-4 py-3">
                    <p className="text-xs text-foreground font-medium">{a.name}</p>
                    <p className="text-[10px] font-mono text-muted-foreground">{a.envKey}</p>
                  </td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground">{a.module}</td>
                  <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">{a.level}</span></td>
                  <td className="px-4 py-3 text-xs text-primary font-medium">{a.cost}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${a.status === "active" ? "bg-success/10 text-success" : a.status === "restricted" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}`}>
                      {a.status === "active" ? <CheckCircle className="w-3 h-3" /> : a.status === "restricted" ? <AlertTriangle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{a.calls.toLocaleString()}</td>
                  <td className="px-4 py-3 text-xs text-success">{a.successRate}%</td>
                  <td className="px-4 py-3"><button className="p-1 hover:bg-secondary rounded"><ExternalLink className="w-3.5 h-3.5 text-muted-foreground" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default APIManagement;
