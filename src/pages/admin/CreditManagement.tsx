import { DashboardLayout } from "@/components/DashboardLayout";
import { Search, Wallet, Plus, Minus, RefreshCw } from "lucide-react";

const users = [
  { name: "Priya Sharma", email: "priya@example.com", balance: 1200, totalSpent: 3400 },
  { name: "Raj Kumar", email: "raj@police.gov.in", balance: 4500, totalSpent: 12800 },
  { name: "Anita Singh", email: "anita@forensics.org", balance: 8200, totalSpent: 24500 },
  { name: "Vikram Patel", email: "vikram@student.edu", balance: 350, totalSpent: 650 },
];

const CreditManagement = () => {
  return (
    <DashboardLayout title="Credit Management">
      <div className="animate-slide-in">
        <div className="flex items-center gap-2 mb-4">
          <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-1.5 border border-border">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input placeholder="Search users..." className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none w-48" />
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["User", "Email", "Balance", "Total Spent", "Actions"].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.email} className="border-b border-border last:border-0 hover:bg-secondary/50">
                  <td className="px-4 py-3 text-xs text-foreground font-medium">{u.name}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-3 text-xs text-primary font-medium">₹{u.balance.toLocaleString()}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">₹{u.totalSpent.toLocaleString()}</td>
                  <td className="px-4 py-3 flex gap-1.5">
                    <button className="px-2 py-1 rounded text-[10px] bg-success/10 text-success hover:bg-success/20 flex items-center gap-1"><Plus className="w-3 h-3" />Add</button>
                    <button className="px-2 py-1 rounded text-[10px] bg-destructive/10 text-destructive hover:bg-destructive/20 flex items-center gap-1"><Minus className="w-3 h-3" />Deduct</button>
                    <button className="px-2 py-1 rounded text-[10px] bg-info/10 text-info hover:bg-info/20 flex items-center gap-1"><RefreshCw className="w-3 h-3" />Refund</button>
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

export default CreditManagement;
