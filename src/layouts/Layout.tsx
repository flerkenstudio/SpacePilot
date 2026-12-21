import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import {
  HardDrive,
  Trash2,
  Copy,
  FileText,
  History,
  Settings,
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Monitor,
  AlertCircle,
  X,
  Loader2,
  Square,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/hooks/useTheme';
import { useStore } from '@/store';
import { scannerApi } from '@/services/api';
import type { UnlistenFn } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatBytes } from '@/utils/format';
import {
  createProgressThrottler,
  validateScanProgress,
  validateScanSession,
} from '@/utils/scanEvents';
import './Layout.css';

const primaryNavigation = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/drives', label: 'Drive Analysis', icon: HardDrive },
  { path: '/cleanup', label: 'Smart Cleanup', icon: Trash2 },
  { path: '/duplicates', label: 'Duplicate Finder', icon: Copy },
  { path: '/large-files', label: 'Large Files', icon: FileText },
  { path: '/history', label: 'Scan History', icon: History },
];

const allNavigation = [
  ...primaryNavigation,
  { path: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const {
    is_scanning,
    scan_progress,
    current_session,
    last_error,
    setLastError,
    pushScanProgressSample,
    setCurrentSession,
    setIsScanning,
  } = useStore();
  const unlistenRefs = useRef<UnlistenFn[]>([]);

  useEffect(() => {
    let active = true;
    const throttler = createProgressThrottler(120, (progress) => {
      if (active) {
        pushScanProgressSample(progress);
      }
    });

    const setupListeners = async () => {
      try {
        const unlistenProgress = await scannerApi.onScanProgress((payload) => {
          if (!active) return;
          const valid = validateScanProgress(payload);
          if (valid) {
            throttler.push(valid);
          }
        });
        const unlistenCompleted = await scannerApi.onScanCompleted((payload) => {
          if (!active) return;
          throttler.flush();
          const valid = validateScanSession(payload);
          if (valid) {
            setCurrentSession(valid);
          }
          setIsScanning(false);
        });
        const unlistenError = await scannerApi.onScanError((error) => {
          if (!active) return;
          throttler.flush();
          setLastError(`Scan error: ${typeof error === 'string' ? error : String(error)}`);
          const cur = useStore.getState().current_session;
          if (cur && cur.status === 'running') {
            setCurrentSession({
              ...cur,
              status: 'failed',
              completed_at: Math.floor(Date.now() / 1000),
            });
          }
          setIsScanning(false);
        });
        const unlistenCancelled = await scannerApi.onScanCancelled(() => {
          if (!active) return;
          throttler.flush();
          const cur = useStore.getState().current_session;
          const prog = useStore.getState().scan_progress;
          if (cur && cur.status === 'running') {
            setCurrentSession({
              ...cur,
              status: 'cancelled',
              completed_at: Math.floor(Date.now() / 1000),
              total_files: prog?.files_scanned ?? cur.total_files,
              total_directories: prog?.directories_scanned ?? cur.total_directories,
              total_size: prog?.total_size ?? cur.total_size,
              error_count: prog?.errors ?? cur.error_count,
            });
          }
          setIsScanning(false);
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

    void setupListeners();

    return () => {
      active = false;
      throttler.cancel();
      unlistenRefs.current.forEach((unlisten) => {
        try {
          unlisten();
        } catch {
          // Ignore cleanup errors
        }
      });
      unlistenRefs.current = [];
    };
  }, [pushScanProgressSample, setCurrentSession, setIsScanning, setLastError]);

  const toggleTheme = () => {
    const themes: ('dark' | 'light' | 'system')[] = ['dark', 'light', 'system'];
    const currentIndex = themes.indexOf(theme);
    const nextTheme = themes[(currentIndex + 1) % themes.length];
    setTheme(nextTheme);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < allNavigation.length) {
        e.preventDefault();
        navigate(allNavigation[idx].path);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        setTheme(theme === 'dark' ? 'light' : 'dark');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, setTheme, theme]);

  const handleQuickCancelScan = async () => {
    try {
      await scannerApi.cancelScan();
    } catch (error) {
      setLastError(`Failed to cancel scan: ${error}`);
    }
  };

  const getThemeIcon = () => {
    switch (theme) {
      case 'dark':
        return <Moon className="w-4 h-4 flex-shrink-0" />;
      case 'light':
        return <Sun className="w-4 h-4 flex-shrink-0" />;
      default:
        return <Monitor className="w-4 h-4 flex-shrink-0" />;
    }
  };

  const currentPage = allNavigation.find((n) => n.path === location.pathname);

  return (
    <div className="sp-layout">
      <aside className={`sp-sidebar ${collapsed ? 'collapsed' : ''}`}>
        <div className="sp-sidebar-header">
          {!collapsed && (
            <div className="sp-sidebar-logo">
              <div className="w-6 h-6 rounded-md bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center flex-shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <span className="font-semibold text-[14px] tracking-tight text-[var(--color-text-primary)] truncate">
                SpacePilot
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="sp-sidebar-nav" aria-label="Main navigation">
          {primaryNavigation.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`sp-sidebar-item ${isActive ? 'active' : ''} ${collapsed ? 'collapsed' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                {!collapsed && <span className="nav-label truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="sp-sidebar-footer">
          <NavLink
            to="/settings"
            className={`sp-sidebar-item ${location.pathname === '/settings' ? 'active' : ''} ${collapsed ? 'collapsed' : ''}`}
            aria-current={location.pathname === '/settings' ? 'page' : undefined}
            title={collapsed ? 'Settings' : undefined}
          >
            <Settings className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            {!collapsed && <span className="nav-label truncate">Settings</span>}
          </NavLink>

          <button
            type="button"
            onClick={toggleTheme}
            className={`sp-sidebar-item w-full text-left border-0 bg-transparent cursor-pointer ${collapsed ? 'collapsed' : ''}`}
            aria-label={`Current theme: ${theme}. Click to change.`}
            title={`Theme: ${theme}`}
          >
            {getThemeIcon()}
            {!collapsed && (
              <span className="nav-label capitalize truncate">Theme: {theme}</span>
            )}
          </button>

          {!collapsed && (
            <div className="px-2.5 pt-1.5 pb-0.5 text-[11px] text-[var(--color-text-muted)] flex items-center justify-between">
              <span>v1.1.0</span>
              <span>Local SQLite</span>
            </div>
          )}
        </div>
      </aside>

      <main className="sp-layout-main">
        <header className="sp-header">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-[var(--color-text-muted)] hidden sm:inline">
              SpacePilot
            </span>
            <span className="text-xs text-[var(--color-text-muted)] hidden sm:inline">/</span>
            <h1 className="sp-header-title truncate">{currentPage?.label || 'SpacePilot'}</h1>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {is_scanning ? (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-medium sp-fade-in-up">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span className="sp-tabular">
                  {scan_progress?.stage === 'hashing'
                    ? 'Hashing'
                    : scan_progress?.stage === 'analyzing'
                      ? 'Analyzing'
                      : scan_progress?.stage === 'saving'
                        ? 'Saving'
                        : 'Scanning'}
                  {scan_progress?.current_drive ? ` ${scan_progress.current_drive}:` : ''}
                  {scan_progress ? ` • ${scan_progress.files_scanned.toLocaleString()} files` : '…'}
                </span>
                <button
                  type="button"
                  onClick={handleQuickCancelScan}
                  className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-[11px] transition-colors"
                  aria-label="Cancel active scan"
                >
                  <Square className="w-2.5 h-2.5" aria-hidden="true" />
                  Stop
                </button>
              </div>
            ) : current_session ? (
              <span className="text-xs text-[var(--color-text-muted)] hidden md:inline font-mono">
                Session #{current_session.id ?? '—'} • {current_session.drive_letters.join(', ')}: •{' '}
                {formatBytes(current_session.total_size)}
              </span>
            ) : null}

            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              aria-label={`Switch theme (current: ${theme})`}
              title={`Theme: ${theme}`}
              icon={getThemeIcon()}
            >
              <StatusBadge variant="gray" size="sm" className="capitalize">
                {theme}
              </StatusBadge>
            </Button>
          </div>
        </header>

        <div className="sp-page-content">
          {last_error && (
            <div
              role="alert"
              className="sp-alert sp-alert-error mb-4 justify-between"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span className="text-[13px] truncate">{last_error}</span>
              </div>
              <button
                type="button"
                onClick={() => setLastError(null)}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors flex-shrink-0"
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
