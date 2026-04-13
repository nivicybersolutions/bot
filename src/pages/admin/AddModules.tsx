import { useState, useEffect } from "react";
import { Plus, Trash2, Save, Cpu, Layers, Layout, ChevronRight, Search, Type, Palette, Globe, Shield, Box, Smartphone, Hash, Database, Zap, ArrowLeft, Loader2, Mail, Phone, Car, Building2, Wrench } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";

// Predefined Icon List
const PREDEFINED_ICONS = [
  { name: 'Phone', Icon: Phone },
  { name: 'Mail', Icon: Mail },
  { name: 'Car', Icon: Car },
  { name: 'Building2', Icon: Building2 },
  { name: 'Cpu', Icon: Cpu },
  { name: 'Shield', Icon: Shield },
  { name: 'Globe', Icon: Globe },
  { name: 'Database', Icon: Database },
  { name: 'Smartphone', Icon: Smartphone },
  { name: 'Layers', Icon: Layers },
  { name: 'Layout', Icon: Layout },
  { name: 'Wrench', Icon: Wrench },
  { name: 'Zap', Icon: Zap },
  { name: 'Hash', Icon: Hash },
];

const COLORS = [
  { name: 'Mint (Primary)', class: 'text-primary', bg: 'bg-primary/10' },
  { name: 'Blue (Info)', class: 'text-info', bg: 'bg-info/10' },
  { name: 'Red (Destructive)', class: 'text-destructive', bg: 'bg-destructive/10' },
  { name: 'Green (Success)', class: 'text-success', bg: 'bg-success/10' },
  { name: 'Yellow (Warning)', class: 'text-warning', bg: 'bg-warning/10' },
  { name: 'Purple', class: 'text-purple-400', bg: 'bg-purple-400/10' },
  { name: 'Zinc (Neutral)', class: 'text-muted-foreground', bg: 'bg-secondary' },
];

interface Module {
  id: string;
  label: string;
  icon_name: string;
  path: string;
  color: string;
  bg_color: string;
  min_level: number;
  sort_order: number;
}

interface SubModule {
  id: string;
  module_id: string;
  name: string;
  cost: number;
  avg_time: string;
  access_key: string;
  path?: string;
  sort_order: number;
}

const AddModules = () => {
  const navigate = useNavigate();
  const [modules, setModules] = useState<Module[]>([]);
  const [subModules, setSubModules] = useState<SubModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Form State for Parent Module
  const [showAddModule, setShowAddModule] = useState(false);
  const [newModule, setNewModule] = useState<Partial<Module>>({
    label: "",
    icon_name: "Cpu",
    path: "/custom-intel",
    color: "text-primary",
    bg_color: "bg-primary/10",
    min_level: 1,
    sort_order: 0
  });

  // Form State for Sub Module
  const [showAddSub, setShowAddSub] = useState<string | null>(null);
  const [newSub, setNewSub] = useState<Partial<SubModule>>({
    name: "",
    cost: 5,
    avg_time: "1.5s",
    access_key: "",
    sort_order: 0
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: mData } = await supabase.from('modules').select('*').order('sort_order');
      const { data: sData } = await supabase.from('sub_modules').select('*').order('sort_order');
      if (mData) setModules(mData);
      if (sData) setSubModules(sData);
    } catch (err) {
      toast.error("Cloud Handshake Failed: Modules table not found. Please run the SQL migration provided.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddModule = async () => {
    if (!newModule.label) return toast.error("Label Required");
    setSaving(true);
    const id = newModule.label.toLowerCase().replace(/\s+/g, '-');
    try {
      const { error } = await supabase.from('modules').insert({
        ...newModule,
        id,
        sort_order: modules.length
      });
      if (error) throw error;
      toast.success(`Module '${newModule.label}' Synchronized`);
      setShowAddModule(false);
      fetchData();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSub = async (moduleId: string) => {
    if (!newSub.name) return toast.error("Name Required");
    setSaving(true);
    const id = `${moduleId}_${newSub.name.toLowerCase().replace(/\s+/g, '-')}`;
    try {
      const { error } = await supabase.from('sub_modules').insert({
        ...newSub,
        id,
        module_id: moduleId,
        access_key: newSub.access_key || id,
        sort_order: subModules.filter(s => s.module_id === moduleId).length
      });
      if (error) throw error;
      toast.success(`Sub-module '${newSub.name}' Established`);
      setShowAddSub(null);
      fetchData();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSub = async (id: string) => {
    if (!confirm("De-register this sub-module vector?")) return;
    try {
      await supabase.from('sub_modules').delete().eq('id', id);
      toast.success("Sub-module Terminated");
      fetchData();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleDeleteModule = async (id: string) => {
    if (!confirm("De-register this parent module? ALL sub-modules will be lost.")) return;
    try {
      await supabase.from('modules').delete().eq('id', id);
      toast.success("Parent Module Terminated");
      fetchData();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in relative z-10 font-mono">
      <div className="flex items-center justify-between mb-8">
         <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate('/admin')} 
              className="w-12 h-12 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center border border-white/10 transition-all text-muted-foreground hover:text-white"
            >
                <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-12 h-12 rounded-2xl bg-info/10 flex items-center justify-center border border-info/20 shadow-[0_0_20px_rgba(var(--info),0.1)]">
                <Layers className="w-6 h-6 text-info" />
            </div>
            <div>
               <h1 className="text-xl font-black text-foreground uppercase tracking-tight">Intelligence Architecture</h1>
               <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-[0.3em] mt-1 opacity-50">Node & Module Registry</p>
            </div>
         </div>
          <button 
            disabled={saving || loading}
            onClick={() => setShowAddModule(true)}
            className="px-8 py-3 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-[0.2em] hover:opacity-90 transition-all flex items-center gap-2 shadow-lg shadow-primary/20"
          >
            <Plus className="w-4 h-4" />
            Add Parent Module
          </button>
      </div>

      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center gap-4 text-muted-foreground uppercase tracking-widest text-[10px] font-bold">
           <Loader2 className="w-8 h-8 animate-spin text-primary" />
           Syncing Architecture...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
           <AnimatePresence>
             {showAddModule && (
               <motion.div 
                 initial={{ opacity: 0, y: -20 }}
                 animate={{ opacity: 1, y: 0 }}
                 exit={{ opacity: 0, y: -20 }}
                 className="glass-panel-subtle p-8 border border-primary/20 bg-primary/5 rounded-[2.5rem]"
               >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-2">
                       <label className="text-[9px] font-black uppercase tracking-widest text-primary/60">Module Label</label>
                       <Input 
                         value={newModule.label} 
                         onChange={e => setNewModule({...newModule, label: e.target.value})}
                         className="bg-black/40 border-primary/20 text-white" 
                         placeholder="e.g. Dark Web Intel" 
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black uppercase tracking-widest text-primary/60">Icon Vector</label>
                       <div className="flex gap-2">
                          <select 
                            value={newModule.icon_name}
                            onChange={e => setNewModule({...newModule, icon_name: e.target.value})}
                            className="flex-1 bg-black/40 border border-primary/20 rounded-xl px-4 py-2 text-[10px] text-white uppercase font-bold outline-none"
                          >
                             {PREDEFINED_ICONS.map(i => <option key={i.name} value={i.name}>{i.name}</option>)}
                             <option value="custom">Custom...</option>
                          </select>
                          {newModule.icon_name === 'custom' && (
                             <Input 
                               placeholder="Lucide Name" 
                               className="w-32 bg-black/40 border-primary/20 text-white h-full"
                               onChange={e => setNewModule({...newModule, icon_name: e.target.value})}
                             />
                          )}
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black uppercase tracking-widest text-primary/60">Color Matrix</label>
                       <select 
                         value={newModule.color}
                         onChange={e => {
                           const c = COLORS.find(cl => cl.class === e.target.value);
                           setNewModule({...newModule, color: e.target.value, bg_color: c?.bg});
                         }}
                         className="w-full bg-black/40 border border-primary/20 rounded-xl px-4 py-2 text-[10px] text-white uppercase font-bold outline-none"
                       >
                          {COLORS.map(c => <option key={c.class} value={c.class}>{c.name}</option>)}
                       </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 mt-6">
                     <Button variant="ghost" onClick={() => setShowAddModule(false)} className="uppercase tracking-widest text-[9px]">Abort</Button>
                     <Button onClick={handleAddModule} disabled={saving} className="bg-primary text-black uppercase tracking-widest text-[9px] px-8">Establish Pulse</Button>
                  </div>
               </motion.div>
             )}
           </AnimatePresence>

           {modules.map(mod => (
              <div key={mod.id} className="glass-panel-subtle rounded-[2.5rem] overflow-hidden border border-white/5 bg-card/5">
                 <div className="p-6 border-b border-white/5 flex items-center justify-between group">
                    <div className="flex items-center gap-5">
                       <div className={`w-12 h-12 rounded-2xl ${mod.bg_color} flex items-center justify-center border border-white/5`}>
                          <Layout className={`w-5 h-5 ${mod.color}`} />
                       </div>
                       <div>
                          <h4 className="text-[12px] font-black tracking-[0.2em] text-foreground uppercase">{mod.label}</h4>
                          <p className="text-[9px] text-muted-foreground font-bold tracking-widest uppercase opacity-50 mt-1">{mod.path}</p>
                       </div>
                    </div>
                    <div className="flex items-center gap-3">
                       <Button 
                         onClick={() => setShowAddSub(mod.id)} 
                         variant="ghost" 
                         size="sm" 
                         className="text-primary hover:text-primary hover:bg-primary/10 text-[9px] uppercase font-black tracking-widest px-4"
                       >
                          <Plus className="w-3.5 h-3.5 mr-2" />
                          Add Sub-Module
                       </Button>
                       <button 
                         onClick={() => handleDeleteModule(mod.id)}
                         className="p-3 rounded-xl hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all"
                       >
                          <Trash2 className="w-4 h-4" />
                       </button>
                    </div>
                 </div>

                  <div className="p-6 bg-black/20">
                    <div className="space-y-3">
                       {/* RELOCATED ADD FORM TO TOP FOR BETTER UX */}
                       <AnimatePresence>
                        {showAddSub === mod.id && (
                            <motion.div 
                              initial={{ opacity: 0, height: 0 }} 
                              animate={{ opacity: 1, height: 'auto' }} 
                              exit={{ opacity: 0, height: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="p-6 rounded-2xl border border-info/20 bg-info/5 mb-6">
                                <div className="flex items-center gap-2 mb-4">
                                   <Zap size={14} className="text-info" />
                                   <span className="text-[10px] font-black uppercase tracking-widest text-info">Establish New Vector</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                  <div className="col-span-2 space-y-1.5">
                                      <label className="text-[8px] font-black uppercase tracking-widest text-info/60">Sub-Module Name</label>
                                      <Input 
                                        value={newSub.name} 
                                        onChange={e => setNewSub({...newSub, name: e.target.value})}
                                        className="bg-black/60 border-info/20 h-9 text-xs" 
                                        placeholder="e.g. Identity Scan"
                                      />
                                  </div>
                                  <div className="space-y-1.5">
                                      <label className="text-[8px] font-black uppercase tracking-widest text-info/60">Credits Cost</label>
                                      <Input 
                                        type="number"
                                        value={newSub.cost} 
                                        onChange={e => setNewSub({...newSub, cost: parseInt(e.target.value)})}
                                        className="bg-black/60 border-info/20 h-9 text-xs" 
                                      />
                                  </div>
                                  <div className="flex items-end h-full">
                                      <Button onClick={() => handleAddSub(mod.id)} className="w-full bg-info text-white h-9 uppercase text-[9px] font-black tracking-widest hover:opacity-90">Register Vector</Button>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          )}
                       </AnimatePresence>

                       {subModules.filter(s => s.module_id === mod.id).map(sub => (
                          <div key={sub.id} className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/5 group hover:border-white/10 transition-all">
                             <div className="flex items-center gap-6">
                                <ChevronRight className="w-3 h-3 text-zinc-700" />
                                <div className="flex flex-col gap-1">
                                   <span className="text-[11px] font-black uppercase tracking-widest text-foreground">{sub.name}</span>
                                   <div className="flex items-center gap-4">
                                      <span className="text-[8px] font-bold text-zinc-600 uppercase tracking-tighter italic">Key: {sub.access_key}</span>
                                      <span className="text-[8px] font-black text-primary uppercase tracking-widest">{sub.cost} Credits</span>
                                   </div>
                                </div>
                             </div>
                             <div className="flex items-center gap-2">
                                <button className="p-2 text-zinc-600 hover:text-white transition-colors"><Zap size={13} /></button>
                                <button onClick={() => handleDeleteSub(sub.id)} className="p-2 text-zinc-600 hover:text-destructive transition-colors"><Trash2 size={13} /></button>
                             </div>
                          </div>
                       ))}

                       {subModules.filter(s => s.module_id === mod.id).length === 0 && !showAddSub && (
                          <div className="py-8 flex flex-col items-center justify-center border border-dashed border-white/5 rounded-2xl opacity-20">
                             <Database className="w-8 h-8 mb-2" />
                             <p className="text-[9px] font-black uppercase tracking-widest">No Sub-Modules Injected</p>
                          </div>
                       )}
                    </div>
                 </div>
              </div>
           ))}
        </div>
      )}
    </div>
  );
};

export default AddModules;
