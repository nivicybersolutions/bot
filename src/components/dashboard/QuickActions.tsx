import { Phone, Mail, Car, Search, Zap } from "lucide-react";

const actions = [
  { icon: Phone, label: "Phone Search", desc: "3 credits", color: "bg-info/10 text-info" },
  { icon: Mail, label: "Email Lookup", desc: "2 credits", color: "bg-primary/10 text-primary" },
  { icon: Car, label: "Vehicle Trace", desc: "5 credits", color: "bg-success/10 text-success" },
  { icon: Search, label: "Universal Search", desc: "8 credits", color: "bg-accent/10 text-accent" },
];

export function QuickActions() {
  return (
    <div className="glass-card rounded-xl p-6 h-full">
      <div className="flex items-center gap-2 mb-5">
        <Zap className="w-4 h-4 text-accent" />
        <h3 className="text-base font-semibold text-foreground">Quick Actions</h3>
      </div>
      <div className="space-y-3">
        {actions.map((a) => (
          <button
            key={a.label}
            className="flex items-center gap-3 w-full p-3 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors text-left"
          >
            <div className={`w-9 h-9 rounded-lg ${a.color} flex items-center justify-center`}>
              <a.icon className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">{a.label}</p>
              <p className="text-xs text-muted-foreground">{a.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
