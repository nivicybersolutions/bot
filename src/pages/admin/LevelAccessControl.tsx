import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ShieldCheck, Phone, Mail, Box, ArrowLeft, ChevronDown, ChevronUp, Car, Building2, Cpu, Save, Loader2, Smartphone, Shield, Globe, Database, Layers, Layout, Wrench, Zap, Hash } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { MODULES_DATA } from "@/config/modulesData";

// ─── Icon registry ──────────────────────────────────────────────────────────
const PREDEFINED_ICONS: Record<string, any> = {
  Phone, Mail, Car, Building2, Cpu, Shield, Globe,
  Database, Smartphone, Layers, Layout, Wrench, Zap, Hash, Box,
};

const DynamicIcon = ({ name, className }: { name: string; className?: string }) => {
  const IconComponent = PREDEFINED_ICONS[name] || Cpu;
  return <IconComponent className={className} />;
};

const LevelAccessControl = () => {
  const { level } = useParams<{ level: string }>();
  const navigate = useNavigate();
  const { refreshProfile, profile } = useAuth();
  const normalizedLevel = level?.toUpperCase() || "L1";

  const [dynamicModules, setDynamicModules] = useState<any[]>([]);
  const [accessState, setAccessState] = useState<Record<string, boolean>>({});
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // ── Failsafe: force loading=false after 8 s no matter what ────────
    // After a page reload (triggered by Vite HMR), the SIGNED_IN event
    // fires fetchProfile which hits hardware detection in parallel.
    // That can stall the Supabase calls here and keep loading forever.
    const failsafe = setTimeout(() => {
      if (!isMounted) return;
      console.warn("[ACCESS] Fetch timeout — falling back to static module data");
      setDynamicModules(
        MODULES_DATA.map(m => ({
          id: m.id,
          label: m.title,
          title: m.title,
          desc: m.desc,
          icon_name: m.iconName,
          sort_order: 999,
          subModules: m.subModules.map(s => ({ ...s, access_key: s.id })),
        }))
      );
      const defaults: Record<string, boolean> = {};
      MODULES_DATA.forEach(mod => {
        defaults[mod.id] = true;
        mod.subModules.forEach(s => { defaults[s.id] = true; });
      });
      setAccessState(defaults);
      setLoading(false);
    }, 8000);

    const fetchArchitectureAndRights = async () => {
      if (!isMounted) return;
      setLoading(true);
      try {
        // 1. Fetch Dynamic Module Structure
        const { data: mData } = await supabase.from('modules').select('*').order('sort_order');
        const { data: sData } = await supabase.from('sub_modules').select('*').order('sort_order');
        if (!isMounted) return;

        // 2. Merge with Static Baseline (Deduplicated)
        const dbModIds = new Set((mData || []).map(m => m.id));
        const finalModules = [...(mData || [])];

        MODULES_DATA.forEach(sMod => {
          if (!dbModIds.has(sMod.id)) {
            finalModules.push({
              id: sMod.id,
              label: sMod.title,
              icon_name: sMod.iconName,
              sort_order: 999,
            });
          }
        });

        const combined = finalModules.map(m => {
          const staticMatch = MODULES_DATA.find(sm => sm.id === m.id);
          const dbSubs = (sData || []).filter(s => s.module_id === m.id);
          const isDbModule = dbModIds.has(m.id);

          let subModules: any[];
          if (isDbModule) {
            subModules = dbSubs.map(s => ({ ...s, access_key: s.access_key || s.id }));
          } else {
            const subMap = new Map<string, any>();
            (staticMatch?.subModules || []).forEach(s =>
              subMap.set(s.id, { ...s, access_key: s.id })
            );
            subModules = Array.from(subMap.values());
          }

          return {
            ...m,
            title: m.label || staticMatch?.title || m.id,
            desc: staticMatch?.desc || `Dynamic Architecture Vector: ${m.id}`,
            subModules,
          };
        });

        if (isMounted) setDynamicModules(combined);

        // 3. Fetch Permissions for this level
        const { data: rightsData } = await supabase
          .from('access_control')
          .select('permissions')
          .eq('level', normalizedLevel)
          .maybeSingle();

        if (!isMounted) return;

        const defaults: Record<string, boolean> = {};
        combined.forEach(mod => {
          defaults[mod.id] = true;
          mod.subModules.forEach((sub: any) => {
            defaults[sub.access_key || sub.id] = true;
          });
        });

        setAccessState(
          rightsData?.permissions
            ? { ...defaults, ...rightsData.permissions }
            : defaults
        );
      } catch (err) {
        console.error("Infrastructure Handshake Failure:", err);
      } finally {
        clearTimeout(failsafe);
        if (isMounted) setLoading(false);
      }
    };

    fetchArchitectureAndRights();

    return () => {
      isMounted = false;
      clearTimeout(failsafe);
    };
  }, [normalizedLevel]);

  const saveAccessControl = async () => {
    setSaving(true);

    // ── Timeout guard: ensure saving spinner never hangs indefinitely ──
    // refreshProfile internally calls fetchProfile which hits hardware detection
    // and multiple DB queries — any one of those can stall on slow networks.
    const saveTimeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("TIMEOUT: Save took too long. Please retry.")), 10000)
    );

    const doSave = async () => {
      const { error } = await supabase
        .from('access_control')
        .upsert(
          { level: normalizedLevel, permissions: accessState, updated_at: new Date().toISOString() },
          { onConflict: 'level' }
        );

      if (error) throw error;

      // Only refresh the caller's own profile — skip if updating another level
      const profileLevel = profile?.level
        ? (String(profile.level).startsWith('L') ? profile.level : `L${profile.level}`)
        : null;
      if (profile && normalizedLevel === profileLevel) {
        // Fire-and-forget: don't let this block the save completion
        refreshProfile().catch((err) =>
          console.error("[ACCESS] Post-save profile refresh failed", err)
        );
      }

      toast.success(`Access Matrix for ${normalizedLevel} Synchronized to DB`);
    };

    try {
      await Promise.race([doSave(), saveTimeout]);
    } catch (e: any) {
      toast.error(e.message?.includes('TIMEOUT') ? e.message : "Database Handshake Failed: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (id: string, e: React.MouseEvent | boolean, itemName: string) => {
    if (typeof e === 'object' && 'stopPropagation' in e) {
      e.stopPropagation();
    }
    setAccessState(prev => {
      const newState = { ...prev, [id]: !prev[id] };
      toast.success(`${normalizedLevel} Access: ${itemName.toUpperCase()} is now ${newState[id] ? 'ENABLED' : 'DISABLED'}`);
      return newState;
    });
  };

  return (
    <div className="space-y-6 w-full h-full pb-20 no-scrollbar animate-fade-in relative z-10 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
         <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate('/admin/access-control')} 
              className="w-10 h-10 md:w-12 md:h-12 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center border border-white/10 transition-all text-muted-foreground hover:text-white"
            >
                <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-10 h-10 md:w-12 md:h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 shadow-[0_0_20px_rgba(var(--primary),0.1)]">
                <ShieldCheck className="w-5 h-5 md:w-6 md:h-6 text-primary" />
            </div>
            <div>
               <h1 className="text-lg md:text-xl font-black text-foreground uppercase tracking-tight">{normalizedLevel} Access Configuration</h1>
               <p className="text-[8px] md:text-[9px] text-muted-foreground uppercase font-bold tracking-[0.3em] mt-1 opacity-50">Neural Node Permissions</p>
            </div>
         </div>
          <button 
            disabled={saving || loading}
            onClick={saveAccessControl}
            className="px-6 md:px-8 py-3 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-[0.2em] hover:opacity-90 transition-all flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 ml-auto md:ml-0"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Syncing...' : 'Save Configuration'}
          </button>
      </div>

      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center gap-4 text-muted-foreground uppercase tracking-widest text-[10px] font-bold">
           <Loader2 className="w-8 h-8 animate-spin text-primary" />
           Syncing Neural Permission Matrix...
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-panel-subtle p-4 md:p-8 border border-white/5 bg-card/5 rounded-[2.5rem]">
           <div className="flex items-center justify-between mb-10">
              <h3 className="text-[11px] font-black text-foreground uppercase tracking-[0.3em] flex items-center gap-3">Configurations</h3>
              <div className="h-px bg-white/5 flex-1 mx-4 md:mx-8" />
           </div>
           
           <div className="space-y-4">
             {dynamicModules.map((section) => {
               const isEnabled = accessState[section.id] ?? true;
               const isExpanded = expandedSection === section.id;
               
               return (
                 <div key={section.id} className="rounded-[1.5rem] border border-white/5 overflow-hidden transition-all bg-black/40">
                    <div 
                      onClick={() => setExpandedSection(isExpanded ? null : section.id)}
                      className="p-4 md:p-6 flex flex-wrap items-center justify-between gap-5 cursor-pointer hover:bg-white/5 transition-colors"
                    >
                       <div className="flex items-center gap-3 md:gap-5 min-w-[200px] flex-1">
                         <div className={`p-3 rounded-xl border transition-colors ${isEnabled ? 'bg-success/10 border-success/20 shadow-[0_0_15px_rgba(34,197,94,0.1)]' : 'bg-white/5 border-white/10'}`}>
                            <DynamicIcon name={section.icon_name || 'Cpu'} className={`w-5 h-5 transition-colors ${isEnabled ? 'text-success' : 'text-muted-foreground opacity-50'}`} />
                         </div>
                         <div className="min-w-0 flex-1">
                           <h4 className={`text-[10px] md:text-[11px] font-black uppercase tracking-widest mb-1 md:mb-1.5 transition-colors truncate ${isEnabled ? 'text-foreground' : 'text-muted-foreground'}`}>{section.title}</h4>
                           <p className="text-[8px] md:text-[9px] text-muted-foreground uppercase leading-relaxed font-bold opacity-50 truncate">{section.desc || section.id}</p>
                         </div>
                       </div>
                       
                       <div className="flex items-center gap-4 md:gap-6 ml-auto">
                          <div onClick={(e) => e.stopPropagation()}>
                             <Switch 
                               checked={isEnabled} 
                               onCheckedChange={(c) => handleToggle(section.id, c, section.title)} 
                             />
                          </div>
                          <div className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center bg-black/40 text-muted-foreground">
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </div>
                       </div>
                    </div>

                    <AnimatePresence>
                       {isExpanded && (
                         <motion.div 
                           initial={{ height: 0, opacity: 0 }}
                           animate={{ height: "auto", opacity: 1 }}
                           exit={{ height: 0, opacity: 0 }}
                           className="border-t border-white/5 bg-black/20"
                         >
                           <div className="p-4 px-6 space-y-2">
                              {section.subModules.map((subItem: any) => {
                                  const subKey = subItem.access_key || subItem.id;
                                  const isSubEnabled = accessState[subKey] ?? true;
                                  return (
                                     <div key={subItem.id} className="flex flex-row items-center justify-between p-4 py-3 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors">
                                        <span className={`text-[10px] uppercase font-bold tracking-widest ${isSubEnabled ? 'text-foreground' : 'text-muted-foreground opacity-60'}`}>
                                           {subItem.name}
                                        </span>
                                        <Switch 
                                          checked={isSubEnabled} 
                                          onCheckedChange={(c) => handleToggle(subKey, c, subItem.name)} 
                                          disabled={!isEnabled} 
                                        />
                                     </div>
                                  );
                              })}
                           </div>
                         </motion.div>
                       )}
                    </AnimatePresence>
                 </div>
               );
             })}
           </div>
        </motion.div>
      )}
    </div>
  );
};

export default LevelAccessControl;
