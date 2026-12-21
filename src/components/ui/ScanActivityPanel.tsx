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
  getPhaseStatus,
  getScanPhases,
  getStageLabel,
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

function buildSparklinePoints(
  activity: ScanActivityPoint[],
  width: number,
  height: number
): { points: string; areaPoints: string; maxRate: number } | null {
  if (activity.length < 2) return null;

  const values: number[] = activity.map((pt, idx) => {
    if (pt.files_per_second !== null && pt.files_per_second > 0) {
      return pt.files_per_second;
    }
    if (idx === 0) return 0;
    const prev = activity[idx - 1];
    const dt = Math.max(0.1, (pt.timestamp_ms - prev.timestamp_ms) / 1000);
    const df = Math.max(0, pt.files_scanned - prev.files_scanned);
    return df / dt;
  });

  const maxRate = Math.max(...values, 1);
  const stepX = width / Math.max(values.length - 1, 1);
  const coords = values.map((v, i) => {
    const x = Number((i * stepX).toFixed(1));
    const y = Number((height - 2 - (v / maxRate) * (height - 4)).toFixed(1));
    return `${x},${y}`;
  });

  const points = coords.join(' ');
  const areaPoints = `0,${height} ${points} ${width},${height}`;
  return { points, areaPoints, maxRate };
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
  const phases = getScanPhases(scanType);
  const stageLabel = getStageLabel(progress.stage);
  const activeDrive = progress.current_drive || driveLabel;
  const sparkline = buildSparklinePoints(activity, 180, 32);
  const previousPaths = recentPaths.slice(1, 4);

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

  return (
    <Card padding="sm" className="sp-scan-surface sp-fade-in-up">
      <CardContent className="space-y-2.5">
        {/* Accessible summary live region (announces stage transitions, not per-file paths) */}
        <span className="sr-only" role="status" aria-live="polite">
          {stageLabel}
          {activeDrive ? ` on drive ${activeDrive}` : ''}.
        </span>

        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="sp-scan-dot" aria-hidden="true" />
            <StatusBadge variant={stageVariant} size="sm">
              {progress.stage}
            </StatusBadge>
            <span className="font-semibold text-[13px] text-[var(--color-text-primary)] truncate">
              {stageLabel}
            </span>
            {activeDrive && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-surface-hover)] text-[11px] font-mono text-[var(--color-text-secondary)]">
                <HardDrive className="w-3 h-3" aria-hidden="true" />
                {activeDrive}:\
              </span>
            )}
            <span className="text-[11px] text-[var(--color-text-muted)] hidden sm:inline">
              {scanModeText}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--color-text-secondary)]">
            <span className="font-mono sp-tabular">
              {progress.files_scanned.toLocaleString()} files •{' '}
              {progress.directories_scanned.toLocaleString()} folders
            </span>
            <span className="font-mono sp-tabular text-[var(--color-text-primary)]">
              {formatBytes(progress.total_size)}
            </span>
            <span className="font-mono sp-tabular flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {formatDurationSeconds(elapsedSeconds)}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={onCancel}
              icon={<Square className="w-3.5 h-3.5" />}
            >
              Cancel Scan
            </Button>
          </div>
        </div>

        {/* Honest indeterminate progress bar (total file count is unknown) */}
        <Progress
          value={0}
          max={100}
          indeterminate
          size="sm"
          ariaLabel={`${stageLabel}${activeDrive ? ` on drive ${activeDrive}` : ''}`}
        />

        {/* Real backend phase stepper */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          aria-label="Scan phases"
        >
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
          {typeof progress.total_drives === 'number' && progress.total_drives > 1 && (
            <span className="ml-auto text-[11px] font-mono text-[var(--color-text-muted)] sp-tabular">
              Drive {Math.min((progress.drives_completed ?? 0) + 1, progress.total_drives)}/
              {progress.total_drives}
            </span>
          )}
        </div>

        {/* Bottom telemetry strip: current path + previous activity + real throughput sparkline */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 pt-1 border-t border-[var(--color-border)] items-center">
          <div className="min-w-0 space-y-1">
            <div
              className="sp-path-transition flex items-center gap-1.5 text-xs font-mono text-[var(--color-text-primary)] min-w-0"
              title={progress.current_path || stageLabel}
            >
              {progress.current_is_directory ? (
                <Folder className="w-3.5 h-3.5 text-[var(--color-primary)] flex-shrink-0" aria-hidden="true" />
              ) : (
                <FileIcon className="w-3.5 h-3.5 text-[var(--color-text-muted)] flex-shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                {progress.current_path
                  ? truncateMiddlePath(progress.current_path, 86)
                  : `${stageLabel}…`}
              </span>
            </div>

            {previousPaths.length > 0 && (
              <div className="flex flex-col gap-0.5 pl-5">
                {previousPaths.slice(0, 2).map((entry) => (
                  <div
                    key={entry.path}
                    className="text-[11px] font-mono text-[var(--color-text-muted)] truncate opacity-75"
                    title={entry.path}
                  >
                    {truncateMiddlePath(entry.path, 78)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="text-right text-[11px] font-mono sp-tabular leading-tight">
              <div className="text-[var(--color-text-secondary)] flex items-center justify-end gap-1">
                <Activity className="w-3 h-3 text-[var(--color-primary)]" aria-hidden="true" />
                {typeof progress.files_per_second === 'number'
                  ? `${Math.round(progress.files_per_second).toLocaleString()} files/s`
                  : 'Measuring…'}
              </div>
              {typeof progress.bytes_per_second === 'number' && progress.bytes_per_second > 0 && (
                <div className="text-[var(--color-text-muted)]">
                  {formatBytes(progress.bytes_per_second)}/s
                </div>
              )}
              {typeof progress.files_hashed === 'number' &&
                progress.files_hashed > 0 &&
                scanType !== 'quick' && (
                  <div className="text-[var(--color-text-muted)]">
                    {progress.files_hashed.toLocaleString()} hashed
                  </div>
                )}
            </div>

            <div
              className="w-[180px] h-[34px] rounded border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-1 flex items-center justify-center flex-shrink-0"
              aria-label="Live scan discovery rate chart"
            >
              {sparkline ? (
                <svg
                  width="172"
                  height="30"
                  viewBox="0 0 180 32"
                  className="overflow-visible"
                  role="img"
                  aria-label={`Scan throughput peaking at ${Math.round(sparkline.maxRate)} files per second`}
                >
                  <polygon
                    points={sparkline.areaPoints}
                    fill="var(--color-primary-subtle)"
                  />
                  <polyline
                    points={sparkline.points}
                    fill="none"
                    stroke="var(--color-primary)"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <span className="text-[10px] text-[var(--color-text-muted)]">
                  Collecting activity…
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
