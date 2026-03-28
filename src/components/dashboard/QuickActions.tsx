import { Phone, Mail, Car, Search, Zap } from "lucide-react";

const actions = [
  { icon: Phone, label: "Phone Search", desc: "3 credits", color: "bg-primary/10 text-primary" },
  { icon: Mail, label: "Email Lookup", desc: "2 credits", color: "bg-info/10 text-info" },
  { icon: Car, label: "Vehicle Trace", desc: "5 credits", color: "bg-success/10 text-success" },
  { icon: Search, label: "Universal Search", desc: "8 credits", color: "bg-warning/10 text-warning" },
];

export function QuickActions() {
  return (
    <div className="bg-secondary rounded-xl p-4">
      <div className="flex items-center gap-1.5 mb-3">
        <Zap className="w-3 h-3 text-warning" />
        <h3 className="text-[11px] font-semibold text-foreground">Quick Actions</h3>
      </div>
      <div className="space-y-1.5">
        {actions.map((a) => (
          <button key={a.label} className="flex items-center gap-2.5 w-full p-2.5 rounded-lg bg-card hover:bg-muted transition-colors text-left btn-active">
            <div className={`w-7 h-7 rounded-lg ${a.color} flex items-center justify-center`}>
              <a.icon className="w-3 h-3" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-foreground">{a.label}</p>
              <p className="text-[9px] text-muted-foreground">{a.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}