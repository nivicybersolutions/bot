import { DashboardLayout } from "@/components/DashboardLayout";
import { MonitorSmartphone, CheckCircle, XCircle, AlertTriangle } from "lucide-react";

const devices = [
  { user: "Priya Sharma", mac: "A4:83:E7:2B:1F:01", status: "approved", registered: "Jan 15, 2025" },
  { user: "Raj Kumar", mac: "A4:83:E7:2B:1F:02", status: "approved", registered: "Feb 20, 2025" },
  { user: "Anita Singh", mac: "A4:83:E7:2B:1F:03", status: "approved", registered: "Mar 01, 2025" },
  { user: "Vikram Patel", mac: "B2:45:F8:1A:3C:09", status: "pending", registered: "Mar 24, 2025" },
  { user: "Unknown", mac: "C7:12:D9:4E:8B:22", status: "blocked", registered: "Mar 25, 2025" },
];

const MACBinding = () => {
  return (
    <DashboardLayout title="MAC Address Binding">
      <div className="animate-slide-in">
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["User", "MAC Address", "Status", "Registered", "Actions"].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {devices.map((d, i) => (
                <tr key={i} className="border-b border-border last:border-0 hover:bg-secondary/50">
                  <td className="px-4 py-3 text-xs text-foreground">{d.user}</td>
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground">{d.mac}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${d.status === "approved" ? "bg-success/10 text-success" : d.status === "pending" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}`}>
                      {d.status === "approved" ? <CheckCircle className="w-3 h-3" /> : d.status === "pending" ? <AlertTriangle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {d.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground">{d.registered}</td>
                  <td className="px-4 py-3 flex gap-1.5">
                    {d.status === "pending" && (
                      <>
                        <button className="px-2 py-1 rounded text-[10px] bg-success/10 text-success hover:bg-success/20">Approve</button>
                        <button className="px-2 py-1 rounded text-[10px] bg-destructive/10 text-destructive hover:bg-destructive/20">Block</button>
                      </>
                    )}
                    {d.status === "approved" && <button className="px-2 py-1 rounded text-[10px] bg-destructive/10 text-destructive hover:bg-destructive/20">Revoke</button>}
                    {d.status === "blocked" && <button className="px-2 py-1 rounded text-[10px] bg-success/10 text-success hover:bg-success/20">Unblock</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default MACBinding;
