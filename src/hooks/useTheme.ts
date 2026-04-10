import { useState, useEffect } from 'react';
import { hexToHsl } from '@/lib/utils';
import { supabase } from '@/lib/supabase';

export interface Theme {
  name: string;
  background: string;
  primary: string;
  secondary: string;
  text: string;
  bgType: 'solid' | 'gradient' | 'pattern';
  bgPattern?: string;
  layout?: 'standard' | 'immersive' | 'compact' | 'minimal';
}

const DEFAULT_THEME: Theme = {
  name: 'Cyber Mint',
  background: '#000000',
  primary: '#B0E4CC',
  secondary: '#111111',
  text: '#B0E4CC',
  bgType: 'solid',
  layout: 'standard'
};

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);

  // Load theme from Supabase on mount
  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const { data } = await Promise.race([
          supabase.from('site_config').select('value').eq('key', 'site-theme').maybeSingle(),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000))
        ]) as any;

        if (data?.value) {
          setTheme(data.value as Theme);
        }
      } catch (err) {
        console.warn("[THEME] DB handshake timeout, using default theme.");
      }
    };
    fetchTheme();
  }, []);

  const [previewTheme, setPreviewTheme] = useState<Theme | null>(null);

  const applyTheme = (t: Theme) => {
    const root = document.documentElement;
    
    // Apply Colors
    root.style.setProperty('--background', hexToHsl(t.background));
    root.style.setProperty('--primary', hexToHsl(t.primary));
    root.style.setProperty('--secondary', hexToHsl(t.secondary));
    root.style.setProperty('--foreground', hexToHsl(t.text));
    
    // Additional derived variables if needed
    root.style.setProperty('--card', hexToHsl(t.background));
    root.style.setProperty('--popover', hexToHsl(t.background));
    
    // Handle Background Type
    if (t.bgType === 'gradient') {
        root.style.setProperty('--bg-image', `linear-gradient(135deg, ${t.background}, ${t.secondary})`);
    } else if (t.bgType === 'pattern' && t.bgPattern) {
        root.style.setProperty('--bg-image', `url(${t.bgPattern})`);
    } else {
        root.style.setProperty('--bg-image', 'none');
    }
  };

  useEffect(() => {
    applyTheme(previewTheme || theme);
  }, [theme, previewTheme]);

  const saveTheme = async (t: Theme) => {
    setTheme(t);
    setPreviewTheme(null);
    
    try {
      await supabase
        .from('site_config')
        .upsert({ key: 'site-theme', value: t }, { onConflict: 'key' });
    } catch (err) {
      console.error("Failed to save theme to Supabase:", err);
    }
  };

  const resetTheme = () => {
    saveTheme(DEFAULT_THEME);
  };

  return {
    theme,
    previewTheme,
    setPreviewTheme,
    saveTheme,
    resetTheme,
    DEFAULT_THEME
  };
}
