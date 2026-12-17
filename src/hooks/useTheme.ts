import { useEffect, useCallback } from 'react';
import { useStore } from '@/store';

export function useTheme() {
  const { settings, setSettings } = useStore();

  const applyTheme = useCallback((theme: 'dark' | 'light' | 'system') => {
    const root = document.documentElement;
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
    } else {
      root.classList.toggle('dark', theme === 'dark');
    }
  }, []);

  const setTheme = (theme: 'dark' | 'light' | 'system') => {
    setSettings({ theme });
  };

  useEffect(() => {
    applyTheme(settings.theme);

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (settings.theme === 'system') {
        applyTheme('system');
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [settings.theme, applyTheme]);

  return { theme: settings.theme, setTheme, initializeTheme: () => applyTheme(settings.theme) };
}