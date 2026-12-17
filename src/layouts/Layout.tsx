import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { 
  HardDrive, 
  Trash2, 
  Copy, 
  FileText, 
  History, 
  Settings,
  Home,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Monitor,
  AlertCircle,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/hooks/useTheme';
import { useStore } from '@/store';
import { scannerApi } from '@/services/api';
import type { UnlistenFn } from '@/types';
import './Layout.css';

const navigation = [
  { path: '/', label: 'Dashboard', icon: Home },
  { path: '/drives', label: 'Drive Analysis', icon: HardDrive },
  { path: '/cleanup', label: 'Smart Cleanup', icon: Trash2 },
  { path: '/duplicates', label: 'Duplicate Finder', icon: Copy },
  { path: '/large-files', label: 'Large Files', icon: FileText },
  { path: '/history', label: 'Scan History', icon: History },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const {
    last_error,
    setLastError,
    setScanProgress,
    setCurrentSession,
    setIsScanning,
  } = useStore();
  const unlistenRefs = useRef<UnlistenFn[]>([]);

  useEffect(() => {
    let active = true;
    const setupListeners = async () => {
      try {
        const unlistenProgress = await scannerApi.onScanProgress((progress) => {
          if (active) setScanProgress(progress);
        });
        const unlistenCompleted = await scannerApi.onScanCompleted((session) => {
          if (active) {
            setCurrentSession(session);
            setIsScanning(false);
          }
        });
        const unlistenError = await scannerApi.onScanError((error) => {
          if (active) {
            setLastError(`Scan error: ${error}`);
            setIsScanning(false);
          }
        });
        const unlistenCancelled = await scannerApi.onScanCancelled(() => {
          if (active) setIsScanning(false);
        });
        if (active) {
          unlistenRefs.current = [
            unlistenProgress,
            unlistenCompleted,
            unlistenError,
            unlistenCancelled,
          ];
        } else {
          unlistenProgress();
          unlistenCompleted();
          unlistenError();
          unlistenCancelled();
        }
      } catch {
        // Ignore when Tauri event API is unavailable
      }
    };

    setupListeners();

    return () => {
      active = false;
      unlistenRefs.current.forEach((unlisten) => {
        try {
          unlisten();
        } catch {
          // Ignore cleanup errors
        }
      });
      unlistenRefs.current = [];
    };
  }, [setScanProgress, setCurrentSession, setIsScanning, setLastError]);
  
  const toggleTheme = () => {
    const themes: ('dark' | 'light' | 'system')[] = ['dark', 'light', 'system'];
    const currentIndex = themes.indexOf(theme);
    const nextTheme = themes[(currentIndex + 1) % themes.length];
    setTheme(nextTheme);
  };
  
  const getThemeIcon = () => {
    switch (theme) {
      case 'dark': return <Moon className="w-5 h-5" />;
      case 'light': return <Sun className="w-5 h-5" />;
      default: return <Monitor className="w-5 h-5" />;
    }
  };
  
  return (
    <div className="layout min-h-screen bg-surface-50 dark:bg-surface-950">
      <aside className={`layout-sidebar ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-header">
          {!collapsed && (
            <div className="logo">
              <HardDrive className="w-8 h-8 text-primary-600 dark:text-primary-400" />
              <span className="font-bold text-xl text-surface-900 dark:text-surface-100">SpacePilot</span>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="collapse-btn p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>
        
        <nav className="sidebar-nav" aria-label="Main navigation">
          <ul className="nav-list">
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    className={`nav-link ${isActive ? 'active' : ''} ${collapsed ? 'icon-only' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="nav-label">{item.label}</span>}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
        
        <div className="sidebar-footer">
          <Button
            variant="ghost"
            size="sm"
            className={`w-full justify-start ${collapsed ? 'icon-only' : ''}`}
            onClick={toggleTheme}
            aria-label={`Current theme: ${theme}. Click to change.`}
          >
            {getThemeIcon()}
            {!collapsed && <span className="nav-label">Theme: {theme}</span>}
          </Button>
        </div>
      </aside>
      
      <main className="layout-main">
        <header className="layout-header">
          <h1 className="page-title">{navigation.find(n => n.path === location.pathname)?.label || 'SpacePilot'}</h1>
        </header>
        <div className="layout-content">
          {last_error && (
            <div
              role="alert"
              className="mb-4 p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <span className="text-sm text-red-800 dark:text-red-200">{last_error}</span>
              </div>
              <button
                type="button"
                onClick={() => setLastError(null)}
                className="text-red-500 hover:text-red-700 dark:hover:text-red-300 p-1"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
}