import { useEffect, useState } from 'react';
import {
  Palette,
  HardDrive,
  FolderOpen,
  Trash2,
  Shield,
  Database,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sun,
  Moon,
  Monitor,
  Bell,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { settingsApi, cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import { useTheme } from '@/hooks/useTheme';
import { validateExcludedPath } from '@/utils/pathValidation';
import { formatBytes } from '@/utils/format';
import { PageHeader } from '@/components/ui/PageHeader';

interface NotificationPrefs {
  scanCompleted: boolean;
  cleanupCompleted: boolean;
  inlineAlerts: boolean;
}

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  scanCompleted: true,
  cleanupCompleted: true,
  inlineAlerts: true,
};

export default function Settings() {
  const { settings, setSettings } = useStore();
  const { theme, setTheme, reducedMotion, setReducedMotion } = useTheme();
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [excludedPathErrors, setExcludedPathErrors] = useState<(string | null)[]>([]);
  const [defaultCleanupMethod, setDefaultCleanupMethod] = useState<'recycle_bin' | 'quarantine'>(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('spacepilot-cleanup-method') : null;
    return saved === 'quarantine' ? 'quarantine' : 'recycle_bin';
  });
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() => {
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('spacepilot-notifications')
          : null;
      return raw ? { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(raw) } : DEFAULT_NOTIFICATION_PREFS;
    } catch {
      return DEFAULT_NOTIFICATION_PREFS;
    }
  });
  const [quarantineSize, setQuarantineSize] = useState(0);
  const [quarantineLoading, setQuarantineLoading] = useState(false);
  const [quarantineError, setQuarantineError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('general');
  const [dbActionMessage, setDbActionMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'clear_quarantine' | 'vacuum' | 'reindex' | null>(
    null
  );

  const computePathErrors = (paths: string[]): (string | null)[] =>
    paths.map((p) => validateExcludedPath(p).error);

  const hasPathErrors = excludedPathErrors.some((err) => Boolean(err));

  useEffect(() => {
    void loadQuarantineSize();
  }, [activeSection]);

  const loadQuarantineSize = async () => {
    setQuarantineLoading(true);
    setQuarantineError(null);
    try {
      const size = await cleanerApi.getQuarantineSize();
      setQuarantineSize(typeof size === 'number' ? size : 0);
    } catch (error) {
      setQuarantineError(error instanceof Error ? error.message : 'Failed to load quarantine size');
    } finally {
      setQuarantineLoading(false);
    }
  };

  const handleSave = async () => {
    const perPathErrors = computePathErrors(settings.excluded_paths);
    if (perPathErrors.some((err) => Boolean(err))) {
      setExcludedPathErrors(perPathErrors);
      return;
    }
    setExcludedPathErrors([]);
    setSaveError(null);
    setSaving(true);
    try {
      const cleanedExcludedPaths = settings.excluded_paths.map((p) => p.trim()).filter(Boolean);
      const nextSettings = { ...settings, excluded_paths: cleanedExcludedPaths };
      setSettings(nextSettings);
      await settingsApi.updateSettings(nextSettings);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const updateNotificationPref = (patch: Partial<NotificationPrefs>) => {
    const next = { ...notificationPrefs, ...patch };
    setNotificationPrefs(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('spacepilot-notifications', JSON.stringify(next));
    }
  };

  const executeConfirmedAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === 'clear_quarantine') {
      try {
        await cleanerApi.clearQuarantine();
        await loadQuarantineSize();
      } catch (error) {
        setQuarantineError(error instanceof Error ? error.message : 'Failed to clear quarantine');
      }
    } else if (action === 'vacuum') {
      try {
        await settingsApi.vacuumDatabase();
        setDbActionMessage({ type: 'info', text: 'Database vacuum completed successfully.' });
      } catch (error) {
        setDbActionMessage({
          type: 'error',
          text: `Database vacuum failed: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    } else if (action === 'reindex') {
      try {
        await settingsApi.reindexDatabase();
        setDbActionMessage({ type: 'info', text: 'Database reindex completed successfully.' });
      } catch (error) {
        setDbActionMessage({
          type: 'error',
          text: `Database reindex failed: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }
  };

  const sections = [
    { id: 'general', label: 'General', icon: Palette },
    { id: 'scanning', label: 'Scanning', icon: HardDrive },
    { id: 'cleanup', label: 'Cleanup', icon: Trash2 },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
    { id: 'storage', label: 'Storage', icon: Database },
    { id: 'about', label: 'About', icon: Info },
  ];

  const themeOptions = [
    { value: 'dark' as const, label: 'Dark', desc: 'Dark slate surfaces', icon: Moon },
    { value: 'light' as const, label: 'Light', desc: 'Crisp light surfaces', icon: Sun },
    { value: 'system' as const, label: 'System', desc: 'Matches Windows theme', icon: Monitor },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        breadcrumb="Configuration / Preferences"
        description="Appearance, scan behavior, cleanup safety, notifications, and database maintenance"
        action={
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleSave()}
            disabled={saving || hasPathErrors}
            icon={<Save className="w-3.5 h-3.5" />}
          >
            {saving ? 'Saving…' : hasPathErrors ? 'Fix invalid paths' : 'Save Settings'}
          </Button>
        }
      />

      {saveSuccess && (
        <div className="sp-alert sp-alert-success">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>Settings saved successfully</span>
        </div>
      )}

      {saveError && (
        <div role="alert" className="sp-alert sp-alert-error">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>Failed to save settings: {saveError}</span>
        </div>
      )}

      {dbActionMessage && (
        <div
          className={`sp-alert ${
            dbActionMessage.type === 'info' ? 'sp-alert-success' : 'sp-alert-error'
          }`}
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{dbActionMessage.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <aside className="lg:col-span-1 space-y-3">
          <Card padding="none">
            <nav className="p-1.5 flex flex-col gap-0.5" aria-label="Settings sections">
              {sections.map((section) => {
                const Icon = section.icon;
                const active = activeSection === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSection(section.id)}
                    className={`flex items-center gap-2.5 h-8 px-2.5 rounded-md text-[13px] font-medium text-left transition-colors ${
                      active
                        ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-semibold'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span>{section.label}</span>
                  </button>
                );
              })}
            </nav>
          </Card>

          <Card padding="sm">
            <div className="text-xs font-semibold text-[var(--color-text-primary)] mb-2">
              Application Info
            </div>
            <div className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
              <div className="flex justify-between">
                <span>Version</span>
                <span className="font-mono text-[var(--color-text-primary)]">1.1.0</span>
              </div>
              <div className="flex justify-between">
                <span>Platform</span>
                <span className="font-mono text-[var(--color-text-primary)]">Windows 10/11</span>
              </div>
              <div className="flex justify-between">
                <span>Database</span>
                <span className="font-mono text-[var(--color-text-primary)]">SQLite WAL</span>
              </div>
            </div>
          </Card>
        </aside>

        <div className="lg:col-span-3 space-y-3">
          {activeSection === 'general' && (
            <>
              <Card padding="sm">
                <CardHeader className="mb-3">
                  <CardTitle>Appearance</CardTitle>
                  <CardDescription>Select color theme for SpacePilot</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {themeOptions.map((option) => {
                      const Icon = option.icon;
                      const isSelected = theme === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setTheme(option.value)}
                          className={`p-3 rounded-lg border text-left transition-colors ${
                            isSelected
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]'
                              : 'border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <Icon className="w-4 h-4 text-[var(--color-primary)]" />
                            <span className="font-semibold text-[13px] text-[var(--color-text-primary)]">
                              {option.label}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--color-text-secondary)]">
                            {option.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              <Card padding="sm">
                <CardHeader className="mb-3">
                  <CardTitle>Motion & Animations</CardTitle>
                  <CardDescription>
                    Control subtle transitions and live scan activity animations
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <label className="flex items-start gap-2.5 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reducedMotion}
                      onChange={(e) => setReducedMotion(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                    />
                    <span>
                      <span className="font-medium text-[var(--color-text-primary)] block">
                        Reduce non-essential animations
                      </span>
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        Minimizes scanning motion, panel transitions, and chart animations. OS reduced-motion preferences are also respected automatically.
                      </span>
                    </span>
                  </label>
                </CardContent>
              </Card>

              <Card padding="sm">
                <CardHeader className="mb-3">
                  <CardTitle>Language</CardTitle>
                  <CardDescription>Application display language</CardDescription>
                </CardHeader>
                <CardContent>
                  <Select
                    value="en"
                    disabled
                    onChange={() => {}}
                    options={[{ value: 'en', label: 'English (Default)' }]}
                    hint="Additional interface languages are not yet enabled."
                    className="w-64"
                  />
                </CardContent>
              </Card>
            </>
          )}

          {activeSection === 'scanning' && (
            <>
              <Card padding="sm">
                <CardHeader className="mb-3">
                  <CardTitle>Scan Preferences</CardTitle>
                  <CardDescription>Control which volumes and file types are indexed</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[13px]">
                    {[
                      {
                        key: 'scan_hidden_files' as const,
                        label: 'Scan hidden files and dotfiles',
                      },
                      {
                        key: 'scan_system_files' as const,
                        label: 'Include system directories (read-only)',
                      },
                      {
                        key: 'include_removable_drives' as const,
                        label: 'Include removable drives by default',
                      },
                      {
                        key: 'include_network_drives' as const,
                        label: 'Include network drives by default',
                      },
                      {
                        key: 'auto_refresh_drives' as const,
                        label: 'Auto-refresh drive list on startup',
                      },
                      {
                        key: 'show_protected_files' as const,
                        label: 'Show protected items in advisory results',
                      },
                    ].map((item) => (
                      <label key={item.key} className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings[item.key]}
                          onChange={(e) => setSettings({ [item.key]: e.target.checked })}
                          className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[var(--color-border)]">
                    <label className="sp-label">Large File Thresholds (bytes)</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {settings.large_file_thresholds.map((threshold, index) => (
                        <div key={index} className="space-y-1">
                          <Input
                            type="number"
                            value={threshold}
                            onChange={(e) => {
                              const newThresholds = [...settings.large_file_thresholds];
                              newThresholds[index] = Number(e.target.value);
                              setSettings({ large_file_thresholds: newThresholds });
                            }}
                            placeholder="Threshold"
                          />
                          <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                            {formatBytes(threshold)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card padding="sm">
                <CardHeader className="mb-3">
                  <CardTitle>Excluded Paths</CardTitle>
                  <CardDescription>Directories skipped during scanning and cleanup</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {settings.excluded_paths.map((path, index) => (
                    <div key={index} className="flex items-start gap-2">
                      <Input
                        value={path}
                        onChange={(e) => {
                          const newPaths = [...settings.excluded_paths];
                          newPaths[index] = e.target.value;
                          setSettings({ excluded_paths: newPaths });
                          setExcludedPathErrors(computePathErrors(newPaths));
                        }}
                        placeholder="C:\\Path\\To\\Exclude"
                        className="flex-1"
                        error={excludedPathErrors[index] || undefined}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove exclusion ${index + 1}`}
                        onClick={() => {
                          const newPaths = settings.excluded_paths.filter((_, i) => i !== index);
                          setSettings({ excluded_paths: newPaths });
                          setExcludedPathErrors(computePathErrors(newPaths));
                        }}
                        icon={<Trash2 className="w-4 h-4" />}
                      />
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const nextPaths = [...settings.excluded_paths, ''];
                      setSettings({ excluded_paths: nextPaths });
                      setExcludedPathErrors(computePathErrors(nextPaths));
                    }}
                    icon={<FolderOpen className="w-3.5 h-3.5" />}
                  >
                    Add Exclusion
                  </Button>
                  {hasPathErrors && (
                    <p className="text-xs text-[var(--color-error)]">
                      Fix invalid excluded paths before saving.
                    </p>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {activeSection === 'cleanup' && (
            <Card padding="sm">
              <CardHeader className="mb-3">
                <CardTitle>Cleanup Safety</CardTitle>
                <CardDescription>Configure confirmation, quarantine, and default cleanup action</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="flex items-center gap-2.5 text-[13px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.confirm_before_cleanup}
                    onChange={(e) => setSettings({ confirm_before_cleanup: e.target.checked })}
                    className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                  />
                  <span>Require confirmation dialog before moving or quarantining files</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="default-cleanup-method" className="sp-label">
                      Default Cleanup Method
                    </label>
                    <Select
                      id="default-cleanup-method"
                      value={defaultCleanupMethod}
                      onChange={(e) => {
                        const method =
                          e.target.value === 'quarantine' ? 'quarantine' : 'recycle_bin';
                        setDefaultCleanupMethod(method);
                        window.localStorage.setItem('spacepilot-cleanup-method', method);
                      }}
                      options={[
                        { value: 'recycle_bin', label: 'Recycle Bin (Recommended)' },
                        { value: 'quarantine', label: 'Quarantine Folder' },
                      ]}
                    />
                  </div>

                  <div>
                    <Input
                      label="Maximum Quarantine Size (bytes)"
                      type="number"
                      value={settings.max_quarantine_size}
                      onChange={(e) =>
                        setSettings({ max_quarantine_size: Number(e.target.value) })
                      }
                      hint={
                        quarantineLoading
                          ? 'Loading quarantine usage…'
                          : quarantineError
                            ? quarantineError
                            : `Used: ${formatBytes(quarantineSize)} / ${formatBytes(settings.max_quarantine_size)}`
                      }
                    />
                  </div>
                </div>

                <Input
                  label="Quarantine Folder Location"
                  value={settings.quarantine_location}
                  onChange={(e) => setSettings({ quarantine_location: e.target.value })}
                  placeholder="Default (%APPDATA%\SpacePilot\quarantine)"
                />

                <div className="pt-2 border-t border-[var(--color-border)]">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmAction('clear_quarantine')}
                    disabled={quarantineLoading}
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    Clear All Quarantined Files
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {activeSection === 'notifications' && (
            <Card padding="sm">
              <CardHeader className="mb-3">
                <CardTitle>Notifications</CardTitle>
                <CardDescription>Control in-app status alerts for background operations</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-[13px]">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationPrefs.scanCompleted}
                    onChange={(e) => updateNotificationPref({ scanCompleted: e.target.checked })}
                    className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                  />
                  <span>Notify when a drive scan finishes or encounters errors</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationPrefs.cleanupCompleted}
                    onChange={(e) =>
                      updateNotificationPref({ cleanupCompleted: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                  />
                  <span>Show summary dialog after cleanup or quarantine operations</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationPrefs.inlineAlerts}
                    onChange={(e) => updateNotificationPref({ inlineAlerts: e.target.checked })}
                    className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                  />
                  <span>Display inline banner alerts for recoverable errors</span>
                </label>
              </CardContent>
            </Card>
          )}

          {activeSection === 'privacy' && (
            <Card padding="sm">
              <CardHeader className="mb-3">
                <CardTitle>Privacy & Windows Filesystem Safety</CardTitle>
                <CardDescription>Enforced invariants protecting OS integrity and user data</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {[
                  {
                    title: '100% Local Execution',
                    desc: 'All scanning, BLAKE3 hashing, and SQLite indexing remain strictly offline.',
                  },
                  {
                    title: 'Canonical Path Validation',
                    desc: 'Every cleanup path is canonicalized and checked against traversal attacks.',
                  },
                  {
                    title: 'Protected System Paths',
                    desc: 'Windows, Program Files, WinSxS, pagefile.sys, and registry hives are always blocked.',
                  },
                  {
                    title: 'Reparse-Point Guard',
                    desc: 'Symbolic links, junctions, and ancestor reparse points are never traversed or deleted.',
                  },
                  {
                    title: 'TOCTOU Identity Verification',
                    desc: 'File index, timestamp, and content hash are re-verified right before deletion.',
                  },
                  {
                    title: 'No Auto-Elevation',
                    desc: 'Never automatically requests UAC administrator privileges or weakens Windows security.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)]"
                  >
                    <div className="font-semibold text-[var(--color-text-primary)] mb-0.5">
                      {item.title}
                    </div>
                    <div className="text-[var(--color-text-secondary)]">{item.desc}</div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {activeSection === 'storage' && (
            <Card padding="sm">
              <CardHeader className="mb-3">
                <CardTitle>SQLite Database Maintenance</CardTitle>
                <CardDescription>Local persistence stored in %APPDATA%\SpacePilot\spacepilot.db</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-md border border-[var(--color-border)]">
                    <div className="text-[var(--color-text-muted)]">Engine</div>
                    <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      SQLite 3
                    </div>
                  </div>
                  <div className="p-2.5 rounded-md border border-[var(--color-border)]">
                    <div className="text-[var(--color-text-muted)]">Journal Mode</div>
                    <div className="font-semibold text-[var(--color-success)] mt-0.5">
                      WAL Enabled
                    </div>
                  </div>
                  <div className="p-2.5 rounded-md border border-[var(--color-border)]">
                    <div className="text-[var(--color-text-muted)]">Residency</div>
                    <div className="font-semibold text-[var(--color-primary)] mt-0.5">
                      Local Device
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmAction('vacuum')}
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                  >
                    Vacuum Database
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmAction('reindex')}
                    icon={<Database className="w-3.5 h-3.5" />}
                  >
                    Reindex Tables
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {activeSection === 'about' && (
            <Card padding="sm">
              <CardHeader className="mb-3">
                <CardTitle>About SpacePilot</CardTitle>
                <CardDescription>Windows Local Storage Analyzer & Safe Cleanup Utility</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2 p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)]">
                  <div>
                    <span className="text-[var(--color-text-muted)] block">Application</span>
                    <span className="font-semibold">SpacePilot</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-text-muted)] block">Version</span>
                    <span className="font-mono font-semibold">1.1.0</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-text-muted)] block">Runtime</span>
                    <span className="font-mono">Tauri 2 + Rust + WebView2</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-text-muted)] block">Hashing</span>
                    <span className="font-mono">BLAKE3 Content Verification</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'clear_quarantine'
            ? 'Clear Quarantine'
            : confirmAction === 'vacuum'
              ? 'Vacuum SQLite Database'
              : 'Reindex Database Tables'
        }
        description={
          confirmAction === 'clear_quarantine'
            ? 'Permanently delete all quarantined files? This action cannot be undone.'
            : confirmAction === 'vacuum'
              ? 'Vacuum the SQLite database to reclaim unused storage space?'
              : 'Rebuild all SQLite indexes for optimal query performance?'
        }
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => setConfirmAction(null)}
        confirmLabel="Confirm"
        variant={confirmAction === 'clear_quarantine' ? 'danger' : 'primary'}
      />
    </div>
  );
}
