import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Layout from '@/layouts/Layout';
import Dashboard from '@/pages/Dashboard';
import DriveAnalysis from '@/pages/DriveAnalysis';
import SmartCleanup from '@/pages/SmartCleanup';
import DuplicateFinder from '@/pages/DuplicateFinder';
import LargeFiles from '@/pages/LargeFiles';
import ScanHistory from '@/pages/ScanHistory';
import Settings from '@/pages/Settings';
import { useTheme } from '@/hooks/useTheme';
import { settingsApi } from '@/services/api';
import { useStore } from '@/store';
import './App.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 1,
    },
  },
});

function App() {
  useTheme();
  const setSettings = useStore((state) => state.setSettings);

  useEffect(() => {
    let active = true;
    settingsApi
      .getSettings()
      .then((backendSettings) => {
        if (active && backendSettings) {
          setSettings(backendSettings);
        }
      })
      .catch(() => {
        // Ignore when backend is unavailable (e.g., browser preview)
      });
    return () => {
      active = false;
    };
  }, [setSettings]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/drives" element={<DriveAnalysis />} />
            <Route path="/cleanup" element={<SmartCleanup />} />
            <Route path="/duplicates" element={<DuplicateFinder />} />
            <Route path="/large-files" element={<LargeFiles />} />
            <Route path="/history" element={<ScanHistory />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;