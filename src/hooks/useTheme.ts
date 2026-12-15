import { useEffect, useState } from 'react';
import { useStore } from '@/store';

export function useTheme() {
  const { settings, setSettings } = useStore();
  const [mounted, setMounted] = useState(false);
  
  const initializeTheme = () => {
    if (!mounted) return;
    
    const theme = settings.theme;
    const root = document.documentElement;
    
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
    } else {
      root.classList.toggle('dark', theme === 'dark');
    }
  };
  
  const setTheme = (theme: 'dark' | 'light' | 'system') => {
    setSettings({ theme });
  };
  
  useEffect(() => {
    setMounted(true);
    initializeTheme();
    
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (settings.theme === 'system') {
        initializeTheme();
      }
    };
    
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [settings.theme, mounted]);
  
  return { theme: settings.theme, setTheme, initializeTheme };
}