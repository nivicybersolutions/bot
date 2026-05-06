import { useState, useEffect } from "react";
import { X, Save, Globe, Key, Database, Zap } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";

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
  credit_cost: number;
  key_param: string;
  input_param: string;
  headers?: Record<string, string>;
  body_template?: string;
  base_url?: string;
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
  credit_cost: 5,
  key_param: "key",
  input_param: "term"
};

export const NodeModal = ({ isOpen, onClose, onSave, initialData }: NodeModalProps) => {
  const [formData, setFormData] = useState<NodeConfig>(DEFAULT_NODE_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  interface DbModule { id: string | number; label: string; [key: string]: unknown; }
  interface DbSubModule { id: string | number; label?: string; name?: string; module_id: string | number; [key: string]: unknown; }

  const [dbModules, setDbModules] = useState<DbModule[]>([]);
  const [dbSubModules, setDbSubModules] = useState<DbSubModule[]>([]);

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
    // Only intercept if we are pasting into the container or general inputs, not if we are actively typing a name
    const target = e.target as HTMLElement;
    const isTextInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    
    const text = e.clipboardData.getData('text');
    if (!text) return;

    let parsed = false;

    // Detect cURL
    if (text.trim().startsWith('curl')) {
      if (!isTextInput) e.preventDefault();
      parsed = true;
      const methodMatch = text.match(/-X\s+([A-Z]+)/);
      if (methodMatch) updateField('method', methodMatch[1]);
      
      const urlMatch = text.match(/curl\s+(?:-X\s+[A-Z]+\s+)?['"]?(https?:\/\/[^\s'"]+)/);
      if (urlMatch) {
         updateField('url', urlMatch[1]);
         try {
           const urlObj = new URL(urlMatch[1]);
           if (!formData.name) updateField('name', urlObj.hostname.split('.')[0].toUpperCase() + ' API');
         } catch(err) {}
      }

      const headerMatches = [...text.matchAll(/-H\s+['"]([^'"]+)['"]/g)];
      headerMatches.forEach(m => {
        const header = m[1];
        if (header.toLowerCase().includes('authorization: bearer')) {
          updateField('auth_type', 'bearer');
          updateField('key', header.split(/Bearer /i)[1]);
        } else if (header.toLowerCase().includes('x-api-key')) {
          updateField('auth_type', 'x-api-key');
          updateField('key', header.split(':')[1].trim());
        } else if (header.toLowerCase().includes('apikey')) {
          updateField('auth_type', 'apikey');
          updateField('key', header.split(':')[1].trim());
        }
      });
      // Do not auto-assign module/submodule
    } else if (text.trim().startsWith('http')) {
      // Basic URL detect
      parsed = true;
      if (target.id !== 'url-input') updateField('url', text.trim());
      try {
         const urlObj = new URL(text.trim());
         if (!formData.name) updateField('name', urlObj.hostname.split('.')[0].toUpperCase() + ' NODE');
         if (urlObj.searchParams.has('key') || urlObj.searchParams.has('apikey') || urlObj.searchParams.has('api_key')) {
            updateField('node_type', 'key');
            updateField('auth_type', 'none');
            const keyParam = urlObj.searchParams.has('apikey') ? 'apikey' : urlObj.searchParams.has('api_key') ? 'api_key' : 'key';
            updateField('key_param', keyParam);
            updateField('key', urlObj.searchParams.get(keyParam) || '');
         }
      } catch(err) {}
    } else if (text.trim().startsWith('{') && text.trim().endsWith('}')) {
      // JSON config detect
      try {
        const data = JSON.parse(text);
        if (data.url) updateField('url', data.url);
        if (data.key) updateField('key', data.key);
        if (data.method) updateField('method', data.method);
        if (data.name) updateField('name', data.name);
        if (data.auth_type) updateField('auth_type', data.auth_type);
        if (data.node_type) updateField('node_type', data.node_type);
        if (data.credit_cost) updateField('credit_cost', data.credit_cost);
        parsed = true;
      } catch (err) {}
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
      fetchDatabaseData();
    }
    // Explicitly removed initialData from dependencies to prevent overwriting unsaved changes if the parent re-renders
  }, [isOpen]);

  const updateField = (field: keyof NodeConfig, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (error) setError(null);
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
      await onSave(formData);
      onClose();
    } catch (err: unknown) {
      console.error(err);
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(String(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="nodeModalTitle"
            className="relative w-full max-w-2xl bg-[#0d0d12] border border-white/10 rounded-[2.5rem] shadow-2xl overflow-hidden"
          >
            <div className="p-8 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20">
                  <Zap className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h2 id="nodeModalTitle" className="text-xl font-black text-white uppercase tracking-tight">
                    {initialData ? 'Synchronize Vector' : 'Establish New Handshake'}
                  </h2>
                  <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.3em] opacity-40">Intelligence Node Configuration</p>
                </div>
              </div>
              <button onClick={onClose} className="p-3 rounded-xl hover:bg-white/5 text-muted-foreground hover:text-white transition-all">
                <X size={20} />
              </button>
            </div>

            <form id="node-modal-form" onSubmit={handleSubmit} onPaste={handleGlobalPaste} className="p-8 space-y-8 max-h-[75vh] overflow-y-auto no-scrollbar">
              {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold uppercase tracking-widest animate-in fade-in slide-in-from-top-1">
                  Handshake Failed: {error}
                </div>
              )}
              {/* SECTION 1: IDENTITY */}
              <div className="space-y-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-1.5 h-4 bg-primary rounded-full" />
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/90">Identity Vector</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Node Display Name</label>
                    <Input 
                      value={formData.name} 
                      onChange={e => updateField('name', e.target.value)}
                      className="bg-white/[0.03] border-white/10 h-11 text-xs rounded-xl focus:ring-1 focus:ring-primary/50 transition-all" 
                      placeholder="e.g. OSINT CORE 01" 
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Category / Module</label>
                    <select 
                      value={formData.module} 
                      onChange={e => {
                        updateField('module', e.target.value);
                        updateField('action', ''); // Reset action when module changes
                      }}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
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
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-primary/50 transition-all"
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
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Credit Cost (Per Request)</label>
                    <Input 
                      type="number"
                      value={formData.credit_cost} 
                      onChange={e => {
                        const val = parseInt(e.target.value, 10);
                        updateField('credit_cost', isNaN(val) ? 0 : val);
                      }}
                      className="bg-white/[0.03] border-white/10 h-11 text-xs rounded-xl focus:ring-1 focus:ring-primary/50 transition-all text-primary font-bold" 
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: PROTOCOL */}
              <div className="space-y-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-1.5 h-4 bg-info rounded-full" />
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/90">Technical Protocol</h3>
                </div>
                
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">API Endpoint (Target URL)</label>
                  <div className="relative">
                    <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                    <Input 
                      id="url-input"
                      value={formData.url} 
                      onChange={e => updateField('url', e.target.value)}
                      className="bg-white/[0.03] border-white/10 h-12 pl-12 text-xs rounded-xl focus:ring-1 focus:ring-info/50 transition-all" 
                      placeholder="https://api.domain.com/v1/{input}" 
                      required
                    />
                  </div>
                  <p className="text-[8px] text-muted-foreground uppercase font-bold tracking-widest opacity-40 ml-1 mt-1">PRO TIP: USE {`{INPUT}`} AS A PLACEHOLDER FOR THE SEARCH TERM.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Secret Access Key</label>
                    <div className="relative">
                      <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                      <Input 
                        type="password"
                        value={formData.key} 
                        onChange={e => updateField('key', e.target.value)}
                        className="bg-white/[0.03] border-white/10 h-11 pl-12 text-xs rounded-xl focus:ring-1 focus:ring-info/50 transition-all" 
                        placeholder="PASTE_KEY_HERE" 
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Authentication Mode</label>
                    <select 
                      value={formData.auth_type}
                      onChange={e => updateField('auth_type', e.target.value)}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-info/50 transition-all"
                    >
                      <option value="bearer">Bearer Token</option>
                      <option value="apikey">API Key Header</option>
                      <option value="x-api-key">X-API-Key Header</option>
                      <option value="none">No Authentication</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Node Architecture</label>
                    <select 
                      value={formData.node_type}
                      onChange={e => updateField('node_type', e.target.value)}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-info/50 transition-all"
                    >
                      <option value="proxy">Standard (Recommended)</option>
                      <option value="key">Legacy (Key Param Append)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Transfer Protocol</label>
                    <select 
                      value={formData.method}
                      onChange={e => updateField('method', e.target.value)}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl h-11 px-4 text-xs text-white uppercase font-black outline-none focus:ring-1 focus:ring-info/50 transition-all"
                    >
                      <option value="GET">GET Request</option>
                      <option value="POST">POST Request</option>
                    </select>
                  </div>
                </div>

                {formData.node_type === 'key' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-4 rounded-2xl bg-white/[0.02] border border-white/5 animate-in fade-in slide-in-from-top-2">
                    <div className="space-y-2">
                      <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Key Parameter Name</label>
                      <Input 
                        value={formData.key_param} 
                        onChange={e => updateField('key_param', e.target.value)}
                        className="bg-black/20 border-white/10 h-10 text-xs rounded-lg" 
                        placeholder="e.g. apikey" 
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-black uppercase tracking-widest text-white/40 ml-1">Search Parameter Name</label>
                      <Input 
                        value={formData.input_param} 
                        onChange={e => updateField('input_param', e.target.value)}
                        className="bg-black/20 border-white/10 h-10 text-xs rounded-lg" 
                        placeholder="e.g. mobile" 
                      />
                    </div>
                  </div>
                )}
              </div>
            </form>

            <div className="p-8 border-t border-white/5 bg-white/[0.02] flex items-center justify-end gap-4">
              <Button variant="ghost" onClick={onClose} className="rounded-2xl px-8 h-12 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-white/5">
                Abort
              </Button>
              <Button 
                form="node-modal-form"
                type="submit"
                disabled={saving}
                className="bg-primary text-black rounded-2xl px-10 h-12 text-[10px] font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20"
              >
                {saving ? (
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 animate-spin" />
                    Synchronizing...
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Save className="w-4 h-4" />
                    Establish Link
                  </div>
                )}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
