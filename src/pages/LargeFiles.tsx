import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener';
import {
  File,
  FolderOpen,
  Search,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  AlertTriangle,
  Eye,
  HardDrive,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { MetricCard } from '@/components/ui/MetricCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { VirtualList } from '@/components/ui/VirtualList';
import { analyzerApi } from '@/services/api';
import { useStore } from '@/store';
import type { LargeFile } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingState } from '@/components/ui/LoadingState';
import { formatBytes, formatBytesParts, formatDateTime } from '@/utils/format';

const LARGE_ROW_GRID =
  'grid grid-cols-[44px_minmax(170px,1.4fr)_96px_116px_145px_minmax(180px,1.5fr)_76px] items-center gap-2';

export default function LargeFiles() {
  const navigate = useNavigate();
  const { current_session, large_files, setLargeFiles } = useStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(100 * 1024 * 1024); // 100 MB
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'size' | 'name' | 'modified' | 'type'>('size');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);

  useEffect(() => {
    if (current_session?.id && large_files.length === 0) {
      void loadLargeFiles(threshold);
    }
  }, [current_session?.id]);

  const loadLargeFiles = async (sizeThreshold = threshold) => {
    if (!current_session?.id) return;

    setLoading(true);
    setError(null);
    try {
      const files = await analyzerApi.getLargeFiles(current_session.id, sizeThreshold, 500);
      setLargeFiles(Array.isArray(files) ? files : []);
    } catch (err) {
      setError(`Failed to load large files: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenFolder = async (path: string) => {
    try {
      await revealItemInDir(path);
    } catch (err) {
      setError(`Failed to open folder: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenFile = async (path: string) => {
    try {
      await openPath(path);
    } catch (err) {
      setError(`Failed to open file: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleSort = (field: 'size' | 'name' | 'modified' | 'type') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  const filteredFiles = useMemo(() => {
    let filtered = [...large_files];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (f) =>
          f.name.toLowerCase().includes(query) ||
          f.path.toLowerCase().includes(query) ||
          f.extension.toLowerCase().includes(query)
      );
    }

    if (filterType !== 'all') {
      filtered = filtered.filter((f) => f.category === filterType);
    }

    filtered.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'size':
          comparison = a.size - b.size;
          break;
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'modified':
          comparison = a.modified_at - b.modified_at;
          break;
        case 'type':
          comparison = a.extension.localeCompare(b.extension);
          break;
      }
      return sortDir === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }, [large_files, searchQuery, filterType, sortBy, sortDir]);

  const categories = useMemo(() => {
    const cats = new Set(large_files.map((f) => f.category));
    return Array.from(cats).sort();
  }, [large_files]);

  const totalSize = filteredFiles.reduce((sum, f) => sum + f.size, 0);
  const totalParts = formatBytesParts(totalSize);
  const selectedFile = useMemo(
    () => filteredFiles.find((f) => f.path === selectedFilePath) ?? null,
    [filteredFiles, selectedFilePath]
  );

  const getCategoryVariant = (
    category: string
  ): 'blue' | 'purple' | 'green' | 'yellow' | 'red' | 'gray' => {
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

  const ROW_HEIGHT = 42;
  const LIST_HEIGHT = 420;

  if (!current_session) {
    return (
      <Card>
        <EmptyState
          title="No Active Scan"
          description="Complete a drive scan from the Dashboard to inspect large files."
          icon={<File className="sp-empty-icon" />}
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
        title="Large Files"
        breadcrumb="Analysis / Space Consumers"
        description={`${filteredFiles.length} of ${large_files.length} files larger than ${formatBytes(threshold)} • ${formatBytes(totalSize)} total`}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadLargeFiles(threshold)}
            disabled={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {/* Metric Summary */}
      <div className="sp-grid-4">
        <MetricCard
          label="Discovered Files"
          value={large_files.length}
          subtext={`Threshold ≥ ${formatBytes(threshold)}`}
          icon={<File className="w-4 h-4" />}
        />
        <MetricCard
          label="Total Discovered Size"
          value={totalParts.value}
          unit={totalParts.unit}
          subtext={`${filteredFiles.length} matching filters`}
          icon={<HardDrive className="w-4 h-4" />}
          variant="primary"
        />
        <MetricCard
          label="Largest File"
          value={filteredFiles[0] ? formatBytes(filteredFiles[0].size) : '0 B'}
          subtext={filteredFiles[0]?.name || '—'}
          icon={<AlertTriangle className="w-4 h-4" />}
          variant="warning"
        />
        <MetricCard
          label="Categories"
          value={categories.length}
          subtext="File classifications"
          icon={<FolderOpen className="w-4 h-4" />}
        />
      </div>

      {/* Filters & Sorting Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <label
            htmlFor="large-files-threshold"
            className="text-xs font-medium text-[var(--color-text-secondary)] whitespace-nowrap"
          >
            Threshold:
          </label>
          <select
            id="large-files-threshold"
            value={threshold}
            onChange={(e) => {
              const nextThreshold = Number(e.target.value);
              setThreshold(nextThreshold);
              void loadLargeFiles(nextThreshold);
            }}
            className="sp-select w-28 h-8 text-xs"
          >
            <option value={100 * 1024 * 1024}>100 MB</option>
            <option value={500 * 1024 * 1024}>500 MB</option>
            <option value={1024 * 1024 * 1024}>1 GB</option>
            <option value={5 * 1024 * 1024 * 1024}>5 GB</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by file name, extension, or path…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="sp-input h-8 text-xs pl-8"
          />
        </div>

        <div className="w-40">
          <Select
            aria-label="Filter by category"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            options={[
              { value: 'all', label: 'All Types' },
              ...categories.map((c) => ({
                value: c,
                label: c.charAt(0).toUpperCase() + c.slice(1),
              })),
            ]}
            className="h-8 text-xs"
          />
        </div>

        <div className="flex gap-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md p-0.5">
          {[
            { field: 'size', label: 'Size' },
            { field: 'name', label: 'Name' },
            { field: 'modified', label: 'Modified' },
            { field: 'type', label: 'Type' },
          ].map(({ field, label }) => (
            <button
              key={field}
              type="button"
              onClick={() => handleSort(field as 'size' | 'name' | 'modified' | 'type')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors flex items-center gap-1 ${
                sortBy === field
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              {label}
              {sortBy === field &&
                (sortDir === 'asc' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                ))}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="sp-alert sp-alert-error justify-between" role="alert">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void loadLargeFiles(threshold)}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <Card>
          <LoadingState message="Loading large files…" />
        </Card>
      ) : filteredFiles.length === 0 ? (
        <Card>
          <EmptyState
            title="No large files found"
            description="Try lowering the size threshold or adjusting your search filters."
            icon={<File className="sp-empty-icon" />}
          />
        </Card>
      ) : (
        <Card padding="none" className="sp-fade-in-up">
          <div className="sp-card-header flex items-center justify-between">
            <div>
              <CardTitle>Results</CardTitle>
              <CardDescription>
                {filteredFiles.length} of {large_files.length} files • Click a row to inspect details
              </CardDescription>
            </div>
          </div>

          <div
            className={`${LARGE_ROW_GRID} px-3 pr-[18px] py-2 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs font-semibold text-[var(--color-text-secondary)]`}
          >
            <div className="text-center">#</div>
            <button
              type="button"
              className="text-left flex items-center gap-1 hover:text-[var(--color-text-primary)]"
              onClick={() => handleSort('name')}
            >
              File
              {sortBy === 'name' &&
                (sortDir === 'asc' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                ))}
            </button>
            <button
              type="button"
              className="text-left flex items-center gap-1 hover:text-[var(--color-text-primary)]"
              onClick={() => handleSort('size')}
            >
              Size
              {sortBy === 'size' &&
                (sortDir === 'asc' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                ))}
            </button>
            <button
              type="button"
              className="text-left flex items-center gap-1 hover:text-[var(--color-text-primary)]"
              onClick={() => handleSort('type')}
            >
              Type
              {sortBy === 'type' &&
                (sortDir === 'asc' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                ))}
            </button>
            <button
              type="button"
              className="text-left flex items-center gap-1 hover:text-[var(--color-text-primary)]"
              onClick={() => handleSort('modified')}
            >
              Modified
              {sortBy === 'modified' &&
                (sortDir === 'asc' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                ))}
            </button>
            <div>Location</div>
            <div className="text-right">Actions</div>
          </div>

          <VirtualList
            items={filteredFiles}
            itemHeight={ROW_HEIGHT}
            containerHeight={LIST_HEIGHT}
            overscan={6}
            getItemKey={(file: LargeFile) => file.path}
            selectedKey={selectedFilePath}
            onSelect={(key: string) => setSelectedFilePath(key)}
            className="border-0 rounded-none [scrollbar-gutter:stable]"
            ariaLabel="Large files list"
            renderItem={(file: LargeFile, index: number, isSelected: boolean) => (
              <div
                onClick={() => setSelectedFilePath(file.path)}
                className={`${LARGE_ROW_GRID} px-3 h-full border-b border-[var(--color-border)] text-xs cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[var(--color-primary-subtle)]'
                    : 'hover:bg-[var(--color-surface-hover)]'
                }`}
              >
                <div className="text-center font-mono text-[var(--color-text-muted)]">
                  {index + 1}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <File className="w-3.5 h-3.5 text-[var(--color-text-muted)] flex-shrink-0" />
                  <span className="font-mono truncate" title={file.name}>
                    {file.name}
                  </span>
                </div>
                <div className="font-mono font-semibold whitespace-nowrap">
                  {formatBytes(file.size)}
                </div>
                <div className="flex items-center gap-1 min-w-0">
                  <Badge variant={getCategoryVariant(file.category)} size="sm">
                    {file.category}
                  </Badge>
                </div>
                <div className="text-[var(--color-text-secondary)] truncate">
                  {formatDateTime(file.modified_at)}
                </div>
                <div
                  className="font-mono text-[var(--color-text-muted)] truncate"
                  title={file.parent_path}
                >
                  {file.parent_path}
                </div>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenFile(file.path);
                    }}
                    icon={<Eye className="w-3.5 h-3.5" />}
                    aria-label="Preview file"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenFolder(file.path);
                    }}
                    icon={<FolderOpen className="w-3.5 h-3.5" />}
                    aria-label="Open containing folder"
                  />
                </div>
              </div>
            )}
          />
        </Card>
      )}

      {/* Selected File Details Strip */}
      {selectedFile && (
        <Card padding="sm">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
                <span>{selectedFile.name}</span>
                <Badge variant={getCategoryVariant(selectedFile.category)} size="sm">
                  {selectedFile.category}
                </Badge>
                <span className="font-mono text-[var(--color-text-muted)]">
                  .{selectedFile.extension || '(none)'}
                </span>
              </div>
              <div className="font-mono text-[var(--color-text-muted)] truncate">
                {selectedFile.path}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                {formatBytes(selectedFile.size)}
              </span>
              <span className="text-[var(--color-text-secondary)]">
                Modified {formatDateTime(selectedFile.modified_at)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleOpenFolder(selectedFile.path)}
                icon={<FolderOpen className="w-3.5 h-3.5" />}
              >
                Open Folder
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
