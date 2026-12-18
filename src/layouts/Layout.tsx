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
import { StatusBadge } from '@/components/ui/StatusBadge';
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

  const currentPage = navigation.find(n => n.path === location.pathname);

  return (
    <div className="sp-layout min-h-screen bg-surface-50 dark:bg-surface-950 text-surface-900 dark:text-surface-50">
      <aside className={`sp-sidebar ${collapsed ? 'collapsed' : ''}`}>
        <div className="sp-sidebar-header">
          {!collapsed && (
            <div className="sp-sidebar-logo">
              <HardDrive className="w-7 h-7 text-primary-600 dark:text-primary-400" />
              <span className="font-bold text-lg text-surface-900 dark:text-surface-100">SpacePilot</span>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-2 rounded-md hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        <nav className="sp-sidebar-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`sp-sidebar-item ${isActive ? 'active' : ''} ${collapsed ? 'collapsed' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                {!collapsed && <span className="nav-label">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="sp-sidebar-footer">
          <Button
            variant="ghost"
            size="sm"
            className={`w-full justify-start ${collapsed ? 'collapsed' : ''}`}
            onClick={toggleTheme}
            aria-label={`Current theme: ${theme}. Click to change.`}
          >
            {getThemeIcon()}
            {!collapsed && <span className="nav-label">Theme: {theme}</span>}
          </Button>
        </div>
      </aside>

      <main className="sp-layout-main">
        <header className="sp-header">
          <div className="flex items-center gap-4">
            <HardDrive className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <span className="sp-header-title">{currentPage?.label || 'SpacePilot'}</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <StatusBadge
              variant={theme === 'dark' ? 'gray' : 'gray'}
              size="sm"
            >
              {theme}
            </StatusBadge>
          </div>
        </header>

        <div className="sp-page-content">
          {last_error && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-lg bg-error-bg border border-error-bg/20 text-error-text flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-error-600 dark:text-error-400 flex-shrink-0 mt-0.5" />
                <span className="text-sm">{last_error}</span>
              </div>
              <button
                type="button"
                onClick={() => setLastError(null)}
                className="ml-auto p-1 hover:text-error-700 dark:hover:text-error-300 transition-colors"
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
