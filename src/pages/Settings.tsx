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
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { settingsApi } from '@/services/api';
import { cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import { useTheme } from '@/hooks/useTheme';
import { validateExcludedPaths } from '@/utils/pathValidation';
import './Settings.css';

export default function Settings() {
  const { settings, setSettings } = useStore();
  const { theme, setTheme } = useTheme();
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [excludedPathErrors, setExcludedPathErrors] = useState<string[]>([]);
  const [quarantineSize, setQuarantineSize] = useState(0);
  const [quarantineLoading, setQuarantineLoading] = useState(false);
  const [quarantineError, setQuarantineError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('general');
  const [dbActionMessage, setDbActionMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  
  // Refresh quarantine size whenever the settings page becomes active.
  useEffect(() => {
    loadQuarantineSize();
  }, [activeSection]);
  
  const loadQuarantineSize = async () => {
    setQuarantineLoading(true);
    setQuarantineError(null);
    try {
      const size = await cleanerApi.getQuarantineSize();
      setQuarantineSize(size);
    } catch (error) {
      setQuarantineError(error instanceof Error ? error.message : 'Failed to load quarantine size');
      console.error('Failed to load quarantine size:', error);
    } finally {
      setQuarantineLoading(false);
    }
  };
  
  const handleSave = async () => {
    const { valid } = validateExcludedPaths(settings.excluded_paths);
    if (!valid) {
      setExcludedPathErrors(validateExcludedPaths(settings.excluded_paths).errors);
      return;
    }
    setExcludedPathErrors([]);
    setSaving(true);
    try {
      await settingsApi.updateSettings(settings);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Failed to save settings:', error);
    } finally {
      setSaving(false);
    }
  };
  
  const handleClearQuarantine = async () => {
    if (!confirm('Are you sure you want to clear all quarantined files? This cannot be undone.')) return;
    try {
      await cleanerApi.clearQuarantine();
      await loadQuarantineSize();
    } catch (error) {
      console.error('Failed to clear quarantine:', error);
      setQuarantineError(error instanceof Error ? error.message : 'Failed to clear quarantine');
    }
  };
  
  const handleVacuumDatabase = async () => {
    if (!window.confirm('Vacuum the SQLite database to reclaim space? This may take a moment.')) return;
    try {
      await settingsApi.vacuumDatabase();
      setDbActionMessage({ type: 'info', text: 'Database vacuum completed successfully.' });
    } catch (error) {
      setDbActionMessage({ type: 'error', text: 'Database vacuum failed: ' + (error instanceof Error ? error.message : String(error)) });
    }
  };

  const handleReindexTables = async () => {
    if (!window.confirm('Reindex all database tables? This may take a moment.')) return;
    try {
      await settingsApi.reindexDatabase();
      setDbActionMessage({ type: 'info', text: 'Database reindex completed successfully.' });
    } catch (error) {
      setDbActionMessage({ type: 'error', text: 'Database reindex failed: ' + (error instanceof Error ? error.message : String(error)) });
    }
  };

  const handleClearAllHistory = async () => {
    if (!window.confirm('Clear all scan history, cleanup history, and quarantine records? This cannot be undone.')) return;
    setDbActionMessage({ type: 'info', text: 'Clear all history requires backend support (not yet implemented).' });
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  const sections = [
    { id: 'general', label: 'General', icon: Palette },
    { id: 'scanning', label: 'Scanning', icon: HardDrive },
    { id: 'cleanup', label: 'Cleanup', icon: Trash2 },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
    { id: 'storage', label: 'Storage', icon: Database },
  ];
  
  return (
    <div className="settings">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 mb-2">Settings</h1>
        <p className="text-surface-500 dark:text-surface-400">Configure SpacePilot to your preferences</p>
      </div>
      
        {saveSuccess && (
          <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg flex items-center gap-3 animate-slide-down">
            <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
            <span className="text-green-800 dark:text-green-200">Settings saved successfully</span>
          </div>
        )}
        
        {dbActionMessage && (
          <div className={`mb-6 p-4 rounded-lg flex items-center gap-3 ${dbActionMessage.type === 'info' ? 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800' : 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'}`}>
            <div className={`w-5 h-5 ${dbActionMessage.type === 'info' ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'}`}>
              {dbActionMessage.type === 'info' ? <AlertTriangle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <span className={`text-sm ${dbActionMessage.type === 'info' ? 'text-blue-800 dark:text-blue-400' : 'text-red-800 dark:text-red-400'}`}>
              {dbActionMessage.text}
            </span>
          </div>
        )}
      
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <aside className="lg:col-span-1">
          <Card>
            <CardContent className="p-2">
              <nav className="settings-nav" aria-label="Settings sections">
                {sections.map(section => {
                  const Icon = section.icon;
                  return (
                    <button
                      key={section.id}
                      onClick={() => setActiveSection(section.id)}
                      className={`settings-nav-item w-full ${activeSection === section.id ? 'active' : ''}`}
                    >
                      <Icon className="w-5 h-5" />
                      <span>{section.label}</span>
                    </button>
                  );
                })}
              </nav>
            </CardContent>
          </Card>
          
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">About</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-surface-500 dark:text-surface-400">
              <div className="flex justify-between">
                <span>Version</span>
                <span className="font-mono text-surface-900 dark:text-surface-100">1.0.0</span>
              </div>
              <div className="flex justify-between">
                <span>Build</span>
                <span className="font-mono text-surface-900 dark:text-surface-100">2024.12.15</span>
              </div>
              <div className="flex justify-between">
                <span>Platform</span>
                <span className="font-mono text-surface-900 dark:text-surface-100">Windows 10/11</span>
              </div>
            </CardContent>
          </Card>
        </aside>
        
        <main className="lg:col-span-3 space-y-6">
          {activeSection === 'general' && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Appearance</CardTitle>
                  <CardDescription>Customize how SpacePilot looks</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <label className="label">Theme</label>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { value: 'dark', label: 'Dark', icon: '🌙' },
                        { value: 'light', label: 'Light', icon: '☀️' },
                        { value: 'system', label: 'System', icon: '💻' },
                      ].map(option => (
                        <button
                          key={option.value}
                          onClick={() => setTheme(option.value as any)}
                          className={`p-4 rounded-lg border-2 transition-all ${
                            theme === option.value
                              ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/20'
                              : 'border-surface-200 dark:border-surface-700 hover:border-surface-300 dark:hover:border-surface-600'
                          }`}
                        >
                          <div className="text-2xl mb-2">{option.icon}</div>
                          <div className="font-medium">{option.label}</div>
                          <div className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                            {option.value === 'system' ? 'Follows system setting' : `${option.value.charAt(0).toUpperCase() + option.value.slice(1)} mode`}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle>Language</CardTitle>
                  <CardDescription>Select your preferred language</CardDescription>
                </CardHeader>
                <CardContent>
                  <Select
                    value="en"
                    onChange={() => {}}
                    options={[
                      { value: 'en', label: 'English' },
                      { value: 'es', label: 'Español' },
                      { value: 'fr', label: 'Français' },
                      { value: 'de', label: 'Deutsch' },
                      { value: 'ja', label: '日本語' },
                      { value: 'zh', label: '中文' },
                    ]}
                    className="w-64"
                  />
                </CardContent>
              </Card>
            </>
          )}
          
          {activeSection === 'scanning' && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Scan Behavior</CardTitle>
                  <CardDescription>Configure what gets scanned</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.scan_hidden_files}
                          onChange={(e) => setSettings({ scan_hidden_files: e.target.checked })}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span>Scan hidden files and folders</span>
                      </label>
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.scan_system_files}
                          onChange={(e) => setSettings({ scan_system_files: e.target.checked })}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span>Include system directories (requires admin)</span>
                      </label>
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.include_removable_drives}
                          onChange={(e) => setSettings({ include_removable_drives: e.target.checked })}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span>Include removable drives by default</span>
                      </label>
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.include_network_drives}
                          onChange={(e) => setSettings({ include_network_drives: e.target.checked })}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span>Include network drives by default</span>
                      </label>
                    </div>
                    <div className="space-y-4">
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.auto_refresh_drives}
                          onChange={(e) => setSettings({ auto_refresh_drives: e.target.checked })}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span>Auto-refresh drive list on startup</span>
                      </label>
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.show_protected_files}
                          onChange={(e) => setSettings({ show_protected_files: e.target.checked })}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span>Show protected files in results</span>
                      </label>
                    </div>
                  </div>
                  
                  <div>
                    <label className="label">Large File Thresholds (bytes)</label>
                    <div className="flex flex-wrap gap-2">
                      {settings.large_file_thresholds.map((threshold, index) => (
                        <Input
                          key={index}
                          type="number"
                          value={threshold}
                          onChange={(e) => {
                            const newThresholds = [...settings.large_file_thresholds];
                            newThresholds[index] = Number(e.target.value);
                            setSettings({ large_file_thresholds: newThresholds });
                          }}
                          className="w-32"
                          placeholder="Threshold"
                        />
                      ))}
                    </div>
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-2">
                      Files larger than these thresholds will be highlighted in analysis
                    </p>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle>Excluded Paths</CardTitle>
                  <CardDescription>Paths that will be skipped during scanning</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {settings.excluded_paths.map((path, index) => (
                      <div key={index} className="flex gap-2">
                        <Input
                          value={path}
                          onChange={(e) => {
                            const newPaths = [...settings.excluded_paths];
                            newPaths[index] = e.target.value;
                            setSettings({ excluded_paths: newPaths });
                            const { valid, errors } = validateExcludedPaths(newPaths);
                            setExcludedPathErrors(valid ? [] : errors);
                          }}
                          placeholder="C:\\Path\\To\\Exclude"
                          className="flex-1"
                          aria-invalid={excludedPathErrors[index] ? 'true' : 'false'}
                        />
                        {excludedPathErrors[index] && (
                          <span className="text-xs text-red-600 dark:text-red-400 mt-1">
                            {excludedPathErrors[index]}
                          </span>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => {
                          const newPaths = settings.excluded_paths.filter((_, i) => i !== index);
                          setSettings({ excluded_paths: newPaths });
                          const { valid, errors } = validateExcludedPaths(newPaths);
                          setExcludedPathErrors(valid ? [] : errors);
                        }} icon={<Trash2 className="w-4 h-4" />} />
                      </div>
                    ))}
                    <Button variant="secondary" size="sm" onClick={() => {
                      setSettings({ excluded_paths: [...settings.excluded_paths, ''] });
                      const { valid, errors } = validateExcludedPaths([...settings.excluded_paths, '']);
                      setExcludedPathErrors(valid ? [] : errors);
                    }} icon={<FolderOpen className="w-4 h-4" />}>
                      Add Exclusion
                    </Button>
                    {excludedPathErrors.length > 0 && (
                      <p className="text-xs text-red-600 dark:text-red-400 mt-2">
                        Fix invalid excluded paths before saving.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
          
          {activeSection === 'cleanup' && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Cleanup Behavior</CardTitle>
                  <CardDescription>Configure how files are cleaned up</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <label className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={settings.confirm_before_cleanup}
                      onChange={(e) => setSettings({ confirm_before_cleanup: e.target.checked })}
                      className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span>Show confirmation dialog before cleanup</span>
                  </label>
                  
                  <div>
                    <label className="label">Default Cleanup Method</label>
                    <Select
                      value={settings.quarantine_location || 'recycle_bin'}
                      onChange={(e) => setSettings({ quarantine_location: e.target.value })}
                      options={[
                        { value: 'recycle_bin', label: 'Recycle Bin (Recommended)' },
                        { value: 'quarantine', label: 'Quarantine Folder' },
                      ]}
                      className="w-64"
                    />
                  </div>
                  
                  <div>
                    <label className="label">Maximum Quarantine Size</label>
                    <Input
                      type="number"
                      value={settings.max_quarantine_size}
                      onChange={(e) => setSettings({ max_quarantine_size: Number(e.target.value) })}
                      className="w-48"
                    />
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">
                      {quarantineLoading ? (
                        <span className="animate-pulse">Loading...</span>
                      ) : quarantineError ? (
                        <span className="text-red-500 dark:text-red-400">{quarantineError}</span>
                      ) : (
                        <>Current: {formatBytes(quarantineSize)} / {formatBytes(settings.max_quarantine_size)}</>
                      )}
                    </p>
                  </div>
                  
                  <Button variant="danger" onClick={handleClearQuarantine} disabled={quarantineLoading} icon={<Trash2 className="w-4 h-4" />}>
                    {quarantineLoading ? 'Clearing...' : 'Clear All Quarantined Files'}
                  </Button>
                </CardContent>
              </Card>
            </>
          )}
          
          {activeSection === 'privacy' && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Privacy</CardTitle>
                  <CardDescription>SpacePilot is designed with privacy in mind</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
                    <div className="flex items-center gap-3">
                      <CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400" />
                      <div>
                        <h4 className="font-medium text-green-800 dark:text-green-200">No Data Collection</h4>
                        <p className="text-green-700 dark:text-green-300 text-sm">
                          SpacePilot does not collect, transmit, or store any personal data. All scanning and analysis happens locally on your machine.
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                    <div className="flex items-center gap-3">
                      <Shield className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                      <div>
                        <h4 className="font-medium text-blue-800 dark:text-blue-200">Local-First Architecture</h4>
                        <p className="text-blue-700 dark:text-blue-300 text-sm">
                          All file metadata, scan results, and cleanup history are stored in a local SQLite database. Nothing leaves your computer.
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                      <div>
                        <h4 className="font-medium text-purple-800 dark:text-purple-200">No Network Required</h4>
                        <p className="text-purple-700 dark:text-purple-300 text-sm">
                          SpacePilot works completely offline. No internet connection is required for any functionality.
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <h4 className="font-medium">What We Store Locally:</h4>
                    <ul className="list-disc list-inside text-sm text-surface-600 dark:text-surface-400 space-y-1">
                      <li>Drive information and scan sessions</li>
                      <li>File metadata (paths, sizes, timestamps)</li>
                      <li>Cleanup operation history</li>
                      <li>Quarantine records for restoration</li>
                      <li>User preferences (theme, scan settings)</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle>Security</CardTitle>
                  <CardDescription>Built-in protections for your data</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      { title: 'Path Validation', desc: 'All paths are canonicalized and validated before any operation' },
                      { title: 'Protected Directories', desc: 'System directories are never eligible for cleanup' },
                      { title: 'Reparse Point Handling', desc: 'Symbolic links and junctions are never followed' },
                      { title: 'File Identity Verification', desc: 'Files are re-verified immediately before deletion' },
                      { title: 'No Auto-Elevation', desc: 'Application never requests admin privileges automatically' },
                      { title: 'Recycle Bin Default', desc: 'Files are moved to Recycle Bin by default, not permanently deleted' },
                    ].map(item => (
                      <div key={item.title} className="p-4 border border-surface-200 dark:border-surface-700 rounded-lg">
                        <h4 className="font-medium text-surface-900 dark:text-surface-100 mb-1">{item.title}</h4>
                        <p className="text-sm text-surface-500 dark:text-surface-400">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
          
          {activeSection === 'storage' && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Database</CardTitle>
                  <CardDescription>Local SQLite database management</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="text-center p-4">
                      <CardContent>
                        <div className="text-3xl font-bold text-primary-600 dark:text-primary-400">SQLite</div>
                        <div className="text-sm text-surface-500 dark:text-surface-400">Database Engine</div>
                      </CardContent>
                    </Card>
                    <Card className="text-center p-4">
                      <CardContent>
                        <div className="text-3xl font-bold text-green-600 dark:text-green-400">WAL Mode</div>
                        <div className="text-sm text-surface-500 dark:text-surface-400">Journal Mode</div>
                      </CardContent>
                    </Card>
                    <Card className="text-center p-4">
                      <CardContent>
                        <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">Encrypted</div>
                        <div className="text-sm text-surface-500 dark:text-surface-400">At Rest</div>
                      </CardContent>
                    </Card>
                  </div>
                  
                  <div className="flex gap-3">
                    <Button variant="secondary" onClick={handleVacuumDatabase} icon={<RefreshCw className="w-4 h-4" />}>
                      Vacuum Database
                    </Button>
                    <Button variant="secondary" onClick={handleReindexTables} icon={<Database className="w-4 h-4" />}>
                      Reindex Tables
                    </Button>
                    <Button variant="danger" onClick={handleClearAllHistory} icon={<Trash2 className="w-4 h-4" />}>
                      Clear All History
                    </Button>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle>Data Location</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="p-4 bg-surface-100 dark:bg-surface-800 rounded-lg font-mono text-sm">
                    %APPDATA%\\SpacePilot\\spacepilot.db
                  </div>
                  <p className="text-sm text-surface-500 dark:text-surface-400 mt-2">
                    All application data is stored in your user profile directory. You can back up or remove this folder to reset the application.
                  </p>
                </CardContent>
              </Card>
            </>
          )}
        </main>
      </div>
      
      <div className="mt-8 flex justify-end gap-3">
        <Button variant="secondary" onClick={handleSave} disabled={saving || excludedPathErrors.length > 0} icon={<Save className="w-4 h-4" />}>
          {saving ? 'Saving...' : excludedPathErrors.length > 0 ? 'Fix invalid paths' : 'Save Settings'}
        </Button>
      </div>
    </div>
  );
}