import { useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  File as FileIcon,
  Folder,
  HardDrive,
  Square,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { ScanActivityPoint, ScanPathEntry, ScanProgress } from '@/types';
import { formatBytes, formatDurationSeconds } from '@/utils/format';
import {
  computeThroughputSeries,
  getPhaseStatus,
  getScanPhases,
  getStageLabel,
  splitPathParts,
  truncateMiddlePath,
} from '@/utils/scanEvents';

interface ScanActivityPanelProps {
  progress: ScanProgress;
  elapsedSeconds: number;
  scanType?: 'full' | 'quick' | 'incremental';
  activity: ScanActivityPoint[];
  recentPaths: ScanPathEntry[];
  onCancel: () => void;
  driveLabel?: string;
}

type ThroughputMetric = 'files' | 'bytes';

function formatRate(value: number | null, metric: ThroughputMetric): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (metric === 'bytes') return `${formatBytes(value)}/s`;
  return `${Math.round(value).toLocaleString()} files/s`;
}

export function ScanActivityPanel({
  progress,
  elapsedSeconds,
  scanType,
  activity,
  recentPaths,
  onCancel,
  driveLabel,
}: ScanActivityPanelProps) {
  const [metric, setMetric] = useState<ThroughputMetric>('files');

  const phases = getScanPhases(scanType);
  const stageLabel = getStageLabel(progress.stage);
  const activeDrive = progress.current_drive || driveLabel;
  const previousPaths = recentPaths.slice(1, 3);
  const pathParts = splitPathParts(progress.current_path);

  const series = computeThroughputSeries(activity, 30_000);
  const isMultiDrive = typeof progress.total_drives === 'number' && progress.total_drives > 1;
  const completedDrives = Math.min(progress.drives_completed ?? 0, progress.total_drives ?? 0);

  const stageVariant =
    progress.stage === 'hashing'
      ? 'yellow'
      : progress.stage === 'analyzing' || progress.stage === 'saving'
        ? 'green'
        : 'blue';

  const scanModeText =
    scanType === 'quick'
      ? 'Quick (Metadata)'
      : scanType === 'incremental'
        ? 'Incremental'
        : 'Full (BLAKE3)';

  // Build rolling SVG coordinates strictly from real interval throughput
  const chartW = 240;
  const chartH = 52;
  const values = series.samples.map((s) =>
    metric === 'bytes' ? s.bytesPerSecond : s.filesPerSecond
  );
  const rawPeak = metric === 'bytes' ? series.peakBytesPerSec : series.peakFilesPerSec;
  const yMax = rawPeak > 0 ? rawPeak * 1.15 : 0;
  const hasChartData = values.length >= 2;

  let polylinePoints = '';
  let areaPoints = '';
  if (hasChartData && yMax > 0) {
    const stepX = chartW / Math.max(values.length - 1, 1);
    const coords = values.map((v, i) => {
      const x = Number((i * stepX).toFixed(1));
      const y = Number((chartH - 3 - (v / yMax) * (chartH - 6)).toFixed(1));
      return `${x},${y}`;
    });
    polylinePoints = coords.join(' ');
    areaPoints = `0,${chartH} ${polylinePoints} ${chartW},${chartH}`;
  } else if (hasChartData) {
    // All real interval measurements are 0 — render an honest baseline at 0
    polylinePoints = `0,${chartH - 2} ${chartW},${chartH - 2}`;
  }

  const currentRate = metric === 'bytes' ? series.currentBytesPerSec : series.currentFilesPerSec;
  const avgRate =
    metric === 'bytes'
      ? series.avgBytesPerSec ?? progress.bytes_per_second ?? null
      : series.avgFilesPerSec ?? progress.files_per_second ?? null;

  return (
    <Card padding="sm" className="sp-scan-surface sp-fade-in-up w-full min-w-0">
      <CardContent className="space-y-3 min-w-0">
        {/* Accessible summary live region (stage transitions only, never per-file spam) */}
        <span className="sr-only" role="status" aria-live="polite">
          {stageLabel}
          {activeDrive ? ` on drive ${activeDrive}` : ''}.
          {isMultiDrive ? ` ${completedDrives} of ${progress.total_drives} drives completed.` : ''}
        </span>

        {/* Band 1: Overall Status + Active Drive + Cancel Scan */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="sp-scan-dot" aria-hidden="true" />
            <StatusBadge variant={stageVariant} size="sm">
              {progress.stage}
            </StatusBadge>
            <span className="font-semibold text-[13px] text-[var(--color-text-primary)] truncate">
              {stageLabel}
            </span>
            {activeDrive && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-surface-hover)] text-[11px] font-mono text-[var(--color-text-secondary)]">
                <HardDrive className="w-3 h-3 flex-shrink-0" aria-hidden="true" />
                {activeDrive}:\
              </span>
            )}
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {scanModeText}
            </span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onCancel}
            icon={<Square className="w-3.5 h-3.5" />}
            className="flex-shrink-0"
          >
            Cancel Scan
          </Button>
        </div>

        {/* Band 2: Clearly separated Overall vs Current-Drive Progress + Phase Stepper */}
        <div className="space-y-2 min-w-0">
          {isMultiDrive ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-secondary)]">
                  <span className="font-medium truncate">Overall drive progress</span>
                  <span className="font-mono sp-tabular flex-shrink-0">
                    {completedDrives} / {progress.total_drives} drives done
                  </span>
                </div>
                <Progress
                  value={completedDrives}
                  max={progress.total_drives || 1}
                  size="sm"
                  ariaLabel={`Overall scan progress: ${completedDrives} of ${progress.total_drives} drives completed`}
                />
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-secondary)]">
                  <span className="font-medium truncate">
                    Current drive{activeDrive ? ` (${activeDrive}:\\)` : ''}
                  </span>
                  <span className="font-mono text-[var(--color-text-muted)] flex-shrink-0">
                    Total unknown
                  </span>
                </div>
                <Progress
                  value={0}
                  max={100}
                  indeterminate
                  size="sm"
                  ariaLabel={`Current drive ${activeDrive || ''} scan — total workload unknown`}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-secondary)]">
                <span className="font-medium truncate">
                  {activeDrive ? `Scanning ${activeDrive}:\\` : 'Active scan'}
                </span>
                <span className="font-mono text-[var(--color-text-muted)] flex-shrink-0">
                  Indeterminate — total unknown
                </span>
              </div>
              <Progress
                value={0}
                max={100}
                indeterminate
                size="sm"
                ariaLabel={`${stageLabel}${activeDrive ? ` on drive ${activeDrive}` : ''} — total workload unknown`}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5" aria-label="Scan phases">
            {phases.map((phase) => {
              const status = getPhaseStatus(phase.id, progress.stage, phases);
              const cls =
                status === 'active'
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-semibold'
                  : status === 'done'
                    ? 'border-[var(--color-success)]/40 bg-[var(--color-success-bg)] text-[var(--color-success-text)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]';

              return (
                <span
                  key={phase.id}
                  className={`sp-phase-step inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] ${cls}`}
                >
                  {status === 'done' && <Check className="w-3 h-3" aria-hidden="true" />}
                  {status === 'active' && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]"
                      aria-hidden="true"
                    />
                  )}
                  {phase.label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Band 3: Compact Scannable KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 min-w-0">
          <div className="px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)] min-w-0">
            <div className="text-[11px] text-[var(--color-text-muted)]">Discovered</div>
            <div className="text-xs font-mono font-semibold text-[var(--color-text-primary)] sp-tabular truncate">
              {progress.files_scanned.toLocaleString()} files
            </div>
            <div className="text-[11px] font-mono text-[var(--color-text-secondary)] sp-tabular truncate">
              {progress.directories_scanned.toLocaleString()} folders
            </div>
          </div>

          <div className="px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)] min-w-0">
            <div className="text-[11px] text-[var(--color-text-muted)]">Data & Time</div>
            <div className="text-xs font-mono font-semibold text-[var(--color-text-primary)] sp-tabular truncate">
              {formatBytes(progress.total_size)}
            </div>
            <div className="text-[11px] font-mono text-[var(--color-text-secondary)] sp-tabular flex items-center gap-1 truncate">
              <Clock className="w-3 h-3 flex-shrink-0" aria-hidden="true" />
              {formatDurationSeconds(elapsedSeconds)}
            </div>
          </div>

          <div className="px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)] min-w-0">
            <div className="text-[11px] text-[var(--color-text-muted)]">Hashing</div>
            <div className="text-xs font-mono font-semibold text-[var(--color-text-primary)] sp-tabular truncate">
              {scanType === 'quick'
                ? 'Skipped'
                : `${(progress.files_hashed ?? 0).toLocaleString()} hashed`}
            </div>
            <div className="text-[11px] text-[var(--color-text-secondary)] truncate">
              {scanType === 'quick' ? 'Metadata only' : 'BLAKE3 content hash'}
            </div>
          </div>

          <div className="px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)] min-w-0">
            <div className="text-[11px] text-[var(--color-text-muted)]">Throughput</div>
            <div className="text-xs font-mono font-semibold text-[var(--color-text-primary)] sp-tabular truncate">
              Cur: {formatRate(currentRate, metric)}
            </div>
            <div className="text-[11px] font-mono text-[var(--color-text-secondary)] sp-tabular truncate">
              Avg: {formatRate(avgRate, metric)}
            </div>
          </div>
        </div>

        {/* Band 4: Current File Activity + Rolling Scaled Throughput Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(240px,310px)] gap-3 pt-2 border-t border-[var(--color-border)] items-start min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Current activity
            </div>
            <div
              className="sp-path-transition flex items-start gap-2 min-w-0"
              title={progress.current_path || stageLabel}
            >
              {progress.current_is_directory ? (
                <Folder
                  className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <FileIcon
                  className="w-4 h-4 text-[var(--color-text-muted)] flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-mono font-semibold text-[var(--color-text-primary)] truncate">
                  {pathParts.name || `${stageLabel}…`}
                </div>
                {pathParts.parent && (
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)] truncate">
                    {truncateMiddlePath(pathParts.parent, 64)}
                  </div>
                )}
              </div>
            </div>

            {previousPaths.length > 0 && (
              <div className="space-y-0.5 pt-1 pl-6 min-w-0">
                {previousPaths.map((entry) => (
                  <div
                    key={entry.path}
                    className="text-[11px] font-mono text-[var(--color-text-muted)] truncate opacity-75"
                    title={entry.path}
                  >
                    {truncateMiddlePath(entry.path, 66)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--color-text-muted)] inline-flex items-center gap-1 truncate">
                <Activity className="w-3 h-3 text-[var(--color-primary)] flex-shrink-0" aria-hidden="true" />
                Rolling rate
                {series.windowSeconds > 0 ? ` (last ${series.windowSeconds}s)` : ''}
              </span>
              <div className="inline-flex rounded border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-0.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setMetric('files')}
                  className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-colors ${
                    metric === 'files'
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  files/s
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('bytes')}
                  className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-colors ${
                    metric === 'bytes'
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  MB/s
                </button>
              </div>
            </div>

            <div
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2 py-1.5 min-w-0"
              aria-label="Live rolling throughput chart"
            >
              {hasChartData ? (
                <div className="flex items-stretch gap-1.5 min-w-0">
                  <div className="flex flex-col justify-between text-[9px] font-mono text-[var(--color-text-muted)] sp-tabular text-right min-w-[44px] flex-shrink-0 select-none">
                    <span>{formatRate(rawPeak > 0 ? yMax : 0, metric)}</span>
                    <span>0</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      preserveAspectRatio="none"
                      className="w-full h-[52px] block"
                      role="img"
                      aria-label={`Rolling ${metric === 'bytes' ? 'bytes per second' : 'files per second'} peaking at ${formatRate(rawPeak, metric)}`}
                    >
                      <line
                        x1="0"
                        y1={Math.round(chartH / 2)}
                        x2={chartW}
                        y2={Math.round(chartH / 2)}
                        stroke="var(--color-border)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <line
                        x1="0"
                        y1={chartH - 1}
                        x2={chartW}
                        y2={chartH - 1}
                        stroke="var(--color-border)"
                        strokeWidth="1"
                      />
                      {areaPoints && (
                        <polygon points={areaPoints} fill="var(--color-primary-subtle)" />
                      )}
                      <polyline
                        points={polylinePoints}
                        fill="none"
                        stroke="var(--color-primary)"
                        strokeWidth="1.75"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                    {rawPeak === 0 && (
                      <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5 truncate">
                        0 new {metric === 'bytes' ? 'bytes' : 'files'} in interval (hashing or waiting)
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="h-[52px] flex items-center justify-center text-[11px] text-[var(--color-text-muted)]">
                  Collecting throughput samples…
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
