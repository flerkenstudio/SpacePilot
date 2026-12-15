import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/Toaster';
import Layout from '@/layouts/Layout';
import Dashboard from '@/pages/Dashboard';
import DriveAnalysis from '@/pages/DriveAnalysis';
import SmartCleanup from '@/pages/SmartCleanup';
import DuplicateFinder from '@/pages/DuplicateFinder';
import LargeFiles from '@/pages/LargeFiles';
import ScanHistory from '@/pages/ScanHistory';
import Settings from '@/pages/Settings';
import { useTheme } from '@/hooks/useTheme';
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
  const { initializeTheme } = useTheme();
  
  initializeTheme();
  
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
          </Route>
        </Routes>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;