import { Phone, Mail, Car, Search, Zap } from "lucide-react";

const actions = [
  { icon: Phone, label: "Phone Search", desc: "3 credits", color: "bg-primary/10 text-primary" },
  { icon: Mail, label: "Email Lookup", desc: "2 credits", color: "bg-info/10 text-info" },
  { icon: Car, label: "Vehicle Trace", desc: "5 credits", color: "bg-success/10 text-success" },
  { icon: Search, label: "Universal Search", desc: "8 credits", color: "bg-warning/10 text-warning" },
];

export function QuickActions() {
  return (
    <div className="bg-card rounded-xl p-5 border border-border h-full">
      <div className="flex items-center gap-2 mb-4">
        <Zap className="w-3.5 h-3.5 text-warning" />
        <h3 className="text-sm font-semibold text-foreground">Quick Actions</h3>
      </div>
      <div className="space-y-2">
        {actions.map((a) => (
          <button key={a.label} className="flex items-center gap-3 w-full p-2.5 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors text-left btn-active">
            <div className={`w-8 h-8 rounded-lg ${a.color} flex items-center justify-center`}>
              <a.icon className="w-3.5 h-3.5" />
            </div>
            <div>
              <p className="text-xs font-medium text-foreground">{a.label}</p>
              <p className="text-[10px] text-muted-foreground">{a.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
