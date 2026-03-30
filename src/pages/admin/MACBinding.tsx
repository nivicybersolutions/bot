import { useState } from "react";
import { MonitorSmartphone, CheckCircle, XCircle, AlertTriangle, Link2Off, RefreshCw } from "lucide-react";

const initialDevices = [
  { id: 1, user: "Priya Sharma", mac: "A4:83:E7:2B:1F:01", status: "approved", registered: "Jan 15, 2025" },
  { id: 2, user: "Raj Kumar", mac: "A4:83:E7:2B:1F:02", status: "approved", registered: "Feb 20, 2025" },
  { id: 3, user: "Anita Singh", mac: "A4:83:E7:2B:1F:03", status: "approved", registered: "Mar 01, 2025" },
  { id: 4, user: "Vikram Patel", mac: "B2:45:F8:1A:3C:09", status: "pending", registered: "Mar 24, 2025" },
  { id: 5, user: "Unknown", mac: "C7:12:D9:4E:8B:22", status: "blocked", registered: "Mar 25, 2025" },
];

const MACBinding = () => {
  const [deviceList, setDeviceList] = useState(initialDevices);

  const handleAction = (id: number, newStatus: string, clearMac: boolean = false) => {
    setDeviceList(deviceList.map(d => 
      d.id === id ? { ...d, status: newStatus, mac: clearMac ? "—" : d.mac } : d
    ));
  };

  return (
    <div className="space-y-4 w-full h-full">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold flex items-center gap-2">
              <MonitorSmartphone className="w-5 h-5 text-primary" /> Device MAC Binding
            </h1>
            <p className="text-xs text-muted-foreground">Manage hardware locks and unbind requests</p>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-secondary/20">
                  {["User", "MAC Address", "Status", "Registered", "Actions"].map((h) => (
                    <th key={h} className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider text-left px-4 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {deviceList.map((d) => (
                  <tr key={d.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                    <td className="px-4 py-3">
                      <p className="text-xs text-foreground font-semibold">{d.user}</p>
                    </td>
                    <td className="px-4 py-3">
                      <code className={`text-[10px] font-mono px-2 py-1 rounded bg-background/50 border border-border/50 ${d.mac === "—" ? "text-muted-foreground/30" : "text-muted-foreground"}`}>
                        {d.mac}
                      </code>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full inline-flex items-center gap-1 border ${
                        d.status === "approved" ? "bg-success/5 text-success border-success/20" : 
                        d.status === "pending" ? "bg-warning/5 text-warning border-warning/20" : 
                        d.status === "unbound" ? "bg-primary/5 text-primary border-primary/20" :
                        "bg-destructive/5 text-destructive border-destructive/20"
                      }`}>
                        {d.status === "approved" ? <CheckCircle className="w-2.5 h-2.5" /> : 
                         d.status === "pending" ? <AlertTriangle className="w-2.5 h-2.5" /> : 
                         d.status === "unbound" ? <RefreshCw className="w-2.5 h-2.5 animate-spin-slow" /> :
                         <XCircle className="w-2.5 h-2.5" />}
                        {d.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[10px] text-muted-foreground">{d.registered}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {d.status === "pending" && (
                          <>
                            <button 
                              onClick={() => handleAction(d.id, "approved")}
                              className="px-2.5 py-1 rounded bg-success text-success-foreground text-[10px] font-bold hover:opacity-90 btn-active"
                            >
                              Approve
                            </button>
                            <button 
                              onClick={() => handleAction(d.id, "blocked")}
                              className="px-2.5 py-1 rounded border border-destructive/30 text-destructive text-[10px] font-bold hover:bg-destructive/5"
                            >
                              Block
                            </button>
                          </>
                        )}
                        
                        {d.status === "approved" && (
                          <>
                            <button 
                              onClick={() => handleAction(d.id, "unbound", true)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 text-[10px] font-bold transition-all shadow-[0_0_10px_rgba(0,255,163,0.05)]"
                              title="Unbind MAC - Allow new device login"
                            >
                              <Link2Off className="w-3 h-3" /> Unbind
                            </button>
                            <button 
                              onClick={() => handleAction(d.id, "blocked")}
                              className="px-2.5 py-1 rounded border border-destructive/30 text-destructive text-[10px] font-bold hover:bg-destructive/5"
                            >
                              Revoke
                            </button>
                          </>
                        )}

                        {d.status === "unbound" && (
                          <div className="text-[9px] text-muted-foreground italic flex items-center gap-1">
                            <MonitorSmartphone className="w-3 h-3" /> Awaiting new device...
                          </div>
                        )}

                        {d.status === "blocked" && (
                          <button 
                            onClick={() => handleAction(d.id, "approved")}
                            className="px-2.5 py-1 rounded bg-success/10 text-success border border-success/20 text-[10px] font-bold hover:bg-success/20"
                          >
                            Unblock
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MACBinding;
