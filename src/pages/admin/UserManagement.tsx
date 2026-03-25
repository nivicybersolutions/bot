import { DashboardLayout } from "@/components/DashboardLayout";
import { Search, MoreVertical, CheckCircle, XCircle, Shield } from "lucide-react";

const users = [
  { name: "Priya Sharma", email: "priya@example.com", phone: "+91 98765xxxxx", role: "Student", level: 1, status: "active", mac: "A4:83:E7:2B:1F:01" },
  { name: "Raj Kumar", email: "raj@police.gov.in", phone: "+91 98765xxxxx", role: "Law Enforcement", level: 2, status: "active", mac: "A4:83:E7:2B:1F:02" },
  { name: "Anita Singh", email: "anita@forensics.org", phone: "+91 98765xxxxx", role: "Digital Forensic", level: 3, status: "active", mac: "A4:83:E7:2B:1F:03" },
  { name: "Vikram Patel", email: "vikram@student.edu", phone: "+91 98765xxxxx", role: "Student", level: 1, status: "pending", mac: "—" },
  { name: "Meera Das", email: "meera@cyber.in", phone: "+91 98765xxxxx", role: "Law Enforcement", level: 2, status: "blocked", mac: "A4:83:E7:2B:1F:05" },
];

const UserManagement = () => {
  return (
    <DashboardLayout title="User Management">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-1.5 border border-border">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input placeholder="Search users..." className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-48" />
          </div>
          <button className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 btn-active">+ Add User</button>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["Name", "Email", "Role", "Level", "Status", "MAC", "Actions"].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.email} className="border-b border-border last:border-0 hover:bg-secondary/50">
                  <td className="px-4 py-3 text-xs text-foreground font-medium">{u.name}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground">{u.role}</td>
                  <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">L{u.level}</span></td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${u.status === "active" ? "bg-success/10 text-success" : u.status === "pending" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[10px] font-mono text-muted-foreground">{u.mac}</td>
                  <td className="px-4 py-3"><button className="p-1 hover:bg-secondary rounded"><MoreVertical className="w-3.5 h-3.5 text-muted-foreground" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default UserManagement;
