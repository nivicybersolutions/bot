import { useState, useEffect } from 'react';
import { hexToHsl } from '@/lib/utils';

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
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('site-theme');
    return saved ? JSON.parse(saved) : DEFAULT_THEME;
  });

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

  const saveTheme = (t: Theme) => {
    setTheme(t);
    setPreviewTheme(null);
    localStorage.setItem('site-theme', JSON.stringify(t));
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
