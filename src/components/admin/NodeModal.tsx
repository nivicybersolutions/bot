import { useState, useEffect } from "react";
import { Plus, X, Search, Terminal, Zap, Shield, Globe, Lock, Cpu, Database, Save, Key, AlertCircle, Command, Loader2, Play, CheckCircle2 } from "lucide-react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

export interface NodeConfig {
  id?: string;
  name: string;
  url: string;
  key: string;
  method: string;
  module: string;
  action: string;
  node_type: string;
  auth_type: string;
  /** @deprecated Pricing comes from sub-modules; omitted on save. */
  credit_cost?: number;
  key_param: string;
  input_param: string;
  headers?: Record<string, string>;
  body_template?: string;
  base_url?: string;
  /** Optional backup vector used when primary node fails or returns no data. */
  backup_url?: string;
  backup_key?: string;
  backup_base_url?: string;
  backups?: Array<{ key: string; url?: string; base_url?: string; }>;
}

interface NodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (nodeData: NodeConfig) => Promise<void>;
  initialData?: Partial<NodeConfig>;
}

const DEFAULT_NODE_FORM: NodeConfig = {
  name: "",
  url: "",
  key: "",
  method: "GET",
  module: "",
  action: "",
  node_type: "proxy",
  auth_type: "bearer",
  key_param: "key",
  input_param: "term",
  backup_url: "",
  backup_key: "",
  backup_base_url: "",
  backups: []
};

export const NodeModal = ({ isOpen, onClose, onSave, initialData }: NodeModalProps) => {
  const [formData, setFormData] = useState<NodeConfig>(DEFAULT_NODE_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [testing, setTesting] = useState(false);
  const [testInput, setTestInput] = useState('');
  const [testResult, setTestResult] = useState<any | null>(null);

  const handleTestVector = async () => {
    if (!testInput.trim()) {
      toast.error("Please enter a test input target (e.g. phone number).");
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No active credentials session found.");

      const response = await fetch('/api/admin/test-node', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          node: formData,
          input: testInput.trim()
        })
      });

      const responseText = await response.text();
      let resData: any;
      try {
        resData = JSON.parse(responseText);
      } catch (err) {
        throw new Error(`Invalid response format from test gateway (HTTP ${response.status})`);
      }

      if (!response.ok) {
        throw new Error(resData.message || resData.error || `Testing failed (HTTP ${response.status})`);
      }

      setTestResult({
        success: true,
        data: resData.data,
        latency: resData.latency
      });
      toast.success("Vector test completed successfully!");
    } catch (err: any) {
      console.error("[NodeModal] Test Vector failed:", err);
      setTestResult({
        success: false,
        error: err.message || String(err)
      });
      toast.error(`Vector test failed: ${err.message || String(err)}`);
    } finally {
      setTesting(false);
    }
  };

  interface DbModule { id: string | number; label: string; [key: string]: unknown; }
  interface DbSubModule { id: string | number; label?: string; name?: string; module_id: string | number; [key: string]: unknown; }

  const [dbModules, setDbModules] = useState<DbModule[]>([]);
  const [dbSubModules, setDbSubModules] = useState<DbSubModule[]>([]);
  const [activeTab, setActiveTab] = useState('AUTO');
  const [matrixIngestionVector, setMatrixIngestionVector] = useState('');


  const fetchDatabaseData = async () => {
    try {
      const { data: mData, error: mError } = await supabase.from('modules').select('*');
      if (mError) {
        console.error('[NodeModal] Failed to fetch modules:', mError);
      } else if (mData) {
        setDbModules(mData);
      }
      const { data: smData, error: smError } = await supabase.from('sub_modules').select('*');
      if (smError) {
        console.error('[NodeModal] Failed to fetch sub_modules:', smError);
      } else if (smData) {
        setDbSubModules(smData);
      }
    } catch (err) {
      console.error("Failed to fetch registry data", err);
    }
  };

  const handleGlobalPaste = (e: React.ClipboardEvent) => {
    const target = e.target as HTMLElement;
    const isTextInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    const isMagicIngestion = target.id === 'magic-ingestion-input';

    // Only intercept and auto-parse if pasting on the container/background OR in the magic ingestion area.
    // If the user pastes directly into specific inputs (primary URL, backups, keys, etc.), let the browser handle it.
    if (isTextInput && !isMagicIngestion) {
      return;
    }
    
    const text = e.clipboardData.getData('text');
    if (!text) return;

    let parsed = false;

    // 1. Detect JSON
    if (text.trim().startsWith('{') && text.trim().endsWith('}')) {
      try {
        const data = JSON.parse(text);
        if (data.url) updateField('url', data.url);
        if (data.key) updateField('key', data.key);
        if (data.method) updateField('method', data.method);
        if (data.name) updateField('name', data.name);
        if (data.auth_type) updateField('auth_type', data.auth_type);
        if (data.node_type) updateField('node_type', data.node_type);
        parsed = true;
      } catch (err) {
        console.warn('[NodeModal] Failed to parse pasted JSON:', err);
      }
    }

    // 2. Universal Regex Extraction (for cURL, Node.js, Python, C#, raw URLs)
    if (!parsed) {
      // Extract URL
      const urlMatch = text.match(/https?:\/\/[^\s'"]+/);
      if (urlMatch) {
        let extractedUrl = urlMatch[0];
        // Strip trailing punctuation often found in code
        extractedUrl = extractedUrl.replace(/[,;)}]+$/, '');
        if (target.id !== 'url-input') updateField('url', extractedUrl);
        parsed = true;
        
        try {
          const urlObj = new URL(extractedUrl);
          if (!formData.name) {
            setFormData(prev => {
              if (prev.name) return prev;
              return { ...prev, name: urlObj.hostname.split('.')[0].toUpperCase() + ' NODE' };
            });
          }
          
          if (urlObj.searchParams.has('key') || urlObj.searchParams.has('apikey') || urlObj.searchParams.has('api_key')) {
             updateField('node_type', 'key');
             updateField('auth_type', 'none');
             const keyParam = urlObj.searchParams.has('apikey') ? 'apikey' : urlObj.searchParams.has('api_key') ? 'api_key' : 'key';
             updateField('key_param', keyParam);
             updateField('key', urlObj.searchParams.get(keyParam) || '');
          }
        } catch(err) {}
      }

      // Extract Method — use strict patterns to avoid incidental matches
      if (/^\s*POST\b/im.test(text) || /\bmethod\s*:\s*['"]POST['"]/i.test(text)) {
        updateField('method', 'POST');
      } else if (/^\s*GET\b/im.test(text) || /\bmethod\s*:\s*['"]GET['"]/i.test(text)) {
        updateField('method', 'GET');
      }

      // Extract Auth Key
      const bearerMatch = text.match(/Bearer\s+([A-Za-z0-9-_=\.]+)/i);
      if (bearerMatch) {
        updateField('auth_type', 'bearer');
        updateField('key', bearerMatch[1]);
        parsed = true;
      } else {
        const xApiKeyMatch = text.match(/x-api-key['"\s:]+([A-Za-z0-9-_=\.]+)/i);
        if (xApiKeyMatch) {
          updateField('auth_type', 'x-api-key');
          updateField('key', xApiKeyMatch[1]);
          parsed = true;
        } else {
          const apiKeyMatch = text.match(/apikey['"\s:]+([A-Za-z0-9-_=\.]+)/i);
          if (apiKeyMatch) {
            updateField('auth_type', 'apikey');
            updateField('key', apiKeyMatch[1]);
            parsed = true;
          }
        }
      }
    }

    if (parsed && !isTextInput) {
      e.preventDefault();
    }

    if (parsed) {
       // toast.success("Intelligence Ingestion: API Parsed"); // Optionally notify
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setFormData({ ...DEFAULT_NODE_FORM, ...initialData });
      } else {
        setFormData(DEFAULT_NODE_FORM);
      }
      setError(null);
      setTesting(false);
      setTestInput('');
      setTestResult(null);
      fetchDatabaseData();
    }
    // Explicitly removed initialData from dependencies to prevent overwriting unsaved changes if the parent re-renders
  }, [isOpen]);

  const updateField = (field: keyof NodeConfig, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (error) setError(null);
  };

  const handleAddBackupConfig = () => {
    setFormData(prev => {
      const currentBackups = Array.isArray(prev.backups) ? [...prev.backups] : [];
      return {
        ...prev,
        backups: [...currentBackups, { key: "", url: "" }]
      };
    });
  };

  const handleRemoveBackupConfig = (index: number) => {
    setFormData(prev => {
      const currentBackups = Array.isArray(prev.backups) ? [...prev.backups] : [];
      currentBackups.splice(index, 1);
      return {
        ...prev,
        backups: currentBackups
      };
    });
  };

  const handleUpdateBackupConfig = (index: number, field: 'key' | 'url', value: string) => {
    setFormData(prev => {
      const currentBackups = Array.isArray(prev.backups) ? [...prev.backups] : [];
      if (currentBackups[index]) {
        currentBackups[index] = { ...currentBackups[index], [field]: value };
      }
      return {
        ...prev,
        backups: currentBackups
      };
    });
  };

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleEscape);
    }
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { credit_cost: _, ...payload } = formData;
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      console.error(err);
      if (err instanceof Error) {
        setError(err.message);
      } else if (typeof err === 'object' && err !== null && 'message' in err) {
        setError(String((err as any).message));
      } else {
        setError(String(err));
      }
    } finally {
      setSaving(false);
    }
  };
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="nodeModalTitle"
            className="relative w-full max-w-2xl max-h-[90svh] flex flex-col bg-[#0b0b0f] border border-white/10 rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-white/5 flex-shrink-0 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20">
                  <Zap className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 id="nodeModalTitle" className="text-base sm:text-lg font-bold text-white tracking-tight">
                    Add API Node
                  </h2>
                  <p className="text-[11px] text-muted-foreground opacity-70">
                    Define the primary API and optional backup, then assign it to a module.
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-white transition-all"
                aria-label="Close"
                type="button"
              >
                <X size={18} />
              </button>
            </div>

            <form id="node-modal-form" onSubmit={handleSubmit} onPaste={handleGlobalPaste} className="px-5 py-5 sm:px-6 sm:py-6 space-y-5 flex-1 overflow-y-auto no-scrollbar">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-300 text-xs font-semibold">
                  {error}
                </div>
              )}
              
              {/* TABS */}
              <div className="flex bg-black/30 border border-white/10 rounded-xl p-1">
                {['AUTO', 'URL', 'KEY', 'CODE'].map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`flex-1 py-2 text-[11px] font-semibold rounded-lg transition-all ${
                      activeTab === tab 
                        ? 'bg-white/10 text-white ring-1 ring-white/10' 
                        : 'text-white/60 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* MAGIC INGESTION AREA */}
              <div className="space-y-2">
                <label className="text-[12px] font-semibold text-white/80 ml-1">Paste URL / API key / code</label>
                <textarea 
                  id="magic-ingestion-input"
                  className="w-full h-24 bg-[#0a0a0a] border border-white/10 rounded-xl p-3 text-[12px] font-mono text-white placeholder:text-white/25 focus:ring-1 focus:ring-primary/40 focus:border-primary/40 transition-all outline-none resize-none"
                  placeholder="Paste here…"
                  value={matrixIngestionVector}
                  onChange={e => setMatrixIngestionVector(e.target.value)}
                  onPaste={(e) => {
                    // Flash primary color to indicate successful paste handling
                    const target = e.target as HTMLTextAreaElement;
                    target.style.borderColor = 'rgba(168,240,198,0.8)';
                    setTimeout(() => target.style.borderColor = '', 500);
                  }}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Category / Module</label>
                  <select 
                    value={formData.module} 
                    onChange={e => {
                      updateField('module', e.target.value);
                      updateField('action', '');
                    }}
                    className="w-full bg-[#0a0a0a] border border-white/5 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
                    required
                  >
                    <option value="" className="bg-[#0d0d12]">SELECT MODULE</option>
                    {dbModules.map(m => (
                      <option key={m.id} value={m.label?.toUpperCase?.() || ''} className="bg-[#0d0d12]">{m.label?.toUpperCase?.() || 'UNKNOWN'}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Specific Action (Sub-Module)</label>
                  <select 
                    value={formData.action} 
                    onChange={e => updateField('action', e.target.value)}
                    className="w-full bg-[#0a0a0a] border border-white/5 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
                    required
                    disabled={!formData.module}
                  >
                    <option value="" className="bg-[#0d0d12]">SELECT SUB-MODULE</option>
                    {dbSubModules
                      .filter(sm => {
                         if (!formData.module) return true;
                         const parentMod = dbModules.find(m => m.label?.toUpperCase?.() === formData.module);
                         if (!parentMod) return false;
                         return sm.module_id === parentMod.id;
                      })
                      .map(sm => (
                      <option key={sm.id} value={sm.name?.toUpperCase?.() || ''} className="bg-[#0d0d12]">{sm.name || 'Unnamed'}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* IDENTITY & ACCESS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-white/5">
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1 flex items-center gap-1">Identity Tag (Neural) <span className="text-primary">*</span></label>
                  <Input 
                    value={formData.name} 
                    onChange={e => updateField('name', e.target.value)}
                    className="bg-[#0a0a0a] border-white/5 h-11 text-xs rounded-xl focus:ring-1 focus:ring-primary/50 transition-all" 
                    placeholder="e.g. OSINT CORE 01" 
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1 flex items-center gap-1">Universal Access Key <span className="text-primary">*</span></label>
                  <div className="relative">
                    <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                    <Input 
                      type="password"
                      value={formData.key} 
                      onChange={e => updateField('key', e.target.value)}
                      className="bg-[#0a0a0a] border-white/5 h-11 pl-12 text-xs rounded-xl focus:ring-1 focus:ring-info/50 transition-all" 
                      placeholder="PASTE_KEY_HERE" 
                    />
                  </div>
                </div>
              </div>

              {/* PROTOCOL CONFIGURATION */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-white/5">
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">API Endpoint (Target URL)</label>
                  <div className="relative">
                    <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                    <Input 
                      id="url-input"
                      value={formData.url} 
                      onChange={e => updateField('url', e.target.value)}
                      className="bg-[#0a0a0a] border-white/5 h-11 pl-12 text-xs rounded-xl focus:ring-1 focus:ring-primary/50 transition-all text-primary" 
                      placeholder="https://api.domain.com/v1/{input}" 
                      required
                    />
                  </div>
                  <p className="text-[8px] text-muted-foreground uppercase font-bold tracking-widest opacity-40 ml-1 mt-1">PRO TIP: USE {`{input}`} AS A PLACEHOLDER FOR THE SEARCH TERM.</p>
                </div>
                
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Authentication Mode</label>
                  <select 
                    value={formData.auth_type}
                    onChange={e => updateField('auth_type', e.target.value)}
                    className="w-full bg-[#0a0a0a] border border-white/5 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
                  >
                    <option value="bearer">Bearer Token</option>
                    <option value="apikey">API Key Header</option>
                    <option value="x-api-key">X-API-Key Header</option>
                    <option value="none">No Authentication</option>
                  </select>
                </div>
              </div>

              {/* ADVANCED */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Transfer Protocol</label>
                  <select 
                    value={formData.method}
                    onChange={e => updateField('method', e.target.value)}
                    className="w-full bg-[#0a0a0a] border border-white/5 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
                  >
                    <option value="GET">GET Request</option>
                    <option value="POST">POST Request</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Node Architecture</label>
                  <select 
                    value={formData.node_type}
                    onChange={e => updateField('node_type', e.target.value)}
                    className="w-full bg-[#0a0a0a] border border-white/5 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
                  >
                    <option value="proxy">Standard Proxy</option>
                    <option value="key">Legacy (Key Append)</option>
                  </select>
                </div>
                <p className="text-[9px] text-muted-foreground uppercase tracking-widest col-span-2">
                  Query credits are defined per sub-module in Intelligence Architecture. Node-level credit cost is deprecated and no longer editable.
                </p>
              </div>

              {/* BACKUP VECTORS & MULTI-KEY FAILOVER */}
              <div className="mt-2 space-y-4 border-t border-white/5 pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-widest text-white/50 flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 text-primary" />
                    Failover Backup Keys & Endpoints
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddBackupConfig}
                    className="h-7 px-3 bg-primary/10 border-primary/20 text-primary hover:bg-primary/20 text-[9px] font-black uppercase tracking-wider rounded-lg flex items-center gap-1.5"
                  >
                    <Plus size={10} /> Add Backup Vector
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
                  Define fallback API configurations. If the primary endpoint fails, is rate-limited, or returns no data, the system will seamlessly roll over to these backups sequentially.
                </p>

                {/* Legacy / Primary Backup */}
                <div className="p-4 bg-white/[0.01] border border-white/5 rounded-2xl space-y-3 relative group/backup">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-black text-primary/70 uppercase tracking-widest">Backup Vector #1 (Legacy Field)</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground ml-0.5">Backup Endpoint URL</label>
                      <div className="relative">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/20" />
                        <Input
                          id="backup-url-input-1"
                          value={formData.backup_url || ""}
                          onChange={e => updateField('backup_url', e.target.value)}
                          className="bg-[#0a0a0a] border-white/5 h-9 pl-9 text-xs rounded-xl focus:ring-1 focus:ring-primary/40"
                          placeholder="Optional fallback URL"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground ml-0.5">Backup Secret Key</label>
                      <div className="relative">
                        <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/20" />
                        <Input
                          type="password"
                          value={formData.backup_key || ""}
                          onChange={e => updateField('backup_key', e.target.value)}
                          className="bg-[#0a0a0a] border-white/5 h-9 pl-9 text-xs rounded-xl focus:ring-1 focus:ring-primary/40"
                          placeholder="Optional backup secret"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional Backups in backups array */}
                {Array.isArray(formData.backups) && formData.backups.map((backup, index) => (
                  <div key={index} className="p-4 bg-white/[0.01] border border-white/5 rounded-2xl space-y-3 relative group/backup">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-black text-primary/70 uppercase tracking-widest">Backup Vector #{index + 2}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBackupConfig(index)}
                        className="p-1 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-all"
                        title="Remove Backup Vector"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground ml-0.5">Backup Endpoint URL</label>
                        <div className="relative">
                          <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/20" />
                          <Input
                            id={`backup-url-input-${index + 2}`}
                            value={backup.url || ""}
                            onChange={e => handleUpdateBackupConfig(index, 'url', e.target.value)}
                            className="bg-[#0a0a0a] border-white/5 h-9 pl-9 text-xs rounded-xl focus:ring-1 focus:ring-primary/40"
                            placeholder="Optional fallback URL"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground ml-0.5">Backup Secret Key</label>
                        <div className="relative">
                          <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/20" />
                          <Input
                            type="password"
                            value={backup.key || ""}
                            onChange={e => handleUpdateBackupConfig(index, 'key', e.target.value)}
                            className="bg-[#0a0a0a] border-white/5 h-9 pl-9 text-xs rounded-xl focus:ring-1 focus:ring-primary/40"
                            placeholder="Backup secret key"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {/* Live Test Results Panel */}
                {testResult && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mt-6 p-4 rounded-xl border text-xs font-mono space-y-2 transition-all ${
                      testResult.success 
                        ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-400' 
                        : 'bg-rose-500/5 border-rose-500/20 text-rose-400'
                    }`}
                  >
                    <div className="flex items-center justify-between font-black uppercase tracking-wider text-[10px]">
                      <span className="flex items-center gap-1.5">
                        {testResult.success ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            Vector Probe Succeeded
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                            Vector Probe Failed
                          </>
                        )}
                      </span>
                      {testResult.latency !== undefined && (
                        <span className="opacity-60">{testResult.latency}ms Latency</span>
                      )}
                    </div>
                    {testResult.success ? (
                      <div className="space-y-1">
                        <p className="text-[9px] opacity-60">Resolved Payload Preview:</p>
                        <pre className="bg-[#050508]/80 p-3 rounded-lg border border-white/5 overflow-x-auto text-[10px] text-white/90 max-h-40 scrollbar-thin">
                          {JSON.stringify(testResult.data, null, 2)}
                        </pre>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="text-[9px] opacity-60">Handshake Error Details:</p>
                        <p className="bg-[#050508]/80 p-3 rounded-lg border border-white/5 text-[10px] text-rose-400/90 font-bold">
                          {testResult.error}
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}
              </div>
            </form>

            <div className="p-6 border-t border-white/5 bg-[#0d0d12] flex flex-col md:flex-row items-center gap-4 flex-shrink-0">
              <div className="w-full md:flex-1 flex items-center gap-2 bg-[#050508] border border-white/5 rounded-xl px-3 h-12">
                <Input 
                  type="text" 
                  value={testInput}
                  onChange={e => setTestInput(e.target.value)}
                  placeholder="Test target (e.g. 9848394603)"
                  className="bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 text-xs text-white placeholder-white/20 w-full h-full pl-0"
                />
                <Button 
                  type="button"
                  onClick={handleTestVector}
                  disabled={testing}
                  className="bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 rounded-lg px-4 h-8 text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 flex-shrink-0"
                >
                  {testing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Test Node
                    </>
                  )}
                </Button>
              </div>
              <Button 
                form="node-modal-form"
                type="submit"
                disabled={saving}
                className="w-full md:w-auto md:flex-1 bg-primary text-black hover:bg-primary/90 rounded-xl h-12 text-[10px] font-black uppercase tracking-[0.2em] shadow-[0_0_20px_rgba(168,240,198,0.2)] transition-all"
              >
                {saving ? (
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 animate-spin" />
                    Synchronizing...
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4" />
                    Establish Vector
                  </div>
                )}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
