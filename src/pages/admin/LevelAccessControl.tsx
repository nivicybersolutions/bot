import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ShieldCheck, Phone, Mail, Box, ArrowLeft, ChevronDown, ChevronUp, Car, Building2, Cpu, Save, Loader2, Smartphone, Shield, Globe, Database, Layers, Layout, Wrench, Zap, Hash } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";

export const MODULES_DATA = [
  {
    id: "phone",
    icon: Phone,
    title: "Phone Intelligence",
    desc: "Access to CDRs, Tower Dumps, and Subscriber Intel",
    subModules: [
      { id: "phone_director-phone", name: "Director Phone Number" },
      { id: "phone_vehicle-details", name: "Mobile to Vehicle Details" },
      { id: "phone_breach-data", name: "Mobile Breach Data Search" },
      { id: "phone_bank-details", name: "Mobile to Bank Details" },
      { id: "phone_upi-accounts", name: "Mobile to Multiple UPI Accounts" },
      { id: "phone_identity-advanced", name: "Mobile Identity Advanced" },
      { id: "phone_lpg-details", name: "Mobile to LPG Details" },
      { id: "phone_universal-intel", name: "Mobile Universal Intelligence" },
    ]
  },
  {
    id: "email",
    icon: Mail,
    title: "Email Intelligence",
    desc: "Access to Email Tracing and IP lookups",
    subModules: [
      { id: "email_social-profiles", name: "Email to Social Profiles" },
      { id: "email_breach-lookup", name: "Email Breach Lookup" },
      { id: "email_universal-intel", name: "Email Universal Intelligence" },
    ]
  },
  {
    id: "vehicle",
    icon: Car,
    title: "Vehicle Intelligence",
    desc: "Access to Vehicle Ownership and History",
    subModules: [
      { id: "vehicle_vehicle-details", name: "Vehicle Details" },
      { id: "vehicle_owner-history", name: "Vehicle Owner History" },
      { id: "vehicle_vehicle-to-mobile", name: "Vehicle to Mobile Number" },
    ]
  },
  {
    id: "corporate",
    icon: Building2,
    title: "Corporate Intelligence",
    desc: "Access to Company and GST Records",
    subModules: [
      { id: "corporate_gst-advanced", name: "GST Details Advanced" },
      { id: "corporate_gst-from-pan", name: "GST from PAN" },
      { id: "corporate_pan-to-din", name: "PAN to DIN" },
    ]
  },
  {
    id: "modules",
    icon: Cpu,
    title: "Intel Modules",
    desc: "Access to specialized investigative tools",
    subModules: [
      { id: "modules_pan-lookup", name: "PAN Lookup" },
      { id: "modules_upi-investigation", name: "UPI Investigation" },
      { id: "modules_telegram", name: "Telegram Investigation" },
      { id: "modules_crypto", name: "Crypto Investigation" },
    ]
  },
  {
    id: "standalone",
    icon: Box,
    title: "Standalone Modules",
    desc: "Bypass typical dependencies and run ad-hoc scripts",
    subModules: [
      { id: "std_aadhaar", name: "Aadhaar Card Lookup" },
      { id: "std_family-member", name: "Family Member Details" },
      { id: "std_ifsc", name: "IFSC Code Details" },
      { id: "std_ip-geolocation", name: "IP Address Geolocation" },
      { id: "std_imei", name: "IMEI Number Info" },
      { id: "std_owner-mobile", name: "Check Owner Mobile Number" },
      { id: "std_mobile-owner", name: "Mobile Number Owner Info" },
      { id: "std_gst-details", name: "GST Number Details" },
      { id: "std_pincode", name: "Pincode Lookup" },
      { id: "std_cnic", name: "CNIC Lookup" },
    ]
  }
];

const PREDEFINED_ICONS: Record<string, any> = {
  Phone,
  Mail,
  Car,
  Building2,
  Cpu,
  Shield,
  Globe,
  Database,
  Smartphone,
  Layers,
  Layout,
  Wrench,
  Zap,
  Hash,
  Box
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
    const fetchArchitectureAndRights = async () => {
      setLoading(true);
      try {
        // 1. Fetch Dynamic Module Structure
        const { data: mData } = await supabase.from('modules').select('*').order('sort_order');
        const { data: sData } = await supabase.from('sub_modules').select('*').order('sort_order');
        
        // 2. Merge with Static Baseline (Deduplicated)
        const dbModIds = new Set((mData || []).map(m => m.id));
        const finalModules = [...(mData || [])];
        
        // Add static ones if they aren't in DB yet
        MODULES_DATA.forEach(sMod => {
          if (!dbModIds.has(sMod.id)) {
             finalModules.push({
               id: sMod.id,
               label: sMod.title,
               icon_name: sMod.id === 'phone' ? 'Phone' : 
                          sMod.id === 'email' ? 'Mail' : 
                          sMod.id === 'vehicle' ? 'Car' : 
                          sMod.id === 'corporate' ? 'Building2' : 
                          sMod.id === 'modules' ? 'Cpu' : 'Box',
               sort_order: 999
             });
          }
        });

        const combined = finalModules.map(m => {
          const staticMatch = MODULES_DATA.find(sm => sm.id === m.id);
          const dbSubs = (sData || []).filter(s => s.module_id === m.id);
          const staticSubs = staticMatch?.subModules || [];
          
          // Deduplicate sub-modules
          const subMap = new Map();
          staticSubs.forEach(s => subMap.set(s.id, { ...s, name: s.name, id: s.id }));
          dbSubs.forEach(s => subMap.set(s.id, s));

          return {
            ...m,
            title: m.label || staticMatch?.title || m.id,
            desc: staticMatch?.desc || `Dynamic Architecture Vector: ${m.id}`,
            subModules: Array.from(subMap.values())
          };
        });
        
        setDynamicModules(combined);

        // 3. Fetch Permissions for this level
        const { data: rightsData } = await supabase
          .from('access_control')
          .select('permissions')
          .eq('level', normalizedLevel)
          .maybeSingle();

        const defaults: Record<string, boolean> = {};
        combined.forEach(mod => {
          defaults[mod.id] = true;
          mod.subModules.forEach((sub: any) => { 
            const subKey = sub.access_key || sub.id;
            defaults[subKey] = true; 
          });
        });

        if (rightsData?.permissions) {
          setAccessState({ ...defaults, ...rightsData.permissions });
        } else {
          setAccessState(defaults);
        }
      } catch (err) {
        console.error("Infrastructure Handshake Failure:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchArchitectureAndRights();
  }, [normalizedLevel]);

  const saveAccessControl = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from('access_control')
        .upsert({ 
          level: normalizedLevel, 
          permissions: accessState,
          updated_at: new Date().toISOString()
        }, { onConflict: 'level' });

      if (error) throw error;
      
      // If the admin is updating their own level, refresh immediately
      const profileLevel = profile?.level ? (String(profile.level).startsWith('L') ? profile.level : `L${profile.level}`) : null;
      if (profile && normalizedLevel === profileLevel) {
        try {
          await refreshProfile();
        } catch (err) {
          console.error("[ACCESS] Post-save profile refresh failed", err);
        }
      }
      
      toast.success(`Access Matrix for ${normalizedLevel} Synchronized to DB`);
    } catch (e: any) {
      toast.error("Database Handshake Failed: " + e.message);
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
