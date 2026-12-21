import { useEffect, useCallback } from 'react';
import { useStore } from '@/store';
import { settingsApi } from '@/services/api';

export function useTheme() {
  const { settings, setSettings, reduced_motion, setReducedMotion } = useStore();

  const applyTheme = useCallback((theme: 'dark' | 'light' | 'system') => {
    const root = document.documentElement;
    const isDark =
      theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : theme === 'dark';

    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (reduced_motion) {
      root.setAttribute('data-reduced-motion', 'true');
    } else {
      root.removeAttribute('data-reduced-motion');
    }
  }, [reduced_motion]);

  const setTheme = useCallback(
    (theme: 'dark' | 'light' | 'system') => {
      setSettings({ theme });
      const nextSettings = { ...useStore.getState().settings, theme };
      void settingsApi.updateSettings(nextSettings).catch(() => {
        // Ignore when backend is unavailable (e.g., tests or browser preview)
      });
    },
    [setSettings]
  );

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

  return {
    theme: settings.theme,
    setTheme,
    reducedMotion: reduced_motion,
    setReducedMotion,
    initializeTheme: () => applyTheme(settings.theme),
  };
}
