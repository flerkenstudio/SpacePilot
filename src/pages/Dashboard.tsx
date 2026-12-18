import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HardDrive,
  Trash2,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Play,
  ExternalLink,
  Copy,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { drivesApi, historyApi, scannerApi } from '@/services/api';
import { useStore } from '@/store';

export default function Dashboard() {
  const navigate = useNavigate();
  const {
    drives,
    setDrives,
    selected_drives,
    setSelectedDrives,
    toggleDrive,
    scan_progress,
    current_session,
    setCurrentSession,
    is_scanning,
    setIsScanning,
    setLastError,
    resetScanData,
  } = useStore();

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDrives();
    loadLastScan();
  }, []);

  const loadDrives = async () => {
    try {
      const drivesData = await drivesApi.getDrives();
      if (!Array.isArray(drivesData)) {
        setLastError('Failed to load drives: unexpected response from backend');
        return;
      }
      setDrives(drivesData);

      const fixedDrives = drivesData
        .filter((d) => d.drive_type === 'fixed' && d.is_accessible)
        .map((d) => d.letter);

      if (fixedDrives.length > 0) {
        setSelectedDrives(fixedDrives);
      }
    } catch (error) {
      setLastError(`Failed to load drives: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  const loadLastScan = async () => {
    if (current_session) return;
    try {
      const history = await historyApi.getScanHistory(1);
      if (history.length > 0) {
        setCurrentSession(history[0]);
      }
    } catch {
      // Ignore history load error on initial dashboard load
    }
  };

  const handleScanAll = async () => {
    const fixedDrives = drives
      .filter((d) => d.drive_type === 'fixed' && d.is_accessible)
        .map((d) => d.letter);

    if (fixedDrives.length === 0) {
      setLastError('No accessible fixed drives found');
      return;
    }

    setSelectedDrives(fixedDrives);
    await startScan(fixedDrives);
  };

  const handleScanSelected = async () => {
    if (selected_drives.length === 0) {
      setLastError('No drives selected');
      return;
    }

    await startScan(selected_drives);
  };

  const startScan = async (driveLetters: string[]) => {
    try {
      resetScanData();
      setIsScanning(true);
      const session = await scannerApi.startScan(driveLetters);
      setCurrentSession(session);
      setIsScanning(false);
      navigate('/drives');
    } catch (error) {
      setLastError(`Scan failed: ${error}`);
      setIsScanning(false);
    }
  };

  const handleCancelScan = async () => {
    try {
      await scannerApi.cancelScan();
    } catch (error) {
      setLastError(`Failed to cancel scan: ${error}`);
    }
  };

  const totalSpace = drives.reduce((sum, d) => sum + d.total_space, 0);
  const usedSpace = drives.reduce((sum, d) => sum + d.used_space, 0);
  const freeSpace = drives.reduce((sum, d) => sum + d.free_space, 0);
  const usagePercent = totalSpace > 0 ? (usedSpace / totalSpace) * 100 : 0;

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getDriveTypeLabel = (type: string) => {
    switch (type) {
      case 'fixed': return 'Local Disk';
      case 'removable': return 'Removable';
      case 'network': return 'Network';
      case 'cdrom': return 'CD/DVD';
      default: return 'Unknown';
    }
  };

  const getDriveTypeColor = (type: string) => {
    switch (type) {
      case 'fixed': return 'blue';
      case 'removable': return 'green';
      case 'network': return 'purple';
      case 'cdrom': return 'gray';
      default: return 'gray';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="dashboard space-y-6">
      {/* Header */}
      <div className="sp-page-header">
        <h1 className="sp-page-title">Dashboard</h1>
        <p className="sp-page-description">Overview of your storage and connected drives</p>
      </div>

      {/* Error state banner (kept visible - never hidden) */}
      {current_session?.status === 'failed' && (
        <div className="sp-alert sp-alert-error">
          <AlertTriangle className="w-5 h-5 sp-alert-icon" />
          <span>Last scan encountered an error. You can start a new scan below.</span>
        </div>
      )}

      {/* Overview metrics */}
      <div className="sp-grid-4">
        <Card className="sp-metric-card">
          <CardContent className="p-0 sp-card-content">
            <div className="flex items-center justify-between">
              <div>
                <p className="sp-metric-label">Total Storage</p>
                <p className="sp-metric-value">{formatBytes(totalSpace)}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                <HardDrive className="w-5 h-5 text-primary-600 dark:text-primary-400" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="sp-metric-card">
          <CardContent className="p-0 sp-card-content">
            <div className="flex items-center justify-between">
              <div>
                <p className="sp-metric-label">Used Space</p>
                <p className="sp-metric-value">{formatBytes(usedSpace)}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="sp-metric-card">
          <CardContent className="p-0 sp-card-content">
            <div className="flex items-center justify-between">
              <div>
                <p className="sp-metric-label">Free Space</p>
                <p className="sp-metric-value">{formatBytes(freeSpace)}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="sp-metric-card">
          <CardContent className="p-0 sp-card-content">
            <div className="flex items-center justify-between">
              <div>
                <p className="sp-metric-label">Connected Drives</p>
                <p className="sp-metric-value">{drives.filter((d) => d.is_accessible).length}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                <Copy className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Storage usage card */}
      <Card>
        <CardHeader>
          <CardTitle>Storage Usage</CardTitle>
          <CardDescription>Overall storage usage across all connected drives</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <Progress
                value={usedSpace}
                max={totalSpace}
                showLabel
                size="lg"
                variant="default"
              >
                {usagePercent.toFixed(1)}% used
              </Progress>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-surface-500 dark:text-surface-400">Used</span>
                <span className="font-mono">{formatBytes(usedSpace)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-surface-500 dark:text-surface-400">Free</span>
                <span className="font-mono text-success-600 dark:text-success-400">{formatBytes(freeSpace)}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common tasks and shortcuts</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Button
            onClick={handleScanAll}
            disabled={is_scanning}
            className="sp-btn sp-btn-primary sp-btn-full justify-start gap-3"
            icon={<Play className="w-5 h-5" />}
          >
            Scan All Drives
          </Button>
          <Button
            variant="secondary"
            onClick={handleScanSelected}
            disabled={is_scanning || selected_drives.length === 0}
            className="sp-btn sp-btn-secondary sp-btn-full justify-start gap-3"
            icon={<HardDrive className="w-5 h-5" />}
          >
            Scan Selected ({selected_drives.length})
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigate('/cleanup')}
            className="sp-btn sp-btn-ghost sp-btn-full justify-start gap-3"
            icon={<Trash2 className="w-5 h-5" />}
          >
            View Cleanup Recommendations
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigate('/duplicates')}
            className="sp-btn sp-btn-ghost sp-btn-full justify-start gap-3"
            icon={<Copy className="w-5 h-5" />}
          >
            Find Duplicate Files
          </Button>
        </CardContent>
      </Card>

      {/* Scan in progress */}
      {is_scanning && scan_progress && (
        <Card>
          <CardHeader>
            <CardTitle>Scan in Progress</CardTitle>
            <CardDescription>Scanning {scan_progress.files_scanned.toLocaleString()} files...</CardDescription>
          </CardHeader>
          <CardContent>
            <Progress
              value={scan_progress.files_scanned}
              max={Math.max(scan_progress.files_scanned + 1000, scan_progress.files_scanned)}
              showLabel
              size="lg"
            >
              Scanning…
            </Progress>
            <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 font-mono truncate">
              {scan_progress.current_path}
            </p>
            <Button variant="secondary" onClick={handleCancelScan} className="mt-4" icon={<RefreshCw className="w-4 h-4" />}>
              Cancel Scan
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Connected drives */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <CardTitle>Connected Drives</CardTitle>
            <CardDescription>{drives.length} drive(s) detected</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={loadDrives} icon={<RefreshCw className="w-4 h-4" />}>
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0 sp-card-content">
          {drives.length === 0 ? (
            <div className="sp-empty-state">
              <HardDrive className="sp-empty-icon" />
              <h3 className="sp-empty-title">No drives detected</h3>
              <p className="sp-empty-description">Click Refresh to check for connected drives</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th className="sp-table-th">Drive</th>
                    <th className="sp-table-th">Label</th>
                    <th className="sp-table-th">Type</th>
                    <th className="sp-table-th">Usage</th>
                    <th className="sp-table-th">Status</th>
                    <th className="sp-table-th">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {drives.map((drive) => (
                    <tr key={drive.letter} className="sp-table-row">
                      <td className="sp-table-cell font-mono font-medium">{drive.letter}:</td>
                      <td className="sp-table-cell">{drive.label || '—'}</td>
                      <td className="sp-table-cell">
                        <Badge variant={getDriveTypeColor(drive.drive_type) as any}>
                          {getDriveTypeLabel(drive.drive_type)}
                        </Badge>
                      </td>
                      <td className="sp-table-cell">
                        <div className="w-40">
                          <Progress value={drive.used_space} max={drive.total_space} showLabel size="sm" />
                        </div>
                      </td>
                      <td className="sp-table-cell">
                        {drive.is_accessible ? (
                          <Badge variant="green">Accessible</Badge>
                        ) : (
                          <Badge variant="red">Inaccessible</Badge>
                        )}
                      </td>
                      <td className="sp-table-cell">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected_drives.includes(drive.letter)}
                            onChange={() => toggleDrive(drive.letter)}
                            disabled={!drive.is_accessible || drive.drive_type !== 'fixed'}
                            aria-label={`Select drive ${drive.letter}`}
                            className="w-4 h-4 rounded border border-surface-300 text-primary-600 focus:ring-primary-500 disabled:opacity-50"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/drives?drive=${drive.letter}`)}
                            disabled={!drive.is_accessible}
                            icon={<ExternalLink className="w-4 h-4" />}
                          >
                            Analyze
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
