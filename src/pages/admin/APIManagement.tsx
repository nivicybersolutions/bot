import { useState } from "react";
import { Key, CheckCircle, XCircle, AlertTriangle, Plus, ExternalLink, X } from "lucide-react";
import { initialApis, apiModules, fallbackModes, moduleEndpoints, APIDefinition } from "../../config/api-registry";

const APIManagement = () => {
  const [apis, setApis] = useState<APIDefinition[]>(initialApis);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const defaultModule = apiModules[0].name;
  const defaultMode = (moduleEndpoints[defaultModule] || fallbackModes)[0];

  const [newApi, setNewApi] = useState<Partial<APIDefinition>>({
    name: "",
    envKey: "",
    module: defaultModule,
    level: "L1+",
    cost: 0,
    status: "active",
    calls: 0,
    successRate: 100,
    mode: defaultMode,
  });

  const handleOpenModal = () => {
    setNewApi({
      name: "",
      envKey: "",
      module: defaultModule,
      level: "L1+",
      cost: 0,
      status: "active",
      calls: 0,
      successRate: 100,
      mode: defaultMode,
    });
    setIsModalOpen(true);
  };

  const handleAddApi = (e: React.FormEvent) => {
    e.preventDefault();
    if (newApi.name && newApi.envKey) {
      setApis([...apis, newApi as APIDefinition]);
      setIsModalOpen(false);
    }
  };

  return (
    <div className="space-y-4 w-full h-full relative">
      <div className="animate-slide-in">
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs text-muted-foreground">{apis.length} endpoints configured</p>
          <button 
            onClick={handleOpenModal}
            className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 btn-active"
          >
            <Plus className="w-3.5 h-3.5" /> Add API
          </button>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {["Name", "Module", "Endpoint", "Level", "Cost", "Status", "Calls", "Success", ""].map((h) => (
                  <th key={h} className="text-[10px] text-muted-foreground font-medium text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {apis.map((a) => (
                <tr key={a.envKey} className="border-b border-border last:border-0 hover:bg-secondary/50">
                  <td className="px-4 py-3">
                    <p className="text-xs text-foreground font-medium">{a.name}</p>
                    <p className="text-[10px] font-mono text-muted-foreground">{a.envKey}</p>
                  </td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground">{a.module}</td>
                  <td className="px-4 py-3 text-[10px] text-muted-foreground">{a.mode || "-"}</td>
                  <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">{a.level}</span></td>
                  <td className="px-4 py-3 text-xs text-primary font-medium">{a.cost}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${a.status === "active" ? "bg-success/10 text-success" : a.status === "restricted" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}`}>
                      {a.status === "active" ? <CheckCircle className="w-3 h-3" /> : a.status === "restricted" ? <AlertTriangle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{a.calls.toLocaleString()}</td>
                  <td className="px-4 py-3 text-xs text-success">{a.successRate}%</td>
                  <td className="px-4 py-3"><button className="p-1 hover:bg-secondary rounded"><ExternalLink className="w-3.5 h-3.5 text-muted-foreground" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="bg-card w-full max-w-md p-6 rounded-2xl border border-border shadow-2xl relative animate-slide-in">
            <button 
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-secondary text-muted-foreground"
            >
              <X className="w-5 h-5" />
            </button>
            
            <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" /> Add New API
            </h2>

            <form onSubmit={handleAddApi} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">API Name</label>
                <input 
                  type="text" 
                  required
                  value={newApi.name}
                  onChange={(e) => setNewApi({...newApi, name: e.target.value})}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                  placeholder="e.g. Universal Info API"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">ENV Key</label>
                <input 
                  type="text" 
                  required
                  value={newApi.envKey}
                  onChange={(e) => setNewApi({...newApi, envKey: e.target.value})}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary"
                  placeholder="e.g. UNIVERSAL_INFO_API_ENDPOINT"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Module</label>
                  <select 
                    value={newApi.module}
                    onChange={(e) => {
                      const modName = e.target.value;
                      const nextModes = moduleEndpoints[modName as keyof typeof moduleEndpoints] || fallbackModes;
                      setNewApi({...newApi, module: modName, mode: nextModes[0]});
                    }}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                  >
                    {apiModules.map(m => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Endpoint</label>
                  <select 
                    value={newApi.mode}
                    onChange={(e) => setNewApi({...newApi, mode: e.target.value})}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                  >
                    {(moduleEndpoints[(newApi.module as string) || ""] || fallbackModes).map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Level</label>
                  <input 
                    type="text" 
                    value={newApi.level}
                    onChange={(e) => setNewApi({...newApi, level: e.target.value})}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                    placeholder="L1+"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Cost</label>
                  <input 
                    type="number" 
                    min="0"
                    value={newApi.cost}
                    onChange={(e) => setNewApi({...newApi, cost: parseInt(e.target.value) || 0})}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-lg hover:opacity-90 btn-active"
                >
                  Save API
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default APIManagement;
