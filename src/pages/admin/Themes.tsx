import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Palette, Save, RotateCcw, Download, Upload, Check, AlertTriangle, 
  Image as ImageIcon, Square, Sliders, Code, Layout, PanelsTopLeft, CreditCard, PanelsRightBottom, Smartphone, Maximize, Grid 
} from 'lucide-react';
import { useTheme, Theme } from '@/hooks/useTheme';
import { toast } from 'sonner';

// Asset imports for patterns
import gridPattern from '@/assets/patterns/grid.png';
import hexPattern from '@/assets/patterns/hex.png';
import circuitPattern from '@/assets/patterns/circuit.png';

const PRESETS: Theme[] = [
  { name: 'Cyber Mint', background: '#000000', primary: '#a8f0c6', secondary: '#0a0a0a', text: '#a8f0c6', bgType: 'solid', layout: 'standard' },
  { name: 'Neon Synth', background: '#050212', primary: '#f03a89', secondary: '#0c071d', text: '#fbd0e2', bgType: 'gradient', layout: 'immersive' },
  { name: 'Red Protocol', background: '#0d0202', primary: '#ef4444', secondary: '#1a0505', text: '#fca5a5', bgType: 'solid', layout: 'compact' },
  { name: 'Golden Node', background: '#0a0800', primary: '#f59e0b', secondary: '#1a1400', text: '#fef3c7', bgType: 'solid', layout: 'standard' },
  { name: 'Emerald Grid', background: '#000803', primary: '#10b981', secondary: '#001a0a', text: '#d1fae5', bgType: 'pattern', bgPattern: gridPattern, layout: 'minimal' },
  { name: 'Deep Oceanic', background: '#010c17', primary: '#0ea5e9', secondary: '#03172e', text: '#bae6fd', bgType: 'gradient', layout: 'standard' },
  { name: 'Amethyst Vault', background: '#090310', primary: '#a855f7', secondary: '#150624', text: '#e9d5ff', bgType: 'solid', layout: 'compact' },
  { name: 'Toxic Foundry', background: '#070b02', primary: '#84cc16', secondary: '#0e1704', text: '#d9f99d', bgType: 'pattern', bgPattern: hexPattern, layout: 'standard' },
  { name: 'Solar Flare', background: '#120400', primary: '#f97316', secondary: '#240800', text: '#ffedd5', bgType: 'solid', layout: 'immersive' },
  { name: 'Silver Ghost', background: '#080808', primary: '#94a3b8', secondary: '#111111', text: '#e2e8f0', bgType: 'gradient', layout: 'minimal' },
  { name: 'Abyssal Red', background: '#0a0002', primary: '#be123c', secondary: '#1a0005', text: '#ffe4e6', bgType: 'pattern', bgPattern: circuitPattern, layout: 'standard' },

  // --- New presets (more variety + mobile-friendly layouts) ---
  { name: 'Cobalt Ops', background: '#020617', primary: '#38bdf8', secondary: '#0b1226', text: '#e2e8f0', bgType: 'gradient', layout: 'standard' },
  { name: 'Matrix Green', background: '#000000', primary: '#22c55e', secondary: '#001a08', text: '#dcfce7', bgType: 'pattern', bgPattern: gridPattern, layout: 'compact' },
  { name: 'Rose Quartz', background: '#0b0610', primary: '#fb7185', secondary: '#14071d', text: '#ffe4e6', bgType: 'gradient', layout: 'immersive' },
  { name: 'Arctic Terminal', background: '#05080e', primary: '#a5f3fc', secondary: '#0b1220', text: '#ecfeff', bgType: 'solid', layout: 'minimal' },
  { name: 'Violet Circuit', background: '#070312', primary: '#c084fc', secondary: '#120629', text: '#f3e8ff', bgType: 'pattern', bgPattern: circuitPattern, layout: 'standard' },
  { name: 'Sandstorm', background: '#0b0a05', primary: '#facc15', secondary: '#15130a', text: '#fef9c3', bgType: 'gradient', layout: 'compact' },
  { name: 'Aurora Teal', background: '#001014', primary: '#2dd4bf', secondary: '#001c1f', text: '#ccfbf1', bgType: 'gradient', layout: 'immersive' },
  { name: 'Monochrome Pro', background: '#050505', primary: '#ffffff', secondary: '#0f0f0f', text: '#f5f5f5', bgType: 'solid', layout: 'standard' }
];

const PATTERNS = [
  { id: 'grid', name: 'Cyber Grid', url: gridPattern },
  { id: 'hex', name: 'Tech Hex', url: hexPattern },
  { id: 'circuit', name: 'Industrial Circuit', url: circuitPattern },
];

const LAYOUTS = [
  { id: 'standard', name: 'Executive Three-Panel', desc: 'Symmetrical Enterprise Intelligence Architecture', icon: PanelsTopLeft },
  { id: 'compact', name: 'Condensed Focus Mode', desc: 'Narrow Width Focused Workspace for Single-Target Operations', icon: Smartphone },
  { id: 'immersive', name: 'Immersive Canvas', desc: 'Edge-to-Edge Elevation with Glassmorphism Depth', icon: Maximize },
  { id: 'minimal', name: 'Fluid Fullscreen Matrix', desc: 'Boundary-Free Dynamic Matrix with Edge-to-Edge Fluidity', icon: Grid },
] as const;

const Themes = () => {
  const { theme, previewTheme, setPreviewTheme, saveTheme, resetTheme, DEFAULT_THEME } = useTheme();
  const [importJson, setImportJson] = useState('');
  const [bgType, setBgType] = useState<'solid' | 'gradient' | 'pattern'>(theme.bgType);
  const [selectedPattern, setSelectedPattern] = useState(theme.bgPattern || PATTERNS[0].url);

  const activeTheme = previewTheme || theme;

  const validateAndPreview = (jsonStr: string) => {
    try {
      const parsed = JSON.parse(jsonStr);
      const required = ['name', 'background', 'primary', 'secondary', 'text'];
      const missing = required.filter(f => !parsed[f]);
      
      if (missing.length > 0) {
        toast.error(`Invalid JSON: Missing ${missing.join(', ')}`);
        return;
      }

      const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
      const colors = ['background', 'primary', 'secondary', 'text'];
      for (const c of colors) {
        if (!hexRegex.test(parsed[c])) {
          toast.error(`Invalid color: ${parsed[c]} is not a valid hex code.`);
          return;
        }
      }

      setPreviewTheme({ ...parsed, bgType: parsed.bgType || 'solid' });
      toast.success("Theme Preview Loaded.");
    } catch (e) {
      toast.error("Invalid JSON format.");
    }
  };

  const handleApply = async () => {
    try {
      await saveTheme(activeTheme);
      toast.success("Theme Applied Successfully.");
    } catch (err) {
      toast.error("Failed to Sync theme to DB.");
    }
  };

  return (
    <div className="space-y-8 animate-fade-in pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-foreground uppercase tracking-tight flex items-center gap-3">
            <Palette className="w-8 h-8 text-primary" /> System Aesthetics
          </h1>
          <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1 opacity-50">Global Visual Parameters & Node Branding</p>
        </div>
        <div className="flex gap-4">
          <button onClick={resetTheme} className="px-6 py-3 glass-panel-subtle text-[9px] font-black uppercase tracking-widest hover:bg-white/5 transition-all flex items-center gap-2">
            Reset Defaults
          </button>
          <button onClick={handleApply} className="px-8 py-3 bg-primary text-black rounded-xl text-[9px] font-black uppercase tracking-[0.3em] hover:opacity-90 transition-all flex items-center gap-2 shadow-lg shadow-primary/20">
            Apply Changes
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* LEFT: SETTINGS */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* 1. BASE LAYOUT */}
          <section className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2.5rem]">
            <div className="flex items-center gap-3 mb-6">
              <Layout className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Base Architecture Layout</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {LAYOUTS.map((layout) => {
                const Icon = layout.icon;
                const isActive = (activeTheme.layout || 'standard') === layout.id;
                
                return (
                  <button 
                    key={layout.id}
                    onClick={() => setPreviewTheme({ ...activeTheme, layout: layout.id as any })}
                    className={`p-5 rounded-2xl border transition-all text-left flex items-start gap-4 group ${isActive ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(168,240,198,0.1)]' : 'border-white/5 hover:border-white/20 bg-white/[0.02]'}`}
                  >
                     <div className={`p-2 rounded-xl mt-1 ${isActive ? 'bg-primary/20 text-primary' : 'bg-white/5 text-zinc-500 group-hover:text-white'}`}>
                       <Icon size={16} />
                     </div>
                     <div>
                       <h4 className="text-[10px] font-black uppercase tracking-widest mb-1 text-white">{layout.name}</h4>
                       <p className="text-[8px] text-zinc-500 tracking-wider font-medium uppercase leading-tight">{layout.desc}</p>
                     </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 2. PRESETS */}
          <section className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2.5rem]">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Sliders className="w-4 h-4 text-primary" />
                <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Protocol Presets</h3>
              </div>
              <p className="text-[8px] font-bold uppercase tracking-widest text-zinc-600">Select pre-compiled matrix palette</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {PRESETS.map((p) => (
                <button 
                  key={p.name}
                  onClick={() => setPreviewTheme(p)}
                  className={`p-4 rounded-2xl border transition-all text-left relative group ${activeTheme.name === p.name ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(168,240,198,0.1)]' : 'border-white/5 hover:border-white/20 bg-white/[0.02]'}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[9px] font-black uppercase tracking-widest">{p.name}</p>
                    {activeTheme.name === p.name && <Check className="w-3 h-3 text-primary" />}
                  </div>
                  <div className="flex gap-2">
                    <div className="w-4 h-4 rounded-full border border-white/10" style={{ backgroundColor: p.primary }} />
                    <div className="w-4 h-4 rounded-full border border-white/10" style={{ backgroundColor: p.secondary }} />
                    <div className="w-4 h-4 rounded-full border border-white/10" style={{ backgroundColor: p.background }} />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* 3. BACKGROUND OPTIONS */}
          <section className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2.5rem]">
            <div className="flex items-center gap-3 mb-6">
              <ImageIcon className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Background Matrix Topology</h3>
            </div>
            
            <div className="flex flex-wrap gap-4 mb-8">
              {(['solid', 'gradient', 'pattern'] as const).map((type) => (
                <button 
                  key={type}
                  onClick={() => {
                    setBgType(type);
                    setPreviewTheme({ ...activeTheme, bgType: type, bgPattern: type === 'pattern' ? selectedPattern : undefined });
                  }}
                  className={`px-8 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all flex-1 text-center ${activeTheme.bgType === type ? 'border-primary bg-primary/10 text-primary shadow-[0_0_10px_rgba(168,240,198,0.2)]' : 'border-white/10 text-muted-foreground hover:border-white/20'}`}
                >
                  {type} Engine
                </button>
              ))}
            </div>

            {activeTheme.bgType === 'pattern' && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 animate-slide-up">
                {PATTERNS.map((p) => (
                  <button 
                    key={p.id}
                    onClick={() => {
                      setSelectedPattern(p.url);
                      setPreviewTheme({ ...activeTheme, bgPattern: p.url });
                    }}
                    className={`aspect-video rounded-xl border overflow-hidden relative group ${activeTheme.bgPattern === p.url ? 'border-primary shadow-[0_0_15px_rgba(168,240,198,0.2)]' : 'border-white/10 hover:border-white/20'}`}
                  >
                    <img src={p.url} className={`w-full h-full object-cover transition-opacity ${activeTheme.bgPattern === p.url ? 'opacity-80' : 'opacity-40 group-hover:opacity-60'}`} alt={p.name} />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <p className={`text-[8px] font-black uppercase tracking-widest drop-shadow-md ${activeTheme.bgPattern === p.url ? 'text-primary' : 'text-white'}`}>{p.name}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT: PREVIEW & IMPORT */}
        <div className="space-y-8">
          
          {/* 1. PREVIEW BLOCK */}
          <section className="glass-panel-subtle p-7 border border-white/20 bg-black/20 rounded-[2.5rem] relative overflow-hidden">
            <div className="flex items-center gap-3 mb-6 relative z-10">
              <Layout className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Live Core Preview</h3>
            </div>
            
            <div className="aspect-square rounded-[2rem] border border-white/10 relative overflow-hidden shadow-2xl flex p-3 gap-3">
                {/* Simulated App Background */}
                <div className="absolute inset-0 transition-all duration-500" style={{ 
                  backgroundColor: activeTheme.background,
                  backgroundImage: activeTheme.bgType === 'gradient' 
                    ? `linear-gradient(135deg, ${activeTheme.background}, ${activeTheme.secondary})`
                    : activeTheme.bgType === 'pattern' ? `url(${activeTheme.bgPattern})` : 'none',
                  backgroundSize: 'cover'
                }} />
                
                {/* Simulated Architecture UI Layout */}
                <div className="relative z-10 w-full h-full flex flex-col gap-2">
                  <div className="h-6 w-full rounded-xl glass-panel-subtle border border-white/10 flex items-center px-3 flex-shrink-0" style={{ backgroundColor: activeTheme.secondary }}>
                      <div className="w-1.5 h-1.5 rounded-full mr-2 shadow-[0_0_8px_rgba(var(--primary),0.5)]" style={{ backgroundColor: activeTheme.primary }} />
                      <div className="h-1 w-10 rounded-full bg-white/20" />
                      <div className="ml-auto flex gap-1.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-white/5" />
                        <div className="w-1.5 h-1.5 rounded-full bg-white/5" />
                      </div>
                  </div>
                  
                  <div className="flex-1 flex gap-2 min-h-0">
                    {/* Left Sidebar Simulation */}
                    <div className={`h-full rounded-2xl border border-white/5 flex flex-col gap-2 p-2 transition-all duration-500 overflow-hidden ${activeTheme.layout === 'compact' ? 'w-0 opacity-0 -translate-x-full' : 'w-10'}`} style={{ backgroundColor: activeTheme.secondary }}>
                       <div className="w-full h-2 bg-white/10 rounded-lg mb-1" />
                       {[1,2,3,4].map(i => <div key={i} className="w-full h-1.5 bg-white/5 rounded-full" />)}
                    </div>
 
                    {/* Middle Content */}
                    <div className="flex-1 rounded-2xl border border-white/10 p-2.5 flex flex-col gap-2.5 shadow-inner transition-all duration-500" style={{ backgroundColor: activeTheme.background + '44' }}>
                       <div className="w-full h-1/3 rounded-xl border border-white/5 flex items-center justify-center overflow-hidden" style={{ backgroundColor: activeTheme.primary + '11' }}>
                          <div className="w-1/2 h-1.5 rounded-full bg-white/10" />
                       </div>
                       <div className="grid grid-cols-2 gap-2 h-2/3">
                          <div className="rounded-xl border border-white/5 bg-white/[0.02]" />
                          <div className="rounded-xl border border-white/5 bg-white/[0.02]" />
                       </div>
                    </div>
 
                    {/* Right Panel Simulation */}
                    {activeTheme.layout !== 'compact' && activeTheme.layout !== 'minimal' && (
                      <div className="w-10 h-full rounded-2xl border border-white/5 p-2 flex flex-col gap-2" style={{ backgroundColor: activeTheme.secondary }}>
                         <div className="w-full h-4 rounded-lg bg-white/10" />
                         <div className="w-full h-full rounded-lg bg-white/5" />
                      </div>
                    )}
                  </div>
                </div>
            </div>
            <p className="text-[8px] text-center mt-4 text-muted-foreground uppercase font-bold tracking-tighter italic">Low Fidelity Structural Simulation</p>
          </section>

          {/* 2. JSON IMPORT */}
          <section className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2.5rem]">
            <div className="flex items-center gap-3 mb-6">
              <Code className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Import Core JSON</h3>
            </div>
            <textarea 
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              placeholder='{ "name": "Custom", ... }'
              className="w-full h-40 bg-black/40 border border-white/10 rounded-2xl p-4 text-[10px] font-mono text-primary placeholder:text-white/20 outline-none focus:border-primary/40 transition-all no-scrollbar"
            />
            <button 
              onClick={() => validateAndPreview(importJson)}
              className="w-full mt-4 py-3 glass-panel text-[9px] font-black uppercase tracking-[0.2em] hover:bg-white/5 transition-all flex items-center justify-center gap-2"
            >
              <Upload className="w-3 h-3" /> Validate & Preview
            </button>
          </section>

        </div>

      </div>
    </div>
  );
};

export default Themes;

