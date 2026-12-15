import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useState } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/hooks/useTheme';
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
          <Outlet />
        </div>
      </main>
    </div>
  );
}