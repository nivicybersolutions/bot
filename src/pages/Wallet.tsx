import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { Wallet as WalletIcon, Plus, ArrowDown, ArrowUp, RefreshCw } from "lucide-react";

const transactions = [
  { type: "deduct", amount: 5, module: "Phone Intel - Director Phone", time: "2 min ago" },
  { type: "deduct", amount: 4, module: "Email Intel - Breach Lookup", time: "15 min ago" },
  { type: "topup", amount: 500, module: "Credit Top-up", time: "1 hr ago" },
  { type: "refund", amount: 3, module: "Failed Query Refund", time: "3 hr ago" },
  { type: "deduct", amount: 8, module: "Corporate Intel - GST Advanced", time: "5 hr ago" },
];

const WalletPage = () => {
  const { user } = useAuth();

  return (
    <DashboardLayout title="Wallet">
      <div className="max-w-2xl animate-slide-in">
        <div className="bg-card rounded-xl p-6 border border-border mb-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Credit Balance</p>
              <p className="text-3xl font-bold text-foreground">₹{user?.credits?.toLocaleString()}</p>
            </div>
            <button className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 btn-active">
              <Plus className="w-3.5 h-3.5" /> Top Up
            </button>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border">
          <div className="px-4 py-3 border-b border-border">
            <h3 className="text-sm font-semibold text-foreground">Transaction History</h3>
          </div>
          <div className="divide-y divide-border">
            {transactions.map((t, i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center ${t.type === "topup" ? "bg-success/10" : t.type === "refund" ? "bg-info/10" : "bg-destructive/10"}`}>
                    {t.type === "topup" ? <ArrowDown className="w-3.5 h-3.5 text-success" /> : t.type === "refund" ? <RefreshCw className="w-3.5 h-3.5 text-info" /> : <ArrowUp className="w-3.5 h-3.5 text-destructive" />}
                  </div>
                  <div>
                    <p className="text-xs text-foreground">{t.module}</p>
                    <p className="text-[10px] text-muted-foreground">{t.time}</p>
                  </div>
                </div>
                <span className={`text-xs font-medium ${t.type === "deduct" ? "text-destructive" : "text-success"}`}>
                  {t.type === "deduct" ? "-" : "+"}₹{t.amount}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default WalletPage;
