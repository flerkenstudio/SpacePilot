import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Folder,
  File,
  ChevronRight,
  ChevronDown,
  Download,
  PieChart,
  HardDrive,
  AlertTriangle,
  RefreshCw,
  Play,
  Square,
  FolderTree,
  Clock,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { revealItemInDir } from '@tauri-apps/plugin-opener';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { MetricCard } from '@/components/ui/MetricCard';
import { ScanActivityPanel } from '@/components/ui/ScanActivityPanel';
import { ScanCompletionBanner } from '@/components/ui/ScanCompletionBanner';
import { analyzerApi, drivesApi, scannerApi } from '@/services/api';
import { useStore } from '@/store';
import type { CategoryStats, Drive, FolderNode, ExtensionStat } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { formatBytes, formatBytesParts, formatDurationSeconds, formatShortDate } from '@/utils/format';

type AnalysisTab = 'overview' | 'folders' | 'largest-folders' | 'extensions' | 'large-files';

const CATEGORY_HEX: Record<string, string> = {
  videos: '#8b5cf6',
  images: '#0ea5e9',
  applications: '#ef4444',
  archives: '#f59e0b',
  documents: '#eab308',
  development: '#06b6d4',
  audio: '#22c55e',
  temporary: '#64748b',
  system: '#6366f1',
  other: '#94a3b8',
};

export default function DriveAnalysis() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    drives,
    setDrives,
    current_session,
    setCurrentSession,
    is_scanning,
    setIsScanning,
    scan_progress,
    scan_activity,
    recent_scan_paths,
    reduced_motion,
    resetScanData,
    category_stats,
    setCategoryStats,
    large_files,
    setLargeFiles,
    setLastError,
  } = useStore();

  const driveLetter = searchParams.get('drive') || drives[0]?.letter || 'C';

  const [folderTree, setFolderTree] = useState<FolderNode[]>([]);
  const [extensionStats, setExtensionStats] = useState<ExtensionStat[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AnalysisTab>('overview');
  const [drive, setDrive] = useState<Drive | null>(null);
  const [scanType, setScanType] = useState<'full' | 'quick' | 'incremental'>('full');
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    if (drives.length === 0) {
      void drivesApi
        .getDrives()
        .then((list) => {
          if (Array.isArray(list)) setDrives(list);
        })
        .catch(() => {});
    }
  }, [drives.length, setDrives]);

  useEffect(() => {
    if (!is_scanning) return;
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [is_scanning]);

  useEffect(() => {
    void loadDriveInfo();
    if (current_session && current_session.status === 'completed') {
      void loadAnalysis();
    }
  }, [current_session?.id, current_session?.status, driveLetter]);

  const loadDriveInfo = async () => {
    try {
      const driveInfo = await drivesApi.getDriveInfo(driveLetter);
      setDrive(driveInfo);
    } catch (err) {
      setError(`Failed to load drive info: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const loadAnalysis = async () => {
    if (!current_session?.id) return;

    setLoading(true);
    setError(null);
    try {
      const [stats, large, folders, extensions] = await Promise.all([
        analyzerApi.analyzeStorage(current_session.id),
        analyzerApi.getLargeFiles(current_session.id, 100 * 1024 * 1024, 50),
        analyzerApi.getFolderTree(current_session.id, driveLetter, 4),
        analyzerApi.getExtensionStats(current_session.id, driveLetter),
      ]);

      setCategoryStats(Array.isArray(stats) ? stats : []);
      setLargeFiles(Array.isArray(large) ? large : []);
      setFolderTree(Array.isArray(folders) ? folders : []);
      setExtensionStats(Array.isArray(extensions) ? extensions : []);
    } catch (err) {
      setError(`Failed to load analysis: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleStartScan = async () => {
    try {
      resetScanData();
      setIsScanning(true);
      const session = await scannerApi.startScan([driveLetter], scanType);
      setCurrentSession(session);
      if (session.status !== 'running') {
        setIsScanning(false);
      }
    } catch (err) {
      setLastError(`Failed to start scan: ${err instanceof Error ? err.message : String(err)}`);
      setIsScanning(false);
    }
  };

  const handleCancelScan = async () => {
    try {
      await scannerApi.cancelScan();
    } catch (err) {
      setLastError(`Failed to cancel scan: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDriveChange = (nextLetter: string) => {
    setSearchParams({ drive: nextLetter });
  };

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const flattenedLargestFolders = useMemo(() => {
    const out: FolderNode[] = [];
    const visit = (nodes: FolderNode[]) => {
      for (const n of nodes) {
        out.push(n);
        if (n.children?.length) visit(n.children);
      }
    };
    visit(folderTree);
    return out.sort((a, b) => b.size - a.size).slice(0, 50);
  }, [folderTree]);

  const totalScannedBytes = useMemo(
    () => category_stats.reduce((sum, s) => sum + s.total_size, 0),
    [category_stats]
  );

  const chartData = useMemo(
    () =>
      category_stats
        .slice()
        .sort((a, b) => b.total_size - a.total_size)
        .map((s) => ({
          name: s.category.charAt(0).toUpperCase() + s.category.slice(1),
          category: s.category,
          sizeMB: Number((s.total_size / (1024 * 1024)).toFixed(2)),
          total_size: s.total_size,
          percentage: s.percentage,
          count: s.count,
        })),
    [category_stats]
  );

  const renderFolderNode = (node: FolderNode, depth = 0) => {
    const isExpanded = expandedFolders.has(node.path);
    const hasChildren = node.children.length > 0;
    const isSelected = selectedFolder === node.path;

    return (
      <div key={node.path} className="folder-node">
        <div
          className={`folder-row ${isSelected ? 'bg-[var(--color-primary-subtle)]' : ''}`}
          style={{ paddingLeft: `${depth * 18 + 8}px` }}
          onClick={() => {
            setSelectedFolder(node.path);
            if (hasChildren) toggleFolder(node.path);
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="folder-toggle p-0.5"
              onClick={(e) => {
                e.stopPropagation();
                toggleFolder(node.path);
              }}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span className="w-5 flex-shrink-0" />
          )}
          <Folder className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0" />
          <span className="folder-name truncate flex-1 text-[13px] font-medium">
            {node.name || `${driveLetter}:\\`}
          </span>
          <span className="folder-size font-mono text-xs text-[var(--color-text-primary)]">
            {formatBytes(node.size)}
          </span>
          <span className="folder-count text-xs text-[var(--color-text-muted)]">
            {node.file_count.toLocaleString()} files
          </span>
        </div>
        <div className={`sp-expand-panel`} data-expanded={isExpanded && hasChildren}>
          <div className="sp-expand-inner">
            {isExpanded && hasChildren && (
              <div className="folder-children">
                {node.children.map((child) => renderFolderNode(child, depth + 1))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const getCategoryVariant = (category: string): 'blue' | 'purple' | 'green' | 'yellow' | 'red' | 'gray' => {
    const colors: Record<string, 'blue' | 'purple' | 'green' | 'yellow' | 'red' | 'gray'> = {
      images: 'blue',
      videos: 'purple',
      audio: 'green',
      documents: 'yellow',
      archives: 'gray',
      applications: 'red',
      development: 'blue',
      temporary: 'gray',
      system: 'purple',
      other: 'gray',
    };
    return colors[category] || 'gray';
  };

  const elapsedSeconds =
    is_scanning && scan_progress && scan_progress.start_time > 1_000_000_000
      ? Math.max(0, nowSec - scan_progress.start_time)
      : current_session?.completed_at && current_session?.started_at
        ? Math.max(0, current_session.completed_at - current_session.started_at)
        : 0;

  const filesScanned = is_scanning
    ? scan_progress?.files_scanned ?? 0
    : current_session?.total_files ?? 0;
  const foldersScanned = is_scanning
    ? scan_progress?.directories_scanned ?? 0
    : current_session?.total_directories ?? 0;
  const scannedParts = formatBytesParts(
    is_scanning ? scan_progress?.total_size ?? 0 : current_session?.total_size ?? 0
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Drive Analysis"
        breadcrumb="Analysis / Volume Breakdown"
        description={
          drive
            ? `${driveLetter}: — ${drive.label || 'Local Disk'} (${drive.filesystem || 'Unknown'})`
            : `${driveLetter}: — Storage Analysis`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select drive"
              value={driveLetter}
              onChange={(e) => handleDriveChange(e.target.value)}
              className="sp-select w-28 sm:w-32 h-8 text-xs"
            >
              {(drives.length > 0 ? drives : [{ letter: driveLetter, label: 'Local Disk' } as Drive]).map(
                (d) => (
                  <option key={d.letter} value={d.letter}>
                    {d.letter}: {d.label ? `(${d.label})` : ''}
                  </option>
                )
              )}
            </select>

            <select
              aria-label="Scan type"
              value={scanType}
              onChange={(e) => setScanType(e.target.value as 'full' | 'quick' | 'incremental')}
              className="sp-select w-28 sm:w-32 h-8 text-xs"
            >
              <option value="full">Full Scan</option>
              <option value="quick">Quick Scan</option>
              <option value="incremental">Incremental</option>
            </select>

            {is_scanning ? (
              <Button
                variant="danger"
                size="sm"
                onClick={handleCancelScan}
                icon={<Square className="w-3.5 h-3.5" />}
              >
                Cancel Scan
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={handleStartScan}
                icon={<Play className="w-3.5 h-3.5" />}
              >
                Start Scan
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={loadAnalysis}
              disabled={loading || !current_session}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {/* Scan Metrics */}
      <div className="sp-grid-4">
        <MetricCard
          label="Files Scanned"
          value={filesScanned.toLocaleString()}
          subtext={is_scanning ? 'Scanning in progress' : current_session ? `Status: ${current_session.status}` : 'No scan yet'}
          icon={<File className="w-4 h-4" />}
        />
        <MetricCard
          label="Folders Scanned"
          value={foldersScanned.toLocaleString()}
          subtext={`${folderTree.length} top-level folders`}
          icon={<FolderTree className="w-4 h-4" />}
          variant="primary"
        />
        <MetricCard
          label="Data Scanned"
          value={scannedParts.value}
          unit={scannedParts.unit}
          subtext={`${extensionStats.length} distinct extensions`}
          icon={<HardDrive className="w-4 h-4" />}
          variant="success"
        />
        <MetricCard
          label="Elapsed Time"
          value={formatDurationSeconds(elapsedSeconds)}
          subtext={current_session?.error_count ? `${current_session.error_count} access errors` : '0 access errors'}
          icon={<Clock className="w-4 h-4" />}
        />
      </div>

      {/* Live Scan Activity Panel */}
      {is_scanning && scan_progress && (
        <ScanActivityPanel
          progress={scan_progress}
          elapsedSeconds={elapsedSeconds}
          scanType={scanType}
          activity={scan_activity}
          recentPaths={recent_scan_paths}
          onCancel={handleCancelScan}
          driveLabel={driveLetter}
        />
      )}

      {/* Completion / Cancellation / Failure Banner */}
      {!is_scanning && current_session && current_session.status !== 'running' && (
        <ScanCompletionBanner
          session={current_session}
          onNavigate={navigate}
          onRetry={handleStartScan}
        />
      )}

      {/* Drive Capacity Bar */}
      {drive && (
        <Card padding="sm">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5 min-w-0 sm:min-w-[160px]">
              <div className="w-8 h-8 rounded-md bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center flex-shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-[var(--color-text-primary)] truncate">
                  {drive.letter}: {drive.label || 'Local Disk'}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] truncate">
                  {drive.filesystem || 'NTFS'} • {drive.drive_type}
                </div>
              </div>
            </div>
            <div className="flex-1 min-w-0 sm:min-w-[200px]">
              <Progress
                value={drive.used_space}
                max={drive.total_space || 1}
                showLabel
                labelRight={`${formatBytes(drive.used_space)} / ${formatBytes(drive.total_space)}`}
                size="md"
              >
                {`${drive.total_space > 0 ? ((drive.used_space / drive.total_space) * 100).toFixed(1) : 0}% used • ${formatBytes(drive.free_space)} free`}
              </Progress>
            </div>
          </div>
        </Card>
      )}

      {!current_session ? (
        <Card>
          <EmptyState
            title="No Scan Data for Analysis"
            description={`Click Start Scan above to scan ${driveLetter}:\\ or return to Dashboard to scan multiple drives.`}
            icon={<HardDrive className="sp-empty-icon" />}
            action={
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handleStartScan} icon={<Play className="w-3.5 h-3.5" />}>
                  Scan {driveLetter}: Now
                </Button>
                <Button size="sm" variant="secondary" onClick={() => navigate('/')}>
                  Back to Dashboard
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex flex-wrap gap-1 border-b border-[var(--color-border)] pb-1">
            {[
              { id: 'overview', label: 'Storage Breakdown', icon: PieChart },
              { id: 'folders', label: 'Folder Hierarchy', icon: FolderTree },
              { id: 'largest-folders', label: 'Largest Folders', icon: Folder },
              { id: 'extensions', label: 'File Types', icon: File },
              { id: 'large-files', label: 'Large Files', icon: Download },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as AnalysisTab)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors ${
                    active
                      ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="sp-alert sp-alert-error justify-between" role="alert">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
              <Button variant="ghost" size="sm" onClick={loadAnalysis}>
                Retry
              </Button>
            </div>
          )}

          {loading ? (
            <Card>
              <LoadingState message="Analyzing drive data…" />
            </Card>
          ) : (
            <>
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 sp-tab-panel min-w-0">
                  <Card padding="sm">
                    <CardHeader className="mb-3">
                      <CardTitle>Storage by Category</CardTitle>
                      <CardDescription>Distribution across scanned files</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {chartData.length === 0 ? (
                        <EmptyState
                          title="No categorized files yet"
                          description="Run a scan to inspect category distribution."
                        />
                      ) : (
                        <>
                          <div className="h-[210px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={chartData.slice(0, 8)}
                                layout="vertical"
                                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                              >
                                <XAxis type="number" hide />
                                <YAxis
                                  type="category"
                                  dataKey="name"
                                  width={92}
                                  tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
                                />
                                <Tooltip
                                  formatter={(_val: unknown, _name: unknown, item: { payload?: { total_size?: number; count?: number } }) => [
                                    `${formatBytes(item.payload?.total_size ?? 0)} (${(item.payload?.count ?? 0).toLocaleString()} files)`,
                                    'Size',
                                  ]}
                                  contentStyle={{
                                    backgroundColor: 'var(--color-surface)',
                                    borderColor: 'var(--color-border)',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                  }}
                                />
                                <Bar
                                  dataKey="sizeMB"
                                  radius={[0, 4, 4, 0]}
                                  barSize={16}
                                  isAnimationActive={!reduced_motion && chartData.length <= 12}
                                  animationDuration={280}
                                >
                                  {chartData.slice(0, 8).map((entry) => (
                                    <Cell
                                      key={entry.category}
                                      fill={CATEGORY_HEX[entry.category] || '#64748b'}
                                    />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </div>

                          <div className="space-y-1.5 pt-2 border-t border-[var(--color-border)]">
                            {category_stats
                              .slice()
                              .sort((a: CategoryStats, b: CategoryStats) => b.total_size - a.total_size)
                              .map((stat) => (
                                <div
                                  key={stat.category}
                                  className="flex items-center justify-between gap-2 text-xs py-0.5"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Badge variant={getCategoryVariant(stat.category)} size="sm">
                                      {stat.category}
                                    </Badge>
                                    <span className="text-[var(--color-text-muted)]">
                                      {stat.count.toLocaleString()} files
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 font-mono">
                                    <span className="text-[var(--color-text-secondary)]">
                                      {stat.percentage.toFixed(1)}%
                                    </span>
                                    <span className="font-medium text-[var(--color-text-primary)] w-20 text-right">
                                      {formatBytes(stat.total_size)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>

                  <Card padding="sm">
                    <CardHeader className="mb-3">
                      <CardTitle>Top File Extensions</CardTitle>
                      <CardDescription>Largest file types on {driveLetter}:</CardDescription>
                    </CardHeader>
                    <CardContent>
                      {extensionStats.length === 0 ? (
                        <EmptyState
                          title="No extension statistics"
                          description="Run or refresh a scan on this drive."
                        />
                      ) : (
                        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                          {extensionStats.slice(0, 15).map((stat, index) => (
                            <div key={stat.extension || index} className="flex items-center gap-2.5 text-xs">
                              <span className="w-5 text-right text-[var(--color-text-muted)] font-mono">
                                {index + 1}
                              </span>
                              <span className="font-mono bg-[var(--color-surface-hover)] px-1.5 py-0.5 rounded w-20 truncate">
                                .{stat.extension || '(none)'}
                              </span>
                              <div className="flex-1 min-w-[80px]">
                                <Progress
                                  value={stat.total_size}
                                  max={extensionStats[0]?.total_size || 1}
                                  size="sm"
                                />
                              </div>
                              <span className="font-mono text-[var(--color-text-primary)] w-20 text-right">
                                {formatBytes(stat.total_size)}
                              </span>
                              <span className="text-[var(--color-text-muted)] w-16 text-right">
                                {stat.count.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {activeTab === 'folders' && (
                <Card padding="none" className="sp-tab-panel">
                  <div className="sp-card-header flex items-center justify-between">
                    <div>
                      <CardTitle>Folder Hierarchy</CardTitle>
                      <CardDescription>
                        Expand folders on {driveLetter}:\ sorted by total size
                      </CardDescription>
                    </div>
                    {selectedFolder && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void revealItemInDir(selectedFolder)}
                        icon={<Folder className="w-3.5 h-3.5" />}
                      >
                        Open Selected
                      </Button>
                    )}
                  </div>
                  <CardContent>
                    {folderTree.length === 0 ? (
                      <EmptyState
                        title="No folder data available for this drive"
                        description={`Run a scan on ${driveLetter}:\\ to inspect its folder hierarchy.`}
                        icon={<Folder className="sp-empty-icon" />}
                      />
                    ) : (
                      <div className="folder-tree max-h-[480px] overflow-y-auto">
                        {folderTree.map((node) => renderFolderNode(node))}
                      </div>
                    )}
                    {selectedFolder && (
                      <div className="mt-3 px-3 py-2 rounded-md bg-[var(--color-primary-subtle)] text-xs flex items-center justify-between gap-2">
                        <span className="font-mono truncate">{selectedFolder}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === 'largest-folders' && (
                <Card padding="none" className="sp-tab-panel">
                  <div className="sp-card-header">
                    <CardTitle>Largest Folders</CardTitle>
                    <CardDescription>Top folders by cumulative size on {driveLetter}:</CardDescription>
                  </div>
                  {flattenedLargestFolders.length === 0 ? (
                    <EmptyState
                      title="No folder records available"
                      description="Run a scan to identify the largest folders."
                    />
                  ) : (
                    <div className="w-full min-w-0 overflow-x-auto">
                      <table className="sp-table min-w-[640px]">
                        <thead>
                          <tr>
                            <th className="w-10">#</th>
                            <th>Folder</th>
                            <th>Size</th>
                            <th>Share</th>
                            <th>Files</th>
                            <th>Path</th>
                          </tr>
                        </thead>
                        <tbody>
                          {flattenedLargestFolders.map((folder, index) => {
                            const share =
                              totalScannedBytes > 0
                                ? (folder.size / totalScannedBytes) * 100
                                : 0;
                            return (
                              <tr key={folder.path}>
                                <td className="font-mono text-xs text-[var(--color-text-muted)]">
                                  {index + 1}
                                </td>
                                <td className="font-medium">
                                  <div className="flex items-center gap-2">
                                    <Folder className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0" />
                                    <span className="truncate max-w-[200px]">{folder.name}</span>
                                  </div>
                                </td>
                                <td className="font-mono text-xs font-semibold">
                                  {formatBytes(folder.size)}
                                </td>
                                <td className="font-mono text-xs text-[var(--color-text-secondary)]">
                                  {share.toFixed(1)}%
                                </td>
                                <td className="font-mono text-xs">
                                  {folder.file_count.toLocaleString()}
                                </td>
                                <td className="font-mono text-xs text-[var(--color-text-muted)] truncate max-w-[280px]" title={folder.path}>
                                  {folder.path}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}

              {activeTab === 'extensions' && (
                <Card padding="none" className="sp-tab-panel">
                  <div className="sp-card-header">
                    <CardTitle>File Types & Extensions</CardTitle>
                    <CardDescription>Top 50 extensions by total space consumed</CardDescription>
                  </div>
                  {extensionStats.length === 0 ? (
                    <EmptyState
                      title="No extension statistics available"
                      description="Run a scan to inspect file types."
                      icon={<File className="sp-empty-icon" />}
                    />
                  ) : (
                    <div className="w-full min-w-0 overflow-x-auto">
                      <table className="sp-table min-w-[640px]">
                        <thead>
                          <tr>
                            <th className="w-10">#</th>
                            <th>Extension</th>
                            <th>Files</th>
                            <th>Total Size</th>
                            <th className="w-56">Distribution</th>
                          </tr>
                        </thead>
                        <tbody>
                          {extensionStats.slice(0, 50).map((stat, index) => (
                            <tr key={stat.extension || index}>
                              <td className="text-xs font-mono text-[var(--color-text-muted)]">
                                {index + 1}
                              </td>
                              <td>
                                <span className="font-mono text-xs bg-[var(--color-surface-hover)] px-2 py-0.5 rounded">
                                  .{stat.extension || '(none)'}
                                </span>
                              </td>
                              <td className="text-xs font-mono">{stat.count.toLocaleString()}</td>
                              <td className="text-xs font-mono font-medium">
                                {formatBytes(stat.total_size)}
                              </td>
                              <td>
                                <Progress
                                  value={stat.total_size}
                                  max={extensionStats[0]?.total_size || 1}
                                  size="sm"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}

              {activeTab === 'large-files' && (
                <Card padding="none" className="sp-tab-panel">
                  <div className="sp-card-header flex items-center justify-between">
                    <div>
                      <CardTitle>Largest Files</CardTitle>
                      <CardDescription>Files larger than 100 MB in current scan</CardDescription>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate('/large-files')}
                    >
                      Open Large Files View →
                    </Button>
                  </div>
                  {large_files.length === 0 ? (
                    <EmptyState
                      title="No large files found"
                      description="No files over 100 MB were found in this scan."
                      icon={<Download className="sp-empty-icon" />}
                    />
                  ) : (
                    <div className="w-full min-w-0 overflow-x-auto">
                      <table className="sp-table min-w-[640px]">
                        <thead>
                          <tr>
                            <th className="w-10">#</th>
                            <th>File</th>
                            <th>Size</th>
                            <th>Type</th>
                            <th>Modified</th>
                            <th>Location</th>
                          </tr>
                        </thead>
                        <tbody>
                          {large_files.map((file, index) => (
                            <tr key={file.path}>
                              <td className="text-xs font-mono text-[var(--color-text-muted)]">
                                {index + 1}
                              </td>
                              <td>
                                <div className="flex items-center gap-2">
                                  <File className="w-4 h-4 text-[var(--color-text-muted)] flex-shrink-0" />
                                  <span className="truncate max-w-[200px] font-mono text-xs">
                                    {file.name}
                                  </span>
                                </div>
                              </td>
                              <td className="font-mono text-xs font-semibold">
                                {formatBytes(file.size)}
                              </td>
                              <td>
                                <Badge variant="gray" size="sm">
                                  {file.extension.toUpperCase() || 'FILE'}
                                </Badge>
                              </td>
                              <td className="text-xs text-[var(--color-text-secondary)]">
                                {formatShortDate(file.modified_at)}
                              </td>
                              <td className="text-xs font-mono text-[var(--color-text-muted)] truncate max-w-[240px]" title={file.parent_path}>
                                {file.parent_path}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
