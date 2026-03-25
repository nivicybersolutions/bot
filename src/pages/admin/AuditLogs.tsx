import { DashboardLayout } from "@/components/DashboardLayout";
import { FileText, Search, Filter, User, LogIn, AlertTriangle, Key } from "lucide-react";

const logs = [
  { action: "Search Query", user: "Priya Sharma", details: "Phone Intel - Director Phone: +91 98765xxxxx", mac: "A4:83:E7:2B:1F:01", ip: "192.168.1.10", time: "2 min ago", type: "search" },
  { action: "Login Success", user: "Raj Kumar", details: "Email + OTP verified", mac: "A4:83:E7:2B:1F:02", ip: "10.0.0.15", time: "5 min ago", type: "login" },
  { action: "Unknown Device", user: "Vikram Patel", details: "MAC B2:45:F8:1A:3C:09 not registered — blocked", mac: "B2:45:F8:1A:3C:09", ip: "172.16.0.5", time: "15 min ago", type: "alert" },
  { action: "API Updated", user: "Admin", details: "PHONE_API_ENDPOINT URL changed", mac: "A4:83:E7:2B:1F:00", ip: "192.168.1.1", time: "1 hr ago", type: "api" },
  { action: "Auto-Logout", user: "Anita Singh", details: "5 min inactivity timeout", mac: "A4:83:E7:2B:1F:03", ip: "10.0.0.22", time: "2 hr ago", type: "login" },
  { action: "Search Failed", user: "Meera Das", details: "PAN Lookup: ABCDE1234F — API error 500", mac: "A4:83:E7:2B:1F:05", ip: "10.0.0.30", time: "3 hr ago", type: "search" },
];

const iconMap = { search: Search, login: LogIn, alert: AlertTriangle, api: Key };

const AuditLogs = () => {
  return (
    <DashboardLayout title="Audit Logs">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-1.5 border border-border">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input placeholder="Search logs..." className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-48" />
          </div>
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground hover:bg-secondary"><Filter className="w-3 h-3" /> Filter</button>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["", "Action", "User", "Details", "MAC", "IP", "Time"].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map((l, i) => {
                const Icon = iconMap[l.type as keyof typeof iconMap] || FileText;
                return (
                  <tr key={i} className="border-b border-border last:border-0 hover:bg-secondary/50">
                    <td className="px-4 py-3"><Icon className={`w-3.5 h-3.5 ${l.type === "alert" ? "text-warning" : "text-muted-foreground"}`} /></td>
                    <td className="px-4 py-3 text-xs text-foreground font-medium">{l.action}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{l.user}</td>
                    <td className="px-4 py-3 text-[10px] text-muted-foreground max-w-xs truncate">{l.details}</td>
                    <td className="px-4 py-3 text-[10px] font-mono text-muted-foreground">{l.mac}</td>
                    <td className="px-4 py-3 text-[10px] font-mono text-muted-foreground">{l.ip}</td>
                    <td className="px-4 py-3 text-[10px] text-muted-foreground">{l.time}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AuditLogs;
