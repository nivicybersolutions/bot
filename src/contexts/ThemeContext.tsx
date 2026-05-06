import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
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

interface ThemeContextType {
  theme: Theme;
  previewTheme: Theme | null;
  setPreviewTheme: (theme: Theme | null) => void;
  saveTheme: (theme: Theme) => Promise<void>;
  resetTheme: () => void;
  DEFAULT_THEME: Theme;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {

  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [previewTheme, setPreviewTheme] = useState<Theme | null>(null);

  const applyTheme = (t: Theme) => {
    const root = document.documentElement;
    
    // Apply Colors
    root.style.setProperty('--background', hexToHsl(t.background));
    root.style.setProperty('--primary', hexToHsl(t.primary));
    root.style.setProperty('--secondary', hexToHsl(t.secondary));
    root.style.setProperty('--foreground', hexToHsl(t.text));
    
    // Additional derived variables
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

  // Load theme from Supabase on mount
  useEffect(() => {
    const fetchTheme = async () => {
      try {
        // Check local cache first for immediate UI responsiveness
        const cachedTheme = localStorage.getItem('intel_site_theme_cache');
        if (cachedTheme) {
          try {
            setTheme(JSON.parse(cachedTheme));
          } catch (e) {}
        }

        const { data } = await Promise.race([
          supabase.from('site_config').select('value').eq('key', 'site-theme').maybeSingle(),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 30000))
        ]) as any;

        if (data?.value) {
          setTheme(data.value as Theme);
          localStorage.setItem('intel_site_theme_cache', JSON.stringify(data.value));
        }
      } catch (err) {
        console.warn("[THEME] DB handshake timeout, using cached/default theme.");
      }
    };
    // TACTICAL DELAY: Wait 1.5s for auth handshake to clear locks
    const timer = setTimeout(fetchTheme, 1500);

    // REAL-TIME SYNC: Subscribe to theme changes
    const channel = supabase
      .channel('site-theme-sync')
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'site_config',
        filter: "key=eq.site-theme"
      }, (payload) => {
        if (payload.new && payload.new.value) {
          setTheme(payload.new.value as Theme);
        }
      })
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, []);

  // Apply committed theme only (Ignore preview for global application)
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const saveTheme = async (t: Theme) => {
    setTheme(t);
    setPreviewTheme(null);
    
    try {
      const { error } = await supabase
        .from('site_config')
        .upsert({ 
          key: 'site-theme', 
          value: t,
          updated_at: new Date().toISOString()
        }, { onConflict: 'key' });
      
      if (error) throw error;
    } catch (err) {
      console.error("Failed to save theme to Supabase:", err);
      throw err;
    }
  };

  const resetTheme = () => {
    saveTheme(DEFAULT_THEME);
  };

  return (
    <ThemeContext.Provider value={{ 
      theme, 
      previewTheme, 
      setPreviewTheme, 
      saveTheme, 
      resetTheme, 
      DEFAULT_THEME 
    }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useThemeContext = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useThemeContext must be used within a ThemeProvider');
  }
  return context;
};
