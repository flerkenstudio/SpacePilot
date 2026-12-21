import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener';
import {
  Copy,
  Eye,
  FolderOpen,
  Hash,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle2,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { MetricCard } from '@/components/ui/MetricCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { VirtualList } from '@/components/ui/VirtualList';
import { analyzerApi, cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import type { CleanupOperation, DuplicateGroup, DuplicateFile } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingState } from '@/components/ui/LoadingState';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { formatBytes, formatDateTime } from '@/utils/format';

interface FlatDuplicateRow {
  rowKey: string;
  hash: string;
  file: DuplicateFile;
  isOriginal: boolean;
  groupCount: number;
}

const ROW_GRID_CLASS =
  'grid grid-cols-[36px_minmax(170px,1.4fr)_88px_145px_minmax(180px,1.6fr)_76px] items-center gap-2';

export default function DuplicateFinder() {
  const navigate = useNavigate();
  const {
    current_session,
    duplicate_groups,
    setDuplicateGroups,
    settings,
  } = useStore();

  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minSize, setMinSize] = useState(1024); // 1 KB
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'groups' | 'virtual'>('groups');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingMethod, setPendingMethod] = useState<'recycle_bin' | 'quarantine'>(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('spacepilot-cleanup-method') : null;
    return saved === 'quarantine' ? 'quarantine' : 'recycle_bin';
  });
  const [cleanupResult, setCleanupResult] = useState<CleanupOperation | null>(null);

  useEffect(() => {
    if (current_session?.id && duplicate_groups.length === 0) {
      void loadDuplicates(minSize);
    }
  }, [current_session?.id]);

  const loadDuplicates = async (sizeThreshold = minSize) => {
    if (!current_session?.id) return;

    setLoading(true);
    setError(null);
    try {
      const groups = await analyzerApi.findDuplicates(current_session.id, sizeThreshold);
      setDuplicateGroups(Array.isArray(groups) ? groups : []);
    } catch (err) {
      setError(`Failed to load duplicates: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = async (path: string) => {
    try {
      await openPath(path);
    } catch (err) {
      setError(`Failed to open file: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenFolder = async (path: string) => {
    try {
      await revealItemInDir(path);
    } catch (err) {
      setError(`Failed to open folder: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const requestCleanup = (method: 'recycle_bin' | 'quarantine') => {
    if (selectedFiles.size === 0 || !current_session?.id) return;
    if (settings.confirm_before_cleanup) {
      setPendingMethod(method);
      setShowConfirm(true);
    } else {
      void confirmCleanup(method);
    }
  };

  const confirmCleanup = async (method: 'recycle_bin' | 'quarantine') => {
    if (!current_session?.id || selectedFiles.size === 0) return;
    setCleaning(true);
    setShowConfirm(false);
    setError(null);
    try {
      const fileRequests = Array.from(selectedFiles).map((path) => ({
        path,
        rec_type: 'duplicate_files',
      }));
      const result = await cleanerApi.cleanupFiles(current_session.id, fileRequests, method);
      setCleanupResult(result);
      setSelectedFiles(new Set());
      await loadDuplicates(minSize);
    } catch (err) {
      setError(`Cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCleaning(false);
    }
  };

  const toggleGroup = (hash: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(hash)) {
        next.delete(hash);
      } else {
        next.add(hash);
      }
      return next;
    });
  };

  const toggleFileSelection = (filePath: string) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  };

  const selectAllButFirst = (group: DuplicateGroup) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      group.files.slice(1).forEach((file) => next.add(file.path));
      return next;
    });
  };

  const selectAllDuplicatesAcrossGroups = () => {
    const next = new Set<string>();
    filteredGroups.forEach((group) => {
      group.files.slice(1).forEach((file) => next.add(file.path));
    });
    setSelectedFiles(next);
  };

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filteredGroups = trimmedQuery
    ? duplicate_groups.filter(
        (g) =>
          g.hash.toLowerCase().includes(trimmedQuery) ||
          g.files.some(
            (f) =>
              f.name.toLowerCase().includes(trimmedQuery) ||
              f.path.toLowerCase().includes(trimmedQuery)
          )
      )
    : duplicate_groups;

  const flatRows: FlatDuplicateRow[] = (() => {
    const rows: FlatDuplicateRow[] = [];
    for (const group of filteredGroups) {
      group.files.forEach((file, idx) => {
        rows.push({
          rowKey: `${group.hash}:${file.path}`,
          hash: group.hash,
          file,
          isOriginal: idx === 0,
          groupCount: group.file_count,
        });
      });
    }
    return rows;
  })();

  const totalReclaimable = duplicate_groups.reduce((sum, g) => sum + g.potential_reclaimable, 0);
  const totalDuplicates = duplicate_groups.reduce(
    (sum, g) => sum + Math.max(0, g.file_count - 1),
    0
  );

  const FILE_ROW_HEIGHT = 42;

  if (!current_session) {
    return (
      <Card>
        <EmptyState
          title="No Active Scan"
          description="Complete a drive scan from the Dashboard to detect duplicate files using BLAKE3 verification."
          icon={<Copy className="sp-empty-icon" />}
          action={
            <Button size="sm" onClick={() => navigate('/')} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Back to Dashboard
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Duplicate Finder"
        breadcrumb="Analysis / Exact BLAKE3 Duplicates"
        description={`${duplicate_groups.length} duplicate groups • ${totalDuplicates} extra copies • ${formatBytes(totalReclaimable)} reclaimable`}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadDuplicates(minSize)}
            disabled={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {/* Metric Cards */}
      <div className="sp-grid-4">
        <MetricCard
          label="Duplicate Groups"
          value={duplicate_groups.length}
          subtext="Verified by BLAKE3 hash"
          icon={<Hash className="w-4 h-4" />}
          variant="primary"
        />
        <MetricCard
          label="Extra Copies"
          value={totalDuplicates}
          subtext="Originals preserved"
          icon={<Copy className="w-4 h-4" />}
          variant="warning"
        />
        <MetricCard
          label="Reclaimable Space"
          value={formatBytes(totalReclaimable)}
          subtext="Hard links excluded"
          icon={<CheckCircle2 className="w-4 h-4" />}
          variant="success"
        />
        <MetricCard
          label="Selected for Cleanup"
          value={selectedFiles.size}
          subtext="Protected paths blocked"
          icon={<Trash2 className="w-4 h-4" />}
        />
      </div>

      {/* Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor="duplicate-min-size"
              className="text-xs font-medium text-[var(--color-text-secondary)] whitespace-nowrap"
            >
              Min size:
            </label>
            <select
              id="duplicate-min-size"
              value={minSize}
              onChange={(e) => {
                const nextSize = Number(e.target.value);
                setMinSize(nextSize);
                void loadDuplicates(nextSize);
              }}
              className="sp-select w-28 h-8 text-xs"
            >
              <option value={1024}>1 KB</option>
              <option value={1024 * 1024}>1 MB</option>
              <option value={10 * 1024 * 1024}>10 MB</option>
              <option value={100 * 1024 * 1024}>100 MB</option>
              <option value={1024 * 1024 * 1024}>1 GB</option>
            </select>
          </div>

          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Filter duplicates by name, path, hash…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="sp-input h-8 text-xs pl-8"
            />
          </div>

          <div className="flex gap-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('groups')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'groups'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              Grouped
            </button>
            <button
              type="button"
              onClick={() => setViewMode('virtual')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'virtual'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              Flat List
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={selectAllDuplicatesAcrossGroups}
            disabled={filteredGroups.length === 0}
          >
            Select All Copies
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedFiles(new Set())}
            disabled={selectedFiles.size === 0}
          >
            Clear
          </Button>
        </div>
      </div>

      {/* Inline Selection Cleanup Bar */}
      {selectedFiles.size > 0 && (
        <Card padding="sm" className="border-[var(--color-primary)] bg-[var(--color-surface-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px]">
              <span className="font-semibold text-[var(--color-text-primary)]">
                {selectedFiles.size} duplicate file(s) selected
              </span>
              <span className="text-xs text-[var(--color-text-secondary)] ml-2">
                Originals remain untouched
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={pendingMethod === 'recycle_bin' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => requestCleanup('recycle_bin')}
                disabled={cleaning}
                icon={<Trash2 className="w-3.5 h-3.5" />}
              >
                {cleaning ? 'Cleaning…' : 'Move to Recycle Bin (Recommended)'}
              </Button>
              <Button
                variant={pendingMethod === 'quarantine' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => requestCleanup('quarantine')}
                disabled={cleaning}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                Move to Quarantine
              </Button>
            </div>
          </div>
        </Card>
      )}

      {error && (
        <div className="sp-alert sp-alert-error justify-between" role="alert">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void loadDuplicates(minSize)}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <Card>
          <LoadingState message="Hashing and comparing duplicate files…" />
        </Card>
      ) : filteredGroups.length === 0 ? (
        <Card>
          <EmptyState
            title="No duplicates found"
            description="Try lowering the minimum file size or clearing the search filter."
            icon={<Copy className="sp-empty-icon" />}
          />
        </Card>
      ) : viewMode === 'virtual' ? (
        <Card padding="none">
          <div className="sp-card-header flex items-center justify-between">
            <div>
              <CardTitle>All Duplicate Files</CardTitle>
              <CardDescription>{flatRows.length} file entries across {filteredGroups.length} groups</CardDescription>
            </div>
          </div>
          <div
            className={`${ROW_GRID_CLASS} px-3 py-2 pr-[18px] border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs font-semibold text-[var(--color-text-secondary)]`}
          >
            <div className="text-center">Sel</div>
            <div>File</div>
            <div>Size</div>
            <div>Modified</div>
            <div>Path</div>
            <div className="text-right">Actions</div>
          </div>
          <VirtualList
            items={flatRows}
            itemHeight={FILE_ROW_HEIGHT}
            containerHeight={420}
            overscan={6}
            getItemKey={(row) => row.rowKey}
            className="border-0 rounded-none [scrollbar-gutter:stable]"
            ariaLabel="Duplicate files list"
            renderItem={(row) => {
              const isSelected = selectedFiles.has(row.file.path);
              return (
                <div
                  className={`${ROW_GRID_CLASS} px-3 h-full border-b border-[var(--color-border)] text-xs ${
                    isSelected
                      ? 'bg-[var(--color-primary-subtle)]'
                      : 'hover:bg-[var(--color-surface-hover)]'
                  }`}
                >
                  <div className="flex justify-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleFileSelection(row.file.path)}
                      disabled={row.isOriginal}
                      aria-label={`Select ${row.file.name}`}
                      className="w-4 h-4 rounded border-[var(--color-border)] disabled:opacity-40"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Badge variant={row.isOriginal ? 'green' : 'yellow'} size="sm">
                      {row.isOriginal ? 'Original' : 'Duplicate'}
                    </Badge>
                    <span className="font-mono truncate" title={row.file.name}>
                      {row.file.name}
                    </span>
                  </div>
                  <div className="font-mono whitespace-nowrap">{formatBytes(row.file.size)}</div>
                  <div className="text-[var(--color-text-secondary)] truncate">
                    {formatDateTime(row.file.modified_at)}
                  </div>
                  <div className="font-mono text-[var(--color-text-muted)] truncate" title={row.file.path}>
                    {row.file.path}
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handlePreview(row.file.path)}
                      icon={<Eye className="w-3.5 h-3.5" />}
                      aria-label="Preview"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleOpenFolder(row.file.path)}
                      icon={<FolderOpen className="w-3.5 h-3.5" />}
                      aria-label="Open folder"
                    />
                  </div>
                </div>
              );
            }}
          />
        </Card>
      ) : (
        <div className="space-y-2.5 sp-fade-in-up">
          {filteredGroups.map((group) => {
            const isExpanded = expandedGroups.has(group.hash);
            const selectedInGroup = group.files.filter((f) => selectedFiles.has(f.path));

            return (
              <Card key={group.hash} padding="none">
                <div className="px-3.5 py-2.5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.hash)}
                    className="p-1 rounded hover:bg-[var(--color-surface-hover)] transition-colors"
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? 'Collapse' : 'Expand'}
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>
                  <Hash className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-[13px] truncate max-w-[260px]">
                        {group.files[0]?.name}
                      </span>
                      <Badge variant="blue" size="sm">
                        {group.file_count} copies
                      </Badge>
                      <Badge variant="gray" size="sm">
                        {formatBytes(group.size)} each
                      </Badge>
                      <Badge variant="green" size="sm">
                        {formatBytes(group.potential_reclaimable)} reclaimable
                      </Badge>
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] font-mono mt-0.5">
                      BLAKE3: {group.hash.substring(0, 20)}…
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {selectedInGroup.length > 0 && (
                      <Badge variant="blue" size="sm">
                        {selectedInGroup.length} selected
                      </Badge>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => selectAllButFirst(group)}
                      disabled={selectedInGroup.length === group.files.length - 1}
                    >
                      Select Duplicates
                    </Button>
                  </div>
                </div>

                <div className="sp-expand-panel" data-expanded={isExpanded}>
                  <div className="sp-expand-inner">
                    {isExpanded && (
                      <div className="border-t border-[var(--color-border)]">
                        <div
                          className={`${ROW_GRID_CLASS} px-3 py-1.5 bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)]`}
                        >
                          <div className="text-center">Sel</div>
                          <div>File</div>
                          <div>Size</div>
                          <div>Modified</div>
                          <div>Path</div>
                          <div className="text-right">Actions</div>
                        </div>

                        {group.files.map((file: DuplicateFile, index: number) => {
                      const isSelected = selectedFiles.has(file.path);
                      const isFirst = index === 0;
                      return (
                        <div
                          key={file.path}
                          className={`${ROW_GRID_CLASS} px-3 border-b last:border-b-0 border-[var(--color-border)] text-xs ${
                            isSelected
                              ? 'bg-[var(--color-primary-subtle)]'
                              : 'hover:bg-[var(--color-surface-hover)]'
                          }`}
                          style={{ height: FILE_ROW_HEIGHT }}
                        >
                          <div className="flex justify-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleFileSelection(file.path)}
                              disabled={isFirst}
                              aria-label={`Select ${file.name}`}
                              className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)] disabled:opacity-40"
                            />
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Badge variant={isFirst ? 'green' : 'yellow'} size="sm">
                              {isFirst ? 'Original' : 'Duplicate'}
                            </Badge>
                            <span className="font-mono truncate" title={file.name}>
                              {file.name}
                            </span>
                          </div>
                          <div className="font-mono whitespace-nowrap">
                            {formatBytes(file.size)}
                          </div>
                          <div className="text-[var(--color-text-secondary)] truncate">
                            {formatDateTime(file.modified_at)}
                          </div>
                          <div
                            className="font-mono text-[var(--color-text-muted)] truncate"
                            title={file.path}
                          >
                            {file.path}
                          </div>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handlePreview(file.path)}
                              icon={<Eye className="w-3.5 h-3.5" />}
                              aria-label="Preview"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleOpenFolder(file.path)}
                              icon={<FolderOpen className="w-3.5 h-3.5" />}
                              aria-label="Open folder"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        open={showConfirm}
        title="Confirm Duplicate Cleanup"
        description={
          <>
            Are you sure you want to{' '}
            {pendingMethod === 'recycle_bin' ? 'move to Recycle Bin' : 'move to Quarantine'}{' '}
            {selectedFiles.size} selected duplicate file(s)?
          </>
        }
        onConfirm={() => void confirmCleanup(pendingMethod)}
        onCancel={() => setShowConfirm(false)}
        confirmLabel={
          pendingMethod === 'recycle_bin'
            ? 'Confirm Move to Recycle Bin'
            : 'Confirm Move to Quarantine'
        }
        variant="danger"
        confirmLoading={cleaning}
      />

      {cleanupResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md shadow-lg">
            <CardHeader className="mb-3">
              <CardTitle className="flex items-center gap-2">
                {cleanupResult.status === 'completed' ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-success)]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[var(--color-warning)]" />
                )}
                Cleanup {cleanupResult.status === 'completed' ? 'Completed' : 'Finished with Issues'}
              </CardTitle>
              <CardDescription>
                {cleanupResult.succeeded_count} succeeded, {cleanupResult.failed_count} failed
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setCleanupResult(null)}>
                Close
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
