import type { ScanProgress, ScanSession, ScanStage } from '@/types';

const VALID_STAGES: ReadonlySet<string> = new Set<ScanStage>([
  'initializing',
  'discovering',
  'scanning',
  'hashing',
  'analyzing',
  'saving',
  'completed',
  'cancelled',
  'failed',
]);

const TERMINAL_OR_TRANSITION_STAGES: ReadonlySet<ScanStage> = new Set<ScanStage>([
  'initializing',
  'discovering',
  'analyzing',
  'saving',
  'completed',
  'cancelled',
  'failed',
]);

function toNonNegativeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function toOptionalNonNegativeFinite(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return value;
}

/**
 * Validates incoming Tauri `scan-progress` payloads so malformed data
 * cannot corrupt counters, crash components, or inject invalid stages.
 */
export function validateScanProgress(payload: unknown): ScanProgress | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as Record<string, unknown>;

  if (typeof raw.stage !== 'string' || !VALID_STAGES.has(raw.stage)) {
    return null;
  }

  return {
    stage: raw.stage as ScanStage,
    current_path: typeof raw.current_path === 'string' ? raw.current_path : '',
    files_scanned: Math.floor(toNonNegativeFinite(raw.files_scanned)),
    directories_scanned: Math.floor(toNonNegativeFinite(raw.directories_scanned)),
    total_size: Math.floor(toNonNegativeFinite(raw.total_size)),
    errors: Math.floor(toNonNegativeFinite(raw.errors)),
    start_time: Math.floor(toNonNegativeFinite(raw.start_time)),
    estimated_time_remaining: toOptionalNonNegativeFinite(raw.estimated_time_remaining),
    current_drive: typeof raw.current_drive === 'string' && raw.current_drive.trim()
      ? raw.current_drive.trim()
      : undefined,
    current_is_directory:
      typeof raw.current_is_directory === 'boolean' ? raw.current_is_directory : undefined,
    files_per_second: toOptionalNonNegativeFinite(raw.files_per_second),
    bytes_per_second: toOptionalNonNegativeFinite(raw.bytes_per_second),
    drives_completed: toOptionalNonNegativeFinite(raw.drives_completed),
    total_drives: toOptionalNonNegativeFinite(raw.total_drives),
    files_hashed: toOptionalNonNegativeFinite(raw.files_hashed),
    timestamp_ms: toOptionalNonNegativeFinite(raw.timestamp_ms),
  };
}

/**
 * Validates incoming Tauri `scan-completed` session payloads.
 */
export function validateScanSession(payload: unknown): ScanSession | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as Record<string, unknown>;

  const status = raw.status;
  if (status !== 'running' && status !== 'completed' && status !== 'cancelled' && status !== 'failed') {
    return null;
  }

  const driveLetters = Array.isArray(raw.drive_letters)
    ? raw.drive_letters.filter((d): d is string => typeof d === 'string')
    : [];

  return {
    id: typeof raw.id === 'number' && Number.isFinite(raw.id) ? raw.id : undefined,
    drive_letters: driveLetters,
    started_at: Math.floor(toNonNegativeFinite(raw.started_at)),
    completed_at: toOptionalNonNegativeFinite(raw.completed_at),
    status,
    total_files: Math.floor(toNonNegativeFinite(raw.total_files)),
    total_directories: Math.floor(toNonNegativeFinite(raw.total_directories)),
    total_size: Math.floor(toNonNegativeFinite(raw.total_size)),
    error_count: Math.floor(toNonNegativeFinite(raw.error_count)),
    scan_type:
      raw.scan_type === 'full' || raw.scan_type === 'quick' || raw.scan_type === 'incremental'
        ? raw.scan_type
        : undefined,
  };
}

export interface ProgressThrottler {
  push: (progress: ScanProgress) => void;
  flush: () => void;
  cancel: () => void;
}

/**
 * Coalesces high-frequency `scan-progress` updates while flushing stage transitions
 * immediately and always preserving the latest exact counters.
 */
export function createProgressThrottler(
  intervalMs: number,
  onFlush: (progress: ScanProgress) => void
): ProgressThrottler {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: ScanProgress | null = null;
  let lastStage: ScanStage | null = null;
  let lastFlushAt = 0;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const emit = (progress: ScanProgress) => {
    clearTimer();
    pending = null;
    lastStage = progress.stage;
    lastFlushAt = Date.now();
    onFlush(progress);
  };

  return {
    push(progress: ScanProgress) {
      const stageChanged = lastStage !== progress.stage;
      const isTransition = TERMINAL_OR_TRANSITION_STAGES.has(progress.stage);
      const elapsed = Date.now() - lastFlushAt;

      if (stageChanged || isTransition || elapsed >= intervalMs) {
        emit(progress);
        return;
      }

      pending = progress;
      if (timer === null) {
        const wait = Math.max(16, intervalMs - elapsed);
        timer = setTimeout(() => {
          timer = null;
          if (pending) emit(pending);
        }, wait);
      }
    },
    flush() {
      if (pending) emit(pending);
    },
    cancel() {
      clearTimer();
      pending = null;
      lastStage = null;
    },
  };
}

export type PhaseStatus = 'pending' | 'active' | 'done' | 'skipped' | 'cancelled' | 'failed';

export interface ScanPhaseDef {
  id: Exclude<ScanStage, 'cancelled' | 'failed'>;
  label: string;
}

const ALL_SCAN_PHASES: readonly ScanPhaseDef[] = [
  { id: 'initializing', label: 'Initializing' },
  { id: 'discovering', label: 'Discovering' },
  { id: 'scanning', label: 'Scanning' },
  { id: 'hashing', label: 'Hashing' },
  { id: 'analyzing', label: 'Analyzing' },
  { id: 'saving', label: 'Saving' },
  { id: 'completed', label: 'Completed' },
];

export function getScanPhases(scanType?: 'full' | 'quick' | 'incremental'): readonly ScanPhaseDef[] {
  if (scanType === 'quick') {
    return ALL_SCAN_PHASES.filter((p) => p.id !== 'hashing');
  }
  return ALL_SCAN_PHASES;
}

export function getStageLabel(stage: ScanStage): string {
  switch (stage) {
    case 'initializing':
      return 'Initializing scan';
    case 'discovering':
      return 'Discovering drives';
    case 'scanning':
      return 'Traversing & processing files';
    case 'hashing':
      return 'Calculating BLAKE3 hashes';
    case 'analyzing':
      return 'Building storage analysis';
    case 'saving':
      return 'Saving results to database';
    case 'completed':
      return 'Scan completed';
    case 'cancelled':
      return 'Scan cancelled';
    case 'failed':
      return 'Scan failed';
  }
}

export function getPhaseStatus(
  phaseId: ScanPhaseDef['id'],
  currentStage: ScanStage,
  phases: readonly ScanPhaseDef[]
): PhaseStatus {
  if (currentStage === 'completed') {
    return 'done';
  }
  if (currentStage === 'cancelled') {
    return phaseId === 'completed' ? 'cancelled' : 'pending';
  }
  if (currentStage === 'failed') {
    return phaseId === 'completed' ? 'failed' : 'pending';
  }

  const currentIdx = phases.findIndex((p) => p.id === currentStage);
  const phaseIdx = phases.findIndex((p) => p.id === phaseId);

  if (currentIdx === -1 || phaseIdx === -1) return 'pending';
  if (phaseIdx < currentIdx) return 'done';
  if (phaseIdx === currentIdx) return 'active';
  return 'pending';
}

/**
 * Truncates long Windows paths from the middle while preserving drive root and file name.
 */
export function truncateMiddlePath(filePath: string, maxLength = 76): string {
  if (!filePath || filePath.length <= maxLength) return filePath;
  const headLen = Math.max(12, Math.floor(maxLength * 0.36));
  const tailLen = Math.max(16, maxLength - headLen - 3);
  return `${filePath.slice(0, headLen)}…${filePath.slice(filePath.length - tailLen)}`;
}

/**
 * Splits a Windows or POSIX file path into its base name and parent directory.
 */
export function splitPathParts(filePath: string): { name: string; parent: string } {
  if (!filePath) return { name: '', parent: '' };
  const trimmed = filePath.replace(/[\\/]+$/, '');
  if (!trimmed) return { name: filePath, parent: '' };
  const lastSep = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
  if (lastSep === -1) return { name: trimmed, parent: '' };
  if (lastSep === 2 && /^[A-Za-z]:/.test(trimmed)) {
    return { name: trimmed.slice(3), parent: trimmed.slice(0, 3) };
  }
  return {
    name: trimmed.slice(lastSep + 1),
    parent: trimmed.slice(0, lastSep),
  };
}

export interface ThroughputSample {
  timestamp_ms: number;
  filesPerSecond: number;
  bytesPerSecond: number;
}

export interface ThroughputSeries {
  samples: ThroughputSample[];
  currentFilesPerSec: number | null;
  currentBytesPerSec: number | null;
  avgFilesPerSec: number | null;
  avgBytesPerSec: number | null;
  peakFilesPerSec: number;
  peakBytesPerSec: number;
  windowSeconds: number;
}

/**
 * Computes true rolling interval throughput (NOT flattened cumulative average)
 * strictly from consecutive genuine ScanActivityPoint samples inside `windowMs`.
 */
export function computeThroughputSeries(
  activity: ReadonlyArray<{
    timestamp_ms: number;
    files_scanned: number;
    total_size: number;
    files_per_second: number | null;
  }>,
  windowMs = 30_000
): ThroughputSeries {
  if (activity.length < 2) {
    return {
      samples: [],
      currentFilesPerSec: null,
      currentBytesPerSec: null,
      avgFilesPerSec: null,
      avgBytesPerSec: null,
      peakFilesPerSec: 0,
      peakBytesPerSec: 0,
      windowSeconds: 0,
    };
  }

  const latestTs = activity[activity.length - 1].timestamp_ms;
  const cutoff = latestTs - windowMs;
  const rawIntervals: ThroughputSample[] = [];

  for (let i = 1; i < activity.length; i++) {
    const prev = activity[i - 1];
    const curr = activity[i];
    const dtMs = curr.timestamp_ms - prev.timestamp_ms;
    if (dtMs <= 0) continue;
    // Skip points before rolling window (keep only if curr is inside the window)
    if (curr.timestamp_ms < cutoff) continue;

    const dtSec = dtMs / 1000;
    const df = Math.max(0, curr.files_scanned - prev.files_scanned);
    const db = Math.max(0, curr.total_size - prev.total_size);
    rawIntervals.push({
      timestamp_ms: curr.timestamp_ms,
      filesPerSecond: df / dtSec,
      bytesPerSecond: db / dtSec,
    });
  }

  if (rawIntervals.length === 0) {
    return {
      samples: [],
      currentFilesPerSec: null,
      currentBytesPerSec: null,
      avgFilesPerSec: null,
      avgBytesPerSec: null,
      peakFilesPerSec: 0,
      peakBytesPerSec: 0,
      windowSeconds: 0,
    };
  }

  const first = activity[0];
  const last = activity[activity.length - 1];
  const totalElapsedSec = (last.timestamp_ms - first.timestamp_ms) / 1000;
  const windowFirstTs = rawIntervals[0].timestamp_ms;
  const windowSpanSec = Math.max(1, Math.round((last.timestamp_ms - windowFirstTs) / 1000));

  const latest = rawIntervals[rawIntervals.length - 1];
  const peakFilesPerSec = rawIntervals.reduce((m, s) => Math.max(m, s.filesPerSecond), 0);
  const peakBytesPerSec = rawIntervals.reduce((m, s) => Math.max(m, s.bytesPerSecond), 0);

  const avgFilesPerSec =
    totalElapsedSec > 0 ? Math.max(0, last.files_scanned - first.files_scanned) / totalElapsedSec : null;
  const avgBytesPerSec =
    totalElapsedSec > 0 ? Math.max(0, last.total_size - first.total_size) / totalElapsedSec : null;

  return {
    samples: rawIntervals,
    currentFilesPerSec: latest.filesPerSecond,
    currentBytesPerSec: latest.bytesPerSecond,
    avgFilesPerSec,
    avgBytesPerSec,
    peakFilesPerSec,
    peakBytesPerSec,
    windowSeconds: windowSpanSec,
  };
}
