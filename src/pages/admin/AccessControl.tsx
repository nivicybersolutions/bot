import { DashboardLayout } from "@/components/DashboardLayout";
import { Shield, ToggleLeft, ToggleRight } from "lucide-react";
import { useState } from "react";

const modules = [
  { name: "Phone Intelligence", level: "L1+", enabled: true },
  { name: "Email Intelligence", level: "L1+", enabled: true },
  { name: "Vehicle Intelligence", level: "L2+", enabled: true },
  { name: "Corporate Intelligence", level: "L3", enabled: true },
  { name: "Intel Modules", level: "L2+", enabled: true },
  { name: "Standalone Modules", level: "Mixed", enabled: true },
];

const restrictions = [
  { name: "Level 1: Hide Case ID field", enabled: true },
  { name: "Level 1: Disable download/export", enabled: true },
  { name: "Level 1: Screenshot protection", enabled: true },
  { name: "Inactivity timeout (5 min)", enabled: true },
  { name: "MAC address binding", enabled: true },
];

const AccessControl = () => {
  const [mods, setMods] = useState(modules);
  const [rules, setRules] = useState(restrictions);

  return (
    <DashboardLayout title="Access Control">
      <div className="max-w-2xl space-y-5 animate-slide-in">
        <div className="bg-card rounded-xl p-5 border border-border">
          <h3 className="text-sm font-semibold text-foreground mb-4">Module Visibility by Level</h3>
          <div className="space-y-3">
            {mods.map((m, i) => (
              <div key={m.name} className="flex items-center justify-between py-2">
                <div>
                  <p className="text-xs text-foreground">{m.name}</p>
                  <p className="text-[10px] text-muted-foreground">{m.level}</p>
                </div>
                <button onClick={() => setMods((prev) => prev.map((mod, j) => j === i ? { ...mod, enabled: !mod.enabled } : mod))}>
                  {m.enabled ? <ToggleRight className="w-6 h-6 text-success" /> : <ToggleLeft className="w-6 h-6 text-muted-foreground" />}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-card rounded-xl p-5 border border-border">
          <h3 className="text-sm font-semibold text-foreground mb-4">Security Rules</h3>
          <div className="space-y-3">
            {rules.map((r, i) => (
              <div key={r.name} className="flex items-center justify-between py-2">
                <p className="text-xs text-foreground">{r.name}</p>
                <button onClick={() => setRules((prev) => prev.map((rule, j) => j === i ? { ...rule, enabled: !rule.enabled } : rule))}>
                  {r.enabled ? <ToggleRight className="w-6 h-6 text-success" /> : <ToggleLeft className="w-6 h-6 text-muted-foreground" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AccessControl;
