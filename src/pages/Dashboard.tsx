import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HardDrive,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Play,
  ExternalLink,
  Copy,
  Square,
  Clock,
  Database,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { drivesApi, historyApi, scannerApi } from '@/services/api';
import { useStore } from '@/store';
import { PageHeader } from '@/components/ui/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  formatBytes,
  formatBytesParts,
  formatDateTime,
  formatDurationSeconds,
} from '@/utils/format';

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
    settings,
  } = useStore();

  const [loading, setLoading] = useState(true);
  const [scanType, setScanType] = useState<'full' | 'quick' | 'incremental'>('full');
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    void loadDrives();
    void loadLastScan();
  }, []);

  useEffect(() => {
    if (!is_scanning) return;
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [is_scanning]);

  const loadDrives = async () => {
    try {
      const drivesData = await drivesApi.getDrives();
      if (!Array.isArray(drivesData)) {
        setLastError('Failed to load drives: unexpected response from backend');
        return;
      }
      setDrives(drivesData);

      const eligibleDrives = drivesData
        .filter(
          (d) =>
            d.is_accessible &&
            (d.drive_type === 'fixed' ||
              (settings.include_removable_drives && d.drive_type === 'removable') ||
              (settings.include_network_drives && d.drive_type === 'network'))
        )
        .map((d) => d.letter);

      if (eligibleDrives.length > 0 && selected_drives.length === 0) {
        setSelectedDrives(eligibleDrives);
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
      if (Array.isArray(history) && history.length > 0) {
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
      const session = await scannerApi.startScan(driveLetters, scanType);
      setCurrentSession(session);
      if (session.status !== 'running') {
        setIsScanning(false);
      }
      navigate(`/drives?drive=${driveLetters[0]}`);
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
  const freePercent = totalSpace > 0 ? (freeSpace / totalSpace) * 100 : 0;

  const totalParts = formatBytesParts(totalSpace);
  const usedParts = formatBytesParts(usedSpace);
  const freeParts = formatBytesParts(freeSpace);
  const accessibleDrives = drives.filter((d) => d.is_accessible);

  const getDriveTypeLabel = (type: string) => {
    switch (type) {
      case 'fixed':
        return 'Local Disk';
      case 'removable':
        return 'Removable';
      case 'network':
        return 'Network';
      case 'cdrom':
        return 'CD/DVD';
      default:
        return 'Unknown';
    }
  };

  const getDriveTypeColor = (type: string) => {
    switch (type) {
      case 'fixed':
        return 'blue';
      case 'removable':
        return 'green';
      case 'network':
        return 'purple';
      default:
        return 'gray';
    }
  };

  const elapsedSeconds =
    scan_progress && scan_progress.start_time > 1_000_000_000
      ? Math.max(0, nowSec - scan_progress.start_time)
      : scan_progress?.start_time ?? 0;

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <LoadingState message="Loading drives…" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        description="System storage capacity, drive status, and scan controls"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={loadDrives}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              Refresh Drives
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleScanAll}
              disabled={is_scanning || accessibleDrives.length === 0}
              icon={<Play className="w-4 h-4" />}
            >
              Scan All Drives
            </Button>
          </div>
        }
      />

      {current_session?.status === 'failed' && (
        <div className="sp-alert sp-alert-error" role="alert">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>Last scan encountered an error. You can start a new scan below.</span>
        </div>
      )}

      {/* Compact storage metrics (separated labels, values, and units) */}
      <div className="sp-grid-4">
        <MetricCard
          label="Total Storage"
          value={totalParts.value}
          unit={totalParts.unit}
          subtext={`${drives.length} volume(s) detected`}
          icon={<HardDrive className="w-4 h-4" />}
        />
        <MetricCard
          label="Used Storage"
          value={usedParts.value}
          unit={usedParts.unit}
          subtext={`${usagePercent.toFixed(1)}% allocated`}
          icon={<Database className="w-4 h-4" />}
          variant="primary"
        />
        <MetricCard
          label="Free Storage"
          value={freeParts.value}
          unit={freeParts.unit}
          subtext={`${freePercent.toFixed(1)}% available`}
          icon={<CheckCircle2 className="w-4 h-4" />}
          variant="success"
        />
        <MetricCard
          label="Connected Drives"
          value={accessibleDrives.length}
          unit={`/ ${drives.length}`}
          subtext={`${selected_drives.length} selected for scan`}
          icon={<Copy className="w-4 h-4" />}
        />
      </div>

      {/* Live Scan Progress */}
      {is_scanning && scan_progress && (
        <Card padding="sm" className="border-[var(--color-primary)]">
          <CardContent className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge variant="blue" size="sm">
                  {scan_progress.stage}
                </StatusBadge>
                <span className="font-semibold text-[13px] text-[var(--color-text-primary)]">
                  Scanning {scan_progress.files_scanned.toLocaleString()} files •{' '}
                  {scan_progress.directories_scanned.toLocaleString()} folders
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-[var(--color-text-secondary)]">
                <span className="font-mono">{formatBytes(scan_progress.total_size)}</span>
                <span className="font-mono flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDurationSeconds(elapsedSeconds)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCancelScan}
                  icon={<Square className="w-3.5 h-3.5" />}
                >
                  Cancel Scan
                </Button>
              </div>
            </div>
            <Progress
              value={scan_progress.files_scanned}
              max={Math.max(scan_progress.files_scanned + 500, 1000)}
              size="sm"
            />
            <div className="text-xs font-mono text-[var(--color-text-muted)] truncate">
              {scan_progress.current_path || 'Preparing scan…'}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Storage Utilization + Quick Actions & Recent Scan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <Card className="lg:col-span-2" padding="sm">
          <CardHeader className="mb-3 flex items-center justify-between">
            <div>
              <CardTitle>Storage Utilization</CardTitle>
              <CardDescription>Combined capacity across connected volumes</CardDescription>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--color-text-primary)]">
              {usagePercent.toFixed(1)}% used
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
            <Progress
              value={usedSpace}
              max={totalSpace || 1}
              showLabel
              labelRight={`${formatBytes(usedSpace)} / ${formatBytes(totalSpace)}`}
              size="md"
              variant={usagePercent > 90 ? 'error' : usagePercent > 75 ? 'warning' : 'default'}
            >
              {`${formatBytes(freeSpace)} free`}
            </Progress>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {drives.slice(0, 4).map((drive) => {
                const pct =
                  drive.total_space > 0 ? (drive.used_space / drive.total_space) * 100 : 0;
                return (
                  <div
                    key={drive.letter}
                    className="px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-[var(--color-text-primary)] truncate">
                          {drive.letter}: {drive.label || getDriveTypeLabel(drive.drive_type)}
                        </span>
                        <span className="font-mono text-[var(--color-text-muted)]">
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                      <Progress
                        value={drive.used_space}
                        max={drive.total_space || 1}
                        size="sm"
                        variant={pct > 90 ? 'error' : pct > 75 ? 'warning' : 'default'}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card padding="sm">
          <CardHeader className="mb-3">
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Run scans or inspect storage results</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex items-center gap-2">
              <label htmlFor="dashboard-scan-type" className="text-xs font-medium text-[var(--color-text-secondary)] whitespace-nowrap">
                Scan mode:
              </label>
              <select
                id="dashboard-scan-type"
                value={scanType}
                onChange={(e) => setScanType(e.target.value as 'full' | 'quick' | 'incremental')}
                className="sp-select h-8 text-xs"
              >
                <option value="full">Full (BLAKE3)</option>
                <option value="quick">Quick (Metadata)</option>
                <option value="incremental">Incremental</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Button
                onClick={handleScanSelected}
                disabled={is_scanning || selected_drives.length === 0}
                variant="primary"
                className="w-full justify-start"
                icon={<HardDrive className="w-4 h-4" />}
              >
                Scan Selected ({selected_drives.length})
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate('/cleanup')}
                className="w-full justify-start"
                icon={<Trash2 className="w-4 h-4" />}
              >
                Smart Cleanup
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate('/duplicates')}
                className="w-full justify-start"
                icon={<Copy className="w-4 h-4" />}
              >
                Find Duplicate Files
              </Button>
            </div>

            {current_session && (
              <div className="pt-2 border-t border-[var(--color-border)] text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-text-muted)]">Recent scan</span>
                  <StatusBadge
                    variant={
                      current_session.status === 'completed'
                        ? 'green'
                        : current_session.status === 'failed'
                          ? 'red'
                          : 'blue'
                    }
                    size="sm"
                  >
                    {current_session.status}
                  </StatusBadge>
                </div>
                <div className="flex items-center justify-between text-[var(--color-text-secondary)]">
                  <span className="font-mono">
                    {current_session.drive_letters.join(', ')}: •{' '}
                    {current_session.total_files.toLocaleString()} files
                  </span>
                  <span className="font-mono">{formatBytes(current_session.total_size)}</span>
                </div>
                <div className="flex items-center justify-between text-[var(--color-text-muted)]">
                  <span>{formatDateTime(current_session.started_at)}</span>
                  <button
                    type="button"
                    onClick={() => navigate('/history')}
                    className="text-[var(--color-primary)] hover:underline font-medium"
                  >
                    History →
                  </button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Connected Drives Table */}
      <Card padding="none">
        <div className="sp-card-header flex items-center justify-between">
          <div>
            <CardTitle>Connected Drives</CardTitle>
            <CardDescription>{drives.length} volume(s) detected</CardDescription>
          </div>
          {drives.length > 0 && (
            <span className="text-xs text-[var(--color-text-muted)]">
              Select fixed drives to include in targeted scans
            </span>
          )}
        </div>

        {drives.length === 0 ? (
          <EmptyState
            title="No drives detected"
            description="Click Refresh Drives to check for connected storage volumes"
            icon={<HardDrive className="sp-empty-icon" />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="sp-table">
              <thead>
                <tr>
                  <th className="w-10 text-center">Sel</th>
                  <th>Drive</th>
                  <th>Label</th>
                  <th>Filesystem</th>
                  <th>Type</th>
                  <th className="w-52">Usage</th>
                  <th>Free</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {drives.map((drive) => {
                  const pct =
                    drive.total_space > 0 ? (drive.used_space / drive.total_space) * 100 : 0;
                  return (
                    <tr key={drive.letter}>
                      <td className="text-center">
                        <input
                          type="checkbox"
                          checked={selected_drives.includes(drive.letter)}
                          onChange={() => toggleDrive(drive.letter)}
                          disabled={!drive.is_accessible || drive.drive_type !== 'fixed'}
                          aria-label={`Select drive ${drive.letter}`}
                          className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)] disabled:opacity-40"
                        />
                      </td>
                      <td className="font-mono font-semibold">{drive.letter}:</td>
                      <td>{drive.label || '—'}</td>
                      <td className="font-mono text-xs text-[var(--color-text-secondary)]">
                        {drive.filesystem || '—'}
                      </td>
                      <td>
                        <Badge variant={getDriveTypeColor(drive.drive_type) as 'blue' | 'green' | 'purple' | 'gray'}>
                          {getDriveTypeLabel(drive.drive_type)}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 min-w-[96px]">
                            <Progress
                              value={drive.used_space}
                              max={drive.total_space || 1}
                              size="sm"
                              variant={pct > 90 ? 'error' : pct > 75 ? 'warning' : 'default'}
                            />
                          </div>
                          <span className="text-xs font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="font-mono text-xs whitespace-nowrap">
                        {formatBytes(drive.free_space)}
                      </td>
                      <td>
                        {drive.is_accessible ? (
                          <StatusBadge variant="green" size="sm">
                            Accessible
                          </StatusBadge>
                        ) : (
                          <StatusBadge variant="red" size="sm">
                            Inaccessible
                          </StatusBadge>
                        )}
                      </td>
                      <td className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/drives?drive=${drive.letter}`)}
                          disabled={!drive.is_accessible}
                          icon={<ExternalLink className="w-3.5 h-3.5" />}
                        >
                          Analyze
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
