import { useState } from "react";
import { Key, CheckCircle, XCircle, AlertTriangle, Plus, ExternalLink, X, ChevronDown, ChevronUp, Copy, Eye, EyeOff, Code, Layers, ShieldCheck, Database, Zap } from "lucide-react";
import { initialApis, apiModules, fallbackModes, moduleEndpoints, APIDefinition } from "../../config/api-registry";

const APIManagement = () => {
  const [apis, setApis] = useState<APIDefinition[]>(initialApis);
  const [activeModule, setActiveModule] = useState<string>(apiModules[0].name);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expandedMode, setExpandedMode] = useState<string | null>(null);
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  
  const [newApi, setNewApi] = useState<Partial<APIDefinition>>({
    name: "",
    envKey: "",
    module: activeModule,
    cost: 0,
    status: "active",
    calls: 0,
    successRate: 100,
    mode: "",
  });

  const handleOpenModal = (modeName: string = "") => {
    setNewApi({
      name: "",
      envKey: "",
      module: activeModule,
      cost: 0,
      status: "active",
      calls: 0,
      successRate: 100,
      mode: modeName || (moduleEndpoints[activeModule] || fallbackModes)[0],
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

  const toggleExpandMode = (mode: string) => {
    setExpandedMode(expandedMode === mode ? null : mode);
  };

  const toggleKeyVisibility = (envKey: string) => {
    setVisibleKeys(prev => ({ ...prev, [envKey]: !prev[envKey] }));
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const getMockApiKey = (envKey: string) => {
    return `zp_live_${envKey.toLowerCase().replace(/_/g, '').substring(0, 16)}${Math.floor(Math.random() * 10000)}`;
  };

  // Get modes for current active module
  const currentModes = moduleEndpoints[activeModule] || fallbackModes;

  return (
    <div className="space-y-6 w-full h-full relative pb-20">
      {/* Header & Module Tabs */}
      <div className="animate-slide-in space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" /> API Controller
            </h1>
            <p className="text-xs text-muted-foreground">Manage service endpoints and backup keys across intelligence modules</p>
          </div>
          <button 
            onClick={() => handleOpenModal()}
            className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 btn-active shadow-[0_0_15px_rgba(0,255,128,0.3)]"
          >
            <Plus className="w-3.5 h-3.5" /> Registry New API
          </button>
        </div>

        {/* Module Selection Bar */}
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
          {apiModules.map((m) => (
            <button
              key={m.id}
              onClick={() => {
                setActiveModule(m.name);
                setExpandedMode(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap border ${
                activeModule === m.name
                  ? 'bg-primary/10 border-primary text-primary shadow-[0_0_15px_rgba(0,255,128,0.1)]'
                  : 'bg-card border-border text-muted-foreground hover:border-border/80 hover:text-foreground'
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>
      </div>

      {/* Modes / Endpoints List */}
      <div className="grid grid-cols-1 gap-3 animate-slide-in">
        {currentModes.map((modeName) => {
          const modeApis = apis.filter(a => a.module === activeModule && a.mode === modeName);
          const isActive = modeApis.some(a => a.status === 'active');
          const isWarning = modeApis.every(a => a.status === 'inactive') && modeApis.length > 0;
          
          return (
            <div 
              key={modeName}
              className={`bg-card rounded-xl border transition-all duration-200 overflow-hidden ${
                expandedMode === modeName 
                  ? 'border-primary/40 shadow-[0_8px_30px_rgb(0,0,0,0.12)]' 
                  : 'border-border hover:border-border/80'
              }`}
            >
              {/* Mode Header */}
              <div 
                onClick={() => toggleExpandMode(modeName)}
                className={`p-4 cursor-pointer flex items-center justify-between select-none ${expandedMode === modeName ? 'bg-secondary/20' : 'hover:bg-secondary/30'}`}
              >
                <div className="flex items-center gap-4 flex-1">
                  <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-success shadow-[0_0_8px_rgba(0,255,163,0.5)]' : isWarning ? 'bg-destructive shadow-[0_0_8px_rgba(255,82,82,0.5)]' : 'bg-muted'}`} />
                  <div>
                    <h3 className="text-sm font-semibold text-foreground tracking-tight">{modeName}</h3>
                    <p className="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-widest font-medium">Endpoint ID: {modeName.toUpperCase().replace(/\s+/g, '_')}</p>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-right hidden sm:block">
                    <span className="text-[10px] text-muted-foreground block uppercase font-bold tracking-tighter">Assigned Keys</span>
                    <span className={`text-xs font-mono font-bold ${modeApis.length > 0 ? 'text-primary' : 'text-muted-foreground'}`}>{modeApis.length} Keys</span>
                  </div>
                  {expandedMode === modeName ? (
                    <ChevronUp className="w-5 h-5 text-primary" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>
              </div>

              {/* Mode Body (Keys) */}
              {expandedMode === modeName && (
                <div className="p-4 border-t border-border bg-card/60 space-y-4">
                  {modeApis.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center border-2 border-dashed border-border rounded-xl bg-background/50">
                      <Database className="w-8 h-8 text-muted-foreground/30 mb-2" />
                      <p className="text-xs text-muted-foreground">No API keys mapped to this endpoint.</p>
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleOpenModal(modeName); }}
                        className="mt-4 text-[10px] uppercase font-bold text-primary hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Assign Primary Key
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {modeApis.map((api, idx) => (
                        <div key={api.envKey} className="group relative bg-background/40 border border-border rounded-lg p-3 hover:border-primary/30 transition-colors">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex-1 min-w-[200px]">
                              <div className="flex items-center gap-2 mb-1">
                                <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold ${idx === 0 ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
                                  {idx === 0 ? 'Primary' : 'Backup'}
                                </span>
                                <span className="text-xs font-semibold text-foreground">{api.name}</span>
                              </div>
                              <code className="text-[10px] font-mono text-muted-foreground bg-secondary/50 px-2 py-0.5 rounded">{api.envKey}</code>
                            </div>

                            <div className="flex items-center gap-6">
                              <div className="text-right">
                                <div className="text-xs font-bold text-foreground">{api.calls.toLocaleString()}</div>
                                <div className="text-[10px] text-muted-foreground uppercase">Requests</div>
                              </div>
                              <div className="text-right">
                                <div className={`text-xs font-bold ${api.successRate > 95 ? 'text-success' : 'text-warning'}`}>{api.successRate}%</div>
                                <div className="text-[10px] text-muted-foreground uppercase">Stability</div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => toggleKeyVisibility(api.envKey)}
                                  className="p-1.5 rounded hover:bg-secondary text-muted-foreground"
                                  title="Expand Key Details"
                                >
                                  <Key className="w-3.5 h-3.5" />
                                </button>
                                <button className="p-1.5 rounded hover:bg-secondary text-muted-foreground">
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Concealed Key Section (Internal Accordion) */}
                          {visibleKeys[api.envKey] && (
                            <div className="mt-3 pt-3 border-t border-border/50 animate-slide-up">
                              <div className="flex gap-2">
                                <div className="relative flex-1">
                                  <input 
                                    type="text"
                                    value={getMockApiKey(api.envKey)}
                                    readOnly
                                    className="w-full bg-secondary/30 border border-border rounded px-2 py-1.5 text-[11px] font-mono focus:outline-none"
                                  />
                                  <div className="absolute inset-0 bg-secondary/10 backdrop-blur-[2px] rounded flex items-center justify-center cursor-help group/key">
                                    <span className="text-[10px] font-bold text-foreground opacity-0 group-hover/key:opacity-100 transition-opacity">Key Protected - System Managed</span>
                                  </div>
                                </div>
                                <button 
                                  onClick={() => copyToClipboard(getMockApiKey(api.envKey))}
                                  className="p-1.5 bg-secondary hover:bg-primary/20 hover:text-primary rounded border border-border transition-all"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                      
                      <button 
                         onClick={(e) => { e.stopPropagation(); handleOpenModal(modeName); }}
                        className="w-full py-2 border border-dashed border-border rounded-lg text-[10px] font-bold text-muted-foreground hover:border-primary/50 hover:text-primary transition-all flex items-center justify-center gap-2"
                      >
                        <Plus className="w-3 h-3" /> Add Backup Key For {modeName}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Global Module Actions Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-slide-in">
        <div className="bg-card/50 p-4 border border-border rounded-2xl flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Zap className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Global Stability</p>
            <p className="text-xl font-bold text-foreground">98.4%</p>
          </div>
        </div>
        <div className="bg-card/50 p-4 border border-border rounded-2xl flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
            <CheckCircle className="w-5 h-5 text-success" />
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Active Links</p>
            <p className="text-xl font-bold text-foreground">{apis.filter(a => a.status === 'active').length} <span className="text-xs font-normal text-muted-foreground">Live</span></p>
          </div>
        </div>
        <div className="bg-card/50 p-4 border border-border rounded-2xl flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5 text-warning" />
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Backup Readiness</p>
            <p className="text-xl font-bold text-foreground">85%</p>
          </div>
        </div>
      </div>

      {/* Registry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/60 backdrop-blur-md animate-fade-in">
          <div className="bg-card w-full max-w-lg p-8 rounded-[1.5rem] border border-primary/20 shadow-[0_0_50px_rgba(0,0,0,0.4)] relative animate-scale-in">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20">
                  <Plus className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground">Registry API Endnode</h2>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">New Authentication Bridge</p>
                </div>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-lg hover:bg-secondary text-muted-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddApi} className="space-y-6">
              {/* Module & Mode Info (Locked) */}
              <div className="bg-secondary/30 rounded-2xl p-4 border border-border flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Layers className="w-4 h-4 text-primary" />
                  <div>
                    <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-tighter">Current Path</p>
                    <p className="text-xs font-semibold text-foreground">{activeModule} <span className="text-muted-foreground mx-1">/</span> {newApi.mode}</p>
                  </div>
                </div>
                <div className="px-2 py-1 bg-primary/10 border border-primary/20 rounded text-[9px] font-bold text-primary uppercase">
                  Connected
                </div>
              </div>

              {/* Input Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Key Label</label>
                  <div className="relative group">
                    <input 
                      type="text" 
                      required
                      value={newApi.name}
                      onChange={(e) => setNewApi({...newApi, name: e.target.value})}
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary transition-all placeholder:text-muted-foreground/30 shadow-inner"
                      placeholder="e.g. Primary Cloud Key"
                    />
                    <Zap className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">ENV Variable</label>
                  <div className="relative group">
                    <input 
                      type="text" 
                      required
                      value={newApi.envKey}
                      onChange={(e) => setNewApi({...newApi, envKey: e.target.value})}
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:border-primary transition-all placeholder:text-muted-foreground/30 shadow-inner"
                      placeholder="PHONE_API_KEY"
                    />
                    <Code className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
                  </div>
                </div>
              </div>

              {/* Priority & Status */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Deployment Role</label>
                  <div className="flex bg-background border border-border rounded-xl p-1 gap-1">
                    <button type="button" className="flex-1 py-1.5 rounded-lg text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">PRIMARY</button>
                    <button type="button" className="flex-1 py-1.5 rounded-lg text-[10px] font-bold text-muted-foreground hover:bg-secondary">BACKUP</button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest ml-1">Activation Status</label>
                  <div className="flex gap-2">
                    {['active', 'restricted', 'inactive'].map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setNewApi({...newApi, status: status as any})}
                        className={`flex-1 py-1.5 rounded-xl border text-[9px] uppercase font-bold transition-all ${
                          newApi.status === status 
                            ? (status === 'active' ? 'bg-success/10 border-success text-success' : status === 'restricted' ? 'bg-warning/10 border-warning text-warning' : 'bg-destructive/10 border-destructive text-destructive')
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-6 flex items-center justify-end gap-5">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-xs font-bold text-muted-foreground hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="px-10 py-3 bg-primary text-primary-foreground text-sm font-bold rounded-xl hover:opacity-90 active:scale-95 transition-all shadow-[0_4px_20px_rgba(0,255,163,0.3)]"
                >
                  Confirm Registry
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
