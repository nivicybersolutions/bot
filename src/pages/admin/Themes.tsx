import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Palette, Save, RotateCcw, Download, Upload, Check, AlertTriangle, 
  Image as ImageIcon, Square, Sliders, Code, Layout
} from 'lucide-react';
import { useTheme, Theme } from '@/hooks/useTheme';
import { toast } from 'sonner';

// Asset imports for patterns
import gridPattern from '@/assets/patterns/grid.png';
import hexPattern from '@/assets/patterns/hex.png';
import circuitPattern from '@/assets/patterns/circuit.png';

const PRESETS: Theme[] = [
  { name: 'Cyber Mint', background: '#000000', primary: '#B0E4CC', secondary: '#0a0a0a', text: '#B0E4CC', bgType: 'solid' },
  { name: 'Neon Twilight', background: '#050510', primary: '#6c63ff', secondary: '#101020', text: '#d1d1f1', bgType: 'gradient' },
  { name: 'Red Protocol', background: '#0d0202', primary: '#ef4444', secondary: '#1a0505', text: '#fca5a5', bgType: 'solid' },
  { name: 'Golden Node', background: '#0a0800', primary: '#f59e0b', secondary: '#1a1400', text: '#fef3c7', bgType: 'solid' },
  { name: 'Emerald Grid', background: '#000803', primary: '#10b981', secondary: '#001a0a', text: '#d1fae5', bgType: 'pattern', bgPattern: gridPattern },
];

const PATTERNS = [
  { id: 'grid', name: 'Cyber Grid', url: gridPattern },
  { id: 'hex', name: 'Tech Hex', url: hexPattern },
  { id: 'circuit', name: 'Industrial Circuit', url: circuitPattern },
];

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

      setPreviewTheme({ ...parsed, bgType: 'solid' });
      toast.success("Theme Preview Loaded.");
    } catch (e) {
      toast.error("Invalid JSON format.");
    }
  };

  const handleApply = () => {
    saveTheme(activeTheme);
    toast.success("Theme Applied Successfully.");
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
        
        {/* LEFT: PRESETS & BACKGROUNDS */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* 1. PRESETS */}
          <section className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2.5rem]">
            <div className="flex items-center gap-3 mb-6">
              <Layout className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Protocol Presets</h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {PRESETS.map((p) => (
                <button 
                  key={p.name}
                  onClick={() => setPreviewTheme(p)}
                  className={`p-4 rounded-2xl border transition-all text-left relative group ${activeTheme.name === p.name ? 'border-primary bg-primary/5' : 'border-white/5 hover:border-white/20 bg-white/2'}`}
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

          {/* 2. BACKGROUND OPTIONS */}
          <section className="glass-panel-subtle p-7 border border-white/5 bg-black/10 rounded-[2.5rem]">
            <div className="flex items-center gap-3 mb-6">
              <ImageIcon className="w-4 h-4 text-primary" />
              <h3 className="text-[10px] font-black uppercase text-foreground tracking-[0.3em]">Background Matrix</h3>
            </div>
            <div className="flex gap-4 mb-8">
              {(['solid', 'gradient', 'pattern'] as const).map((type) => (
                <button 
                  key={type}
                  onClick={() => {
                    setBgType(type);
                    setPreviewTheme({ ...activeTheme, bgType: type, bgPattern: type === 'pattern' ? selectedPattern : undefined });
                  }}
                  className={`px-6 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all ${activeTheme.bgType === type ? 'border-primary bg-primary text-black' : 'border-white/10 text-muted-foreground hover:border-white/20'}`}
                >
                  {type}
                </button>
              ))}
            </div>

            {activeTheme.bgType === 'pattern' && (
              <div className="grid grid-cols-3 gap-4 animate-slide-up">
                {PATTERNS.map((p) => (
                  <button 
                    key={p.id}
                    onClick={() => {
                      setSelectedPattern(p.url);
                      setPreviewTheme({ ...activeTheme, bgPattern: p.url });
                    }}
                    className={`aspect-video rounded-xl border overflow-hidden relative group ${activeTheme.bgPattern === p.url ? 'border-primary' : 'border-white/10 hover:border-white/20'}`}
                  >
                    <img src={p.url} className="w-full h-full object-cover opacity-40 group-hover:opacity-60 transition-opacity" alt={p.name} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <p className="text-[7px] font-black uppercase tracking-widest text-white drop-shadow-md">{p.name}</p>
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
            
            <div className="aspect-square rounded-[2rem] border border-white/10 relative overflow-hidden shadow-2xl">
                {/* Simulated App Background */}
                <div className="absolute inset-0 transition-all duration-500" style={{ 
                  backgroundColor: activeTheme.background,
                  backgroundImage: activeTheme.bgType === 'gradient' 
                    ? `linear-gradient(135deg, ${activeTheme.background}, ${activeTheme.secondary})`
                    : activeTheme.bgType === 'pattern' ? `url(${activeTheme.bgPattern})` : 'none',
                  backgroundSize: 'cover'
                }} />
                
                {/* Simulated UI Elements */}
                <div className="absolute inset-0 p-6 flex flex-col gap-4">
                    <div className="h-8 w-3/4 rounded-lg glass-panel-subtle border border-white/10 flex items-center px-3">
                        <div className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: activeTheme.primary }} />
                        <div className="h-2 w-20 rounded bg-white/10" />
                    </div>
                    <div className="flex-1 flex gap-4">
                        <div className="w-12 h-full rounded-2xl border border-white/10" style={{ backgroundColor: activeTheme.secondary }} />
                        <div className="flex-1 space-y-3">
                            <div className="h-24 w-full rounded-2xl border border-white/10" style={{ backgroundColor: activeTheme.secondary }} />
                            <div className="h-10 w-full rounded-xl" style={{ backgroundColor: activeTheme.primary }} />
                            <p className="text-[8px] font-bold uppercase tracking-widest" style={{ color: activeTheme.text }}>System Text Preview</p>
                        </div>
                    </div>
                </div>
            </div>
            <p className="text-[8px] text-center mt-4 text-muted-foreground uppercase font-bold tracking-tighter italic">Low Fidelity Simulation</p>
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
