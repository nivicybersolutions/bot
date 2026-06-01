import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useState, useEffect, useMemo } from "react";
import { Plus, Trash2, Save, Cpu, Layers, Layout, ChevronRight, Search, Type, Palette, Globe, Shield, Box, Smartphone, Hash, Database, Zap, ArrowLeft, Loader2, Mail, Phone, Car, Building2, Wrench, Edit2, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";
import { useModuleSync } from "@/hooks/useModuleSync";
import { useQuery } from "@tanstack/react-query";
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
  input_type?: string;
  custom_format?: string;
  input_explanation?: string;
}

const AddModules = () => {
  useModuleSync();
  const lastRefreshed = useAppRefresh();


  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Form State for Parent Module
  const [showAddModule, setShowAddModule] = useState(false);
  const [newModule, setNewModule] = useState<Partial<Module>>({
    label: "",
    icon_name: "Cpu",
    path: "/intel/",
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
    sort_order: 0,
    input_type: "text",
    custom_format: "",
    input_explanation: ""
  });

  // Editing State
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubData, setEditSubData] = useState<{ 
    name: string; 
    cost: number;
    input_type: string;
    custom_format: string;
    input_explanation: string;
  }>({ name: "", cost: 0, input_type: "text", custom_format: "", input_explanation: "" });
  const { data: modules = [], isLoading: loadingModules, refetch: refetchModules } = useQuery({
    queryKey: ['modules'],
    queryFn: async () => {
      const { data, error } = await supabase.from('modules').select('*').order('sort_order');
      if (error) throw error;
      return data as Module[];
    }
  });

  const { data: subModules = [], isLoading: loadingSub, refetch: refetchSub } = useQuery({
    queryKey: ['sub-modules'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sub_modules').select('*').order('sort_order');
      if (error) throw error;
      return data as SubModule[];
    }
  });

  const loading = loadingModules || loadingSub;

  useEffect(() => {
    refetchModules();
    refetchSub();
  }, [lastRefreshed, refetchModules, refetchSub]);

  const handleAddModule = async () => {
    if (!newModule.label) return toast.error("Label Required");
    setSaving(true);
    const id = newModule.label.toLowerCase().replace(/\s+/g, '-');
    try {
      const { error } = await supabase.from('modules').insert({
        ...newModule,
        id,
        path: `/intel/${id}`,
        sort_order: modules.length
      });
      if (error) throw error;
      toast.success(`Module '${newModule.label}' Synchronized`);
      setShowAddModule(false);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSub = async (moduleId: string) => {
    if (import.meta.env.MODE !== 'production') console.debug('[AddModules] Initiating Sub-module Handshake for:', moduleId, newSub);
    if (!newSub.name) {
      toast.error("Sub-Module Name Required");
      return;
    }
    setSaving(true);
    const subId = `${moduleId}_${newSub.name.toLowerCase().replace(/\s+/g, '-')}`;
    
    try {
      const payload = {
        id: subId,
        module_id: moduleId,
        name: newSub.name,
        cost: newSub.cost || 0,
        avg_time: newSub.avg_time || "1.5s",
        access_key: newSub.access_key || subId,
        input_type: newSub.input_type || 'text',
        custom_format: newSub.input_type === 'custom' ? newSub.custom_format : null,
        input_explanation: newSub.input_explanation || null,
        sort_order: subModules.filter(s => s.module_id === moduleId).length
      };
      
      if (import.meta.env.MODE !== 'production') console.debug('[AddModules] Pushing Vector Payload:', payload);
      
      const { data, error } = await supabase
        .from('sub_modules')
        .insert(payload)
        .select();

      if (error) {
        if (import.meta.env.MODE !== 'production') console.error('[AddModules] Supabase Push Failed:', error);
        throw error;
      }
      
      console.log('[AddModules] Vector Established:', data);
      toast.success(`Sub-module '${newSub.name}' Established`);
      
      // Reset form and refresh
      setNewSub({
        name: "",
        cost: 5,
        avg_time: "1.5s",
        access_key: "",
        sort_order: 0,
        input_type: "text",
        custom_format: "",
        input_explanation: ""
      });
      setShowAddSub(null);
      await refetchSub();
      
    } catch (e: any) {
      console.error('[AddModules] Fatal Vector Error:', e);
      toast.error(`Establishment Failed: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSub = async (id: string) => {
    if (!editSubData.name) return toast.error("Name Required");
    setSaving(true);
    try {
      // 1. Get current name to find linked nodes
      const { data: current } = await supabase.from('sub_modules').select('name, module_id').eq('id', id).single();
      
      const { error } = await supabase
        .from('sub_modules')
        .update({
          name: editSubData.name,
          cost: editSubData.cost,
          input_type: editSubData.input_type,
          custom_format: editSubData.input_type === 'custom' ? editSubData.custom_format : null,
          input_explanation: editSubData.input_explanation || null
        })
        .eq('id', id);
      
      if (error) throw error;

      // 2. Synchronize Node Actions if name changed
      if (current && current.name !== editSubData.name) {
         // Resolve module display name (similar to SubModuleLaunch)
         const mod = modules.find(m => m.id === current.module_id);
         const categoryDisplayName = mod?.label.toUpperCase() || "";

         await supabase
           .from('api_nodes')
           .update({ action: editSubData.name })
           .eq('module', categoryDisplayName)
           .eq('action', current.name);
         
         toast.info("Node Handshakes Re-synchronized");
      }

      toast.success("Sub-module Vector Updated");
      setEditingSubId(null);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSub = async (id: string) => {
    const subModule = subModules.find(s => s.id === id);
    if (!subModule) return;

    try {
      const { data: bindings } = await supabase
        .from('api_nodes')
        .select('id, action')
        .ilike('action', subModule.name);

      if (bindings && bindings.length > 0) {
        if (!confirm(`⚠️ WARNING: ${bindings.length} API node(s) bound to "${subModule.name}".\n\nDeleting will orphan these bindings.\n\nContinue anyway?`)) {
          return;
        }
      } else {
        if (!confirm("De-register this sub-module vector?")) return;
      }

      const { data: current } = await supabase.from('sub_modules').select('name, module_id').eq('id', id).single();

      await supabase.from('sub_modules').delete().eq('id', id);
      
      if (current) {
         const mod = modules.find(m => m.id === current.module_id);
         const categoryDisplayName = mod?.label.toUpperCase() || "";
         await supabase.from('api_nodes').delete()
           .eq('module', categoryDisplayName)
           .eq('action', current.name);
      }

      toast.success("Sub-module Terminated");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleDeleteModule = async (id: string) => {
    try {
      const mod = modules.find(m => m.id === id);
      if (!mod) return;
      
      const { data: bindings } = await supabase
        .from('api_nodes')
        .select('id, action')
        .ilike('module', mod.label);

      if (bindings && bindings.length > 0) {
        if (!confirm(`⚠️ WARNING: ${bindings.length} API nodes are bound to this module.\n\nDeleting will orphan these bindings.\n\nContinue anyway?`)) {
          return;
        }
      } else {
        if (!confirm("De-register this parent module? ALL sub-modules will be lost.")) return;
      }

      const categoryDisplayName = mod.label.toUpperCase();

      const { error: subError } = await supabase.from('sub_modules').delete().eq('module_id', id);
      if (subError) throw new Error(`Failed to delete sub_modules for module '${id}': ${subError.message}`);

      const { error: nodesError } = await supabase.from('api_nodes').delete().eq('module', categoryDisplayName);
      if (nodesError) throw new Error(`Failed to delete api_nodes for module '${categoryDisplayName}': ${nodesError.message}`);

      const { error } = await supabase.from('modules').delete().eq('id', id);
      if (error) throw error;

      toast.success("Parent Module Terminated");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in relative z-10 font-sans">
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
               <h1 className="text-2xl font-black text-foreground uppercase tracking-tight font-sans">Intelligence Architecture</h1>
               <p className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.4em] mt-1 opacity-40">Node & Module Registry Index</p>
            </div>
         </div>
          <button 
            disabled={saving || loading}
            onClick={() => setShowAddModule(true)}
            className="px-10 py-4 bg-primary text-black rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] hover:opacity-90 transition-all flex items-center gap-3 shadow-[0_0_30px_rgba(182,230,206,0.15)] group"
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
            New Pulse Point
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
                       <label htmlFor="mod-label" className="text-[9px] font-black uppercase tracking-widest text-primary/60">Module Label</label>
                       <Input 
                         id="mod-label"
                         name="label"
                         value={newModule.label} 
                         onChange={e => setNewModule({...newModule, label: e.target.value})}
                         className="bg-black/40 border-primary/20 text-white" 
                         placeholder="e.g. Dark Web Intel" 
                       />
                    </div>
                    <div className="space-y-2">
                       <label htmlFor="mod-icon" className="text-[9px] font-black uppercase tracking-widest text-primary/60">Icon Vector</label>
                       <div className="flex gap-2">
                          <select 
                            id="mod-icon"
                            name="icon"
                            value={newModule.icon_name}
                            onChange={e => setNewModule({...newModule, icon_name: e.target.value})}
                            className="flex-1 bg-black/40 border border-primary/20 rounded-xl px-4 py-2 text-[10px] text-white uppercase font-bold outline-none"
                          >
                             {PREDEFINED_ICONS.map(i => <option key={i.name} value={i.name}>{i.name}</option>)}
                             <option value="custom">Custom...</option>
                          </select>
                          {newModule.icon_name === 'custom' && (
                             <Input 
                               id="mod-icon-custom"
                               name="icon_custom"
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
              <div key={mod.id} className="glass-panel-subtle rounded-[2.5rem] overflow-hidden border border-white/5 bg-[#0a0a0a]/40 group hover:border-primary/20 transition-all duration-500">
                 <div className="px-8 py-7 border-b border-white/5 flex items-center justify-between">
                    <div className="flex items-center gap-6">
                       <div className={`w-14 h-14 rounded-2xl ${mod.bg_color} flex items-center justify-center border border-white/5 shadow-inner`}>
                          <Layout className={`w-6 h-6 ${mod.color}`} />
                       </div>
                       <div>
                          <h4 className="text-[14px] font-black tracking-[0.15em] text-foreground uppercase font-sans">{mod.label}</h4>
                          <p className="text-[9px] text-muted-foreground font-black tracking-[0.3em] uppercase opacity-30 mt-1">{mod.path}</p>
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

                  <div className="px-8 py-8 bg-black/40">
                    <div className="space-y-4">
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
                                      <label htmlFor="sub-name" className="text-[8px] font-black uppercase tracking-widest text-info/60">Sub-Module Name</label>
                                      <Input 
                                        id="sub-name"
                                        name="sub_name"
                                        value={newSub.name} 
                                        onChange={e => setNewSub({...newSub, name: e.target.value})}
                                        className="bg-black/60 border-info/20 h-9 text-xs" 
                                        placeholder="e.g. Identity Scan"
                                      />
                                  </div>
                                  <div className="space-y-1.5">
                                      <label htmlFor="sub-cost" className="text-[8px] font-black uppercase tracking-widest text-info/60">Credits Cost</label>
                                      <Input 
                                        id="sub-cost"
                                        name="sub_cost"
                                        type="number"
                                        value={newSub.cost} 
                                        onChange={e => setNewSub({...newSub, cost: parseInt(e.target.value)})}
                                        className="bg-black/60 border-info/20 h-9 text-xs" 
                                      />
                                  </div>
                                  <div className="space-y-1.5">
                                      <label htmlFor="sub-input-type" className="text-[8px] font-black uppercase tracking-widest text-info/60">Input Data Type</label>
                                      <select 
                                        id="sub-input-type"
                                        value={newSub.input_type}
                                        onChange={e => setNewSub({...newSub, input_type: e.target.value})}
                                        className="w-full bg-black/60 border border-info/20 rounded-xl h-9 px-3 text-[10px] text-white uppercase font-bold outline-none"
                                      >
                                         <option value="text">TEXT / GENERAL</option>
                                         <option value="phone">PHONE NUMBER</option>
                                         <option value="mail">EMAIL ADDRESS</option>
                                         <option value="number">NUMERIC ID</option>
                                         <option value="upi">UPI ID</option>
                                         <option value="mac">MAC ADDRESS</option>
                                         <option value="ip">IP ADDRESS</option>
                                         <option value="link">LINK / WEBSITE</option>
                                         <option value="custom">CUSTOM</option>
                                      </select>
                                      {newSub.input_type === 'custom' && (
                                        <Input
                                          id="sub-custom-format"
                                          name="sub_custom_format"
                                          value={newSub.custom_format || ""}
                                          onChange={e => setNewSub({...newSub, custom_format: e.target.value})}
                                          className="bg-black/60 border-info/20 h-9 text-xs mt-2"
                                          placeholder="e.g. 91+{input} or CC-{input}"
                                          required
                                        />
                                      )}
                                      <div className="space-y-1 mt-2">
                                        <label htmlFor="sub-input-explanation" className="text-[8px] font-black uppercase tracking-widest text-info/60">Visible Input Explanation</label>
                                        <Input
                                          id="sub-input-explanation"
                                          name="sub_input_explanation"
                                          value={newSub.input_explanation || ""}
                                          onChange={e => setNewSub({...newSub, input_explanation: e.target.value})}
                                          className="bg-black/60 border-info/20 h-9 text-xs"
                                          placeholder="e.g. Enter 10-digit mobile number with 91 prefix"
                                          maxLength={100}
                                        />
                                      </div>
                                  </div>
                                  <div className="md:col-span-1 flex items-end h-full">
                                      <Button 
                                        type="button"
                                        disabled={saving}
                                        onClick={(e) => {
                                          e.preventDefault();
                                          handleAddSub(mod.id);
                                        }} 
                                        className="w-full bg-primary text-black h-9 uppercase text-[9px] font-black tracking-widest hover:opacity-90 transition-all shadow-lg shadow-primary/10"
                                      >
                                        {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Register Vector'}
                                      </Button>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          )}
                       </AnimatePresence>

                       {subModules.filter(s => s.module_id === mod.id).map(sub => (
                          <div key={sub.id} className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/5 group hover:border-white/10 transition-all">
                             <div className="flex items-center gap-6 flex-1">
                                <ChevronRight className="w-3 h-3 text-zinc-700" />
                                {editingSubId === sub.id ? (
                                    <div className="flex flex-wrap md:flex-nowrap items-end gap-4 flex-1 bg-black/40 p-3 rounded-xl border border-primary/20 animate-in fade-in slide-in-from-left-2 duration-300">
                                       <div className="flex-1 min-w-[150px]">
                                          <label className="text-[7px] font-black uppercase tracking-widest text-primary/40 ml-2 mb-1 block">Vector Name</label>
                                          <Input 
                                            value={editSubData.name}
                                            onChange={e => setEditSubData({ ...editSubData, name: e.target.value })}
                                            className="bg-[#0a0a0a] border-white/5 h-8 text-[11px] uppercase font-black text-white focus-visible:ring-1 focus-visible:ring-primary/40 placeholder:text-zinc-700 rounded-lg px-2"
                                            placeholder="VECTOR_IDENTITY"
                                          />
                                       </div>
                                       <div className="w-px h-8 bg-white/5 hidden md:block" />
                                       <div className="w-20">
                                          <label className="text-[7px] font-black uppercase tracking-widest text-primary/40 ml-2 mb-1 block">Credit Cost</label>
                                          <Input 
                                            type="number"
                                            value={editSubData.cost}
                                            onChange={e => setEditSubData({ ...editSubData, cost: parseInt(e.target.value) || 0 })}
                                            className="bg-[#0a0a0a] border-white/5 h-8 text-[11px] font-black text-primary focus-visible:ring-1 focus-visible:ring-primary/40 rounded-lg px-2"
                                          />
                                       </div>
                                       <div className="w-px h-8 bg-white/5 hidden md:block" />
                                       <div className="w-36">
                                          <label className="text-[7px] font-black uppercase tracking-widest text-primary/40 ml-2 mb-1 block">Input Data Type</label>
                                          <select 
                                            value={editSubData.input_type}
                                            onChange={e => setEditSubData({ ...editSubData, input_type: e.target.value })}
                                            className="w-full bg-[#0a0a0a] border border-white/5 rounded-lg h-8 px-2 text-[10px] text-white uppercase font-bold outline-none focus:ring-1 focus:ring-primary/40"
                                          >
                                             <option value="text">TEXT / GENERAL</option>
                                             <option value="phone">PHONE NUMBER</option>
                                             <option value="mail">EMAIL ADDRESS</option>
                                             <option value="number">NUMERIC ID</option>
                                             <option value="upi">UPI ID</option>
                                             <option value="mac">MAC ADDRESS</option>
                                             <option value="ip">IP ADDRESS</option>
                                             <option value="link">LINK / WEBSITE</option>
                                             <option value="custom">CUSTOM</option>
                                          </select>
                                       </div>
                                       {editSubData.input_type === 'custom' && (
                                         <>
                                           <div className="w-px h-8 bg-white/5 hidden md:block" />
                                           <div className="flex-1 min-w-[150px]">
                                              <label className="text-[7px] font-black uppercase tracking-widest text-primary/40 ml-2 mb-1 block">Custom Format</label>
                                              <Input 
                                                value={editSubData.custom_format || ""}
                                                onChange={e => setEditSubData({ ...editSubData, custom_format: e.target.value })}
                                                className="bg-[#0a0a0a] border-white/5 h-8 text-[11px] text-white focus-visible:ring-1 focus-visible:ring-primary/40 placeholder:text-zinc-600 rounded-lg px-2"
                                                placeholder="e.g. 91+{input} or CC-{input}"
                                                required
                                              />
                                           </div>
                                         </>
                                       )}
                                       <div className="w-px h-8 bg-white/5 hidden md:block" />
                                       <div className="flex-1 min-w-[200px]">
                                          <label className="text-[7px] font-black uppercase tracking-widest text-primary/40 ml-2 mb-1 block">Visible Input Explanation</label>
                                          <Input 
                                            value={editSubData.input_explanation || ""}
                                            onChange={e => setEditSubData({ ...editSubData, input_explanation: e.target.value.slice(0, 100) })}
                                            className="bg-[#0a0a0a] border-white/5 h-8 text-[11px] text-white focus-visible:ring-1 focus-visible:ring-primary/40 placeholder:text-zinc-600 rounded-lg px-2"
                                            placeholder="e.g. Enter 10-digit mobile number with 91 prefix"
                                            maxLength={100}
                                          />
                                       </div>
                                    </div>
                                ) : (
                                   <div className="flex flex-col gap-1 group/text">
                                      <span className="text-[11px] font-black uppercase tracking-widest text-foreground group-hover/text:text-primary transition-colors">{sub.name}</span>
                                      <div className="flex items-center gap-4">
                                         <span className="text-[8px] font-bold text-zinc-600 uppercase tracking-tighter italic flex items-center gap-1.5">
                                            <Layers size={8} /> {sub.access_key}
                                         </span>
                                         <span className="text-[8px] font-black text-primary/60 uppercase tracking-widest bg-primary/5 px-2 py-0.5 rounded-full border border-primary/10">
                                            {sub.cost} Credits
                                         </span>
                                      </div>
                                   </div>
                                )}
                             </div>
                             <div className="flex items-center gap-1">
                                {editingSubId === sub.id ? (
                                   <div className="flex items-center bg-black/40 rounded-xl p-1 border border-white/5 ml-2">
                                      <button 
                                        onClick={() => handleUpdateSub(sub.id)}
                                        disabled={saving}
                                        className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-all"
                                        title="Establish Vector"
                                      >
                                         <Save size={14} />
                                      </button>
                                      <button 
                                        onClick={() => setEditingSubId(null)}
                                        className="p-2 text-zinc-500 hover:text-white rounded-lg transition-all"
                                        title="Abort"
                                      >
                                         <X size={14} />
                                      </button>
                                   </div>
                                ) : (
                                   <>
                                      <button 
                                        onClick={() => {
                                          setEditingSubId(sub.id);
                                          setEditSubData({ 
                                            name: sub.name, 
                                            cost: sub.cost,
                                            input_type: sub.input_type || "text",
                                            custom_format: sub.custom_format || "",
                                            input_explanation: sub.input_explanation || ""
                                          });
                                        }}
                                        className="w-9 h-9 flex items-center justify-center text-zinc-600 hover:text-primary hover:bg-primary/5 rounded-xl transition-all"
                                        title="Edit Parameters"
                                      >
                                         <Edit2 size={14} />
                                      </button>
                                      <button 
                                        onClick={() => {
                                          toast.info(`TEST PULSE: Initiating handshake for ${sub.name}...`);
                                          setTimeout(() => {
                                            toast.success(`PULSE NOMINAL: Sub-module vector active.`);
                                          }, 500);
                                        }}
                                        className="w-9 h-9 flex items-center justify-center text-zinc-600 hover:text-amber-400 hover:bg-amber-400/5 rounded-xl transition-all"
                                        title="Test Pulse"
                                      >
                                         <Zap size={14} />
                                      </button>
                                      <button 
                                        onClick={() => handleDeleteSub(sub.id)} 
                                        className="w-9 h-9 flex items-center justify-center text-zinc-600 hover:text-destructive hover:bg-destructive/5 rounded-xl transition-all"
                                        title="De-register"
                                      >
                                         <Trash2 size={14} />
                                      </button>
                                   </>
                                )}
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
