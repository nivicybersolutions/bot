import { useThemeContext } from '@/contexts/ThemeContext';
export type { Theme } from '@/contexts/ThemeContext';

export function useTheme() {
  const context = useThemeContext();
  
  return {
    theme: context.theme,              // Global persisted theme
    activeTheme: context.previewTheme || context.theme, // Theme with preview applied
    previewTheme: context.previewTheme,
    setPreviewTheme: context.setPreviewTheme,
    saveTheme: context.saveTheme,
    resetTheme: context.resetTheme,
    DEFAULT_THEME: context.DEFAULT_THEME
  };
}
