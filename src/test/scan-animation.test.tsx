import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  computeThroughputSeries,
  createProgressThrottler,
  getPhaseStatus,
  getScanPhases,
  splitPathParts,
  truncateMiddlePath,
  validateScanProgress,
  validateScanSession,
} from '@/utils/scanEvents';
import { Progress } from '@/components/ui/Progress';
import { ScanActivityPanel } from '@/components/ui/ScanActivityPanel';
import { ScanCompletionBanner } from '@/components/ui/ScanCompletionBanner';
import { useStore } from '@/store';
import Layout from '@/layouts/Layout';
import { scannerApi } from '@/services/api';
import type { ScanProgress, ScanSession } from '@/types';

vi.mock('@/services/api', () => ({
  scannerApi: {
    startScan: vi.fn(),
    cancelScan: vi.fn(),
    onScanProgress: vi.fn(),
    onScanCompleted: vi.fn(),
    onScanError: vi.fn(),
    onScanCancelled: vi.fn(),
  },
  settingsApi: {
    updateSettings: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('Scan Event Validation & Utilities', () => {
  it('validates a well-formed extended ScanProgress payload', () => {
    const valid = validateScanProgress({
      stage: 'hashing',
      current_path: 'C:\\Users\\Demo\\file.bin',
      files_scanned: 120,
      directories_scanned: 14,
      total_size: 4096,
      errors: 1,
      start_time: 1700000000,
      current_drive: 'C',
      current_is_directory: false,
      files_per_second: 42.5,
      bytes_per_second: 102400,
      drives_completed: 0,
      total_drives: 2,
      files_hashed: 80,
      timestamp_ms: 1700000005000,
    });
    expect(valid).not.toBeNull();
    expect(valid?.stage).toBe('hashing');
    expect(valid?.current_drive).toBe('C');
    expect(valid?.files_hashed).toBe(80);
  });

  it('rejects malformed or unknown-stage ScanProgress payloads', () => {
    expect(validateScanProgress(null)).toBeNull();
    expect(validateScanProgress('bad')).toBeNull();
    expect(validateScanProgress({ stage: 'invented_stage' })).toBeNull();
  });

  it('clamps invalid numeric fields without crashing', () => {
    const p = validateScanProgress({
      stage: 'scanning',
      current_path: 123,
      files_scanned: -5,
      directories_scanned: Number.NaN,
      total_size: Infinity,
      errors: 'oops',
      start_time: 100,
      files_per_second: -1,
    });
    expect(p?.current_path).toBe('');
    expect(p?.files_scanned).toBe(0);
    expect(p?.directories_scanned).toBe(0);
    expect(p?.total_size).toBe(0);
    expect(p?.errors).toBe(0);
    expect(p?.files_per_second).toBeUndefined();
  });

  it('validates ScanSession payloads accurately', () => {
    expect(validateScanSession(null)).toBeNull();
    expect(validateScanSession({ status: 'bogus' })).toBeNull();
    const s = validateScanSession({
      id: 4,
      drive_letters: ['C', 123],
      started_at: 1000,
      completed_at: 1010,
      status: 'completed',
      total_files: 50,
      total_directories: 5,
      total_size: 2048,
      error_count: 0,
      scan_type: 'quick',
    });
    expect(s?.drive_letters).toEqual(['C']);
    expect(s?.scan_type).toBe('quick');
  });

  it('truncates long paths from the middle while preserving drive and filename', () => {
    const long = 'C:\\Users\\Example\\Documents\\Deeply\\Nested\\Folder\\Structure\\archive_2026_backup.zip';
    const truncated = truncateMiddlePath(long, 48);
    expect(truncated.length).toBeLessThanOrEqual(48);
    expect(truncated.startsWith('C:\\Users\\')).toBe(true);
    expect(truncated.endsWith('archive_2026_backup.zip')).toBe(true);
    expect(truncated).toContain('…');
  });

  it('computes honest scan phase states without prematurely completing future phases', () => {
    const fullPhases = getScanPhases('full');
    expect(fullPhases.some((p) => p.id === 'hashing')).toBe(true);
    expect(getPhaseStatus('initializing', 'scanning', fullPhases)).toBe('done');
    expect(getPhaseStatus('scanning', 'scanning', fullPhases)).toBe('active');
    expect(getPhaseStatus('hashing', 'scanning', fullPhases)).toBe('pending');
    expect(getPhaseStatus('completed', 'saving', fullPhases)).toBe('pending');
    expect(getPhaseStatus('completed', 'cancelled', fullPhases)).toBe('cancelled');
    expect(getPhaseStatus('completed', 'failed', fullPhases)).toBe('failed');

    const quickPhases = getScanPhases('quick');
    expect(quickPhases.some((p) => p.id === 'hashing')).toBe(false);
  });
});

describe('Progress Throttler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('coalesces rapid scanning updates, preserves latest totals, and flushes stage transitions immediately', () => {
    const seen: ScanProgress[] = [];
    const throttler = createProgressThrottler(120, (p) => seen.push(p));

    const mk = (stage: ScanProgress['stage'], files: number): ScanProgress => ({
      stage,
      current_path: `C:\\f${files}.txt`,
      files_scanned: files,
      directories_scanned: 1,
      total_size: files * 10,
      errors: 0,
      start_time: 1000,
    });

    throttler.push(mk('scanning', 10));
    throttler.push(mk('scanning', 20));
    throttler.push(mk('scanning', 30));
    expect(seen).toHaveLength(1);
    expect(seen[0].files_scanned).toBe(10);

    vi.advanceTimersByTime(130);
    expect(seen).toHaveLength(2);
    expect(seen[1].files_scanned).toBe(30);

    // Transition stages flush immediately
    throttler.push(mk('analyzing', 30));
    expect(seen).toHaveLength(3);
    expect(seen[2].stage).toBe('analyzing');

    throttler.cancel();
  });
});

describe('Store Activity Bounds & Reduced Motion', () => {
  beforeEach(() => {
    useStore.getState().resetScanData();
    useStore.getState().setReducedMotion(false);
  });

  it('bounds scan_activity to 60 points and recent_scan_paths to 5 entries', () => {
    const push = useStore.getState().pushScanProgressSample;
    for (let i = 1; i <= 80; i++) {
      push({
        stage: 'scanning',
        current_path: `C:\\dir\\file_${i}.bin`,
        files_scanned: i,
        directories_scanned: 1,
        total_size: i * 100,
        errors: 0,
        start_time: 1000,
        timestamp_ms: 1000 + i * 1000,
      });
    }
    expect(useStore.getState().scan_activity.length).toBe(60);
    expect(useStore.getState().recent_scan_paths.length).toBe(5);
    expect(useStore.getState().recent_scan_paths[0].path).toBe('C:\\dir\\file_80.bin');

    useStore.getState().resetScanData();
    expect(useStore.getState().scan_activity).toEqual([]);
    expect(useStore.getState().recent_scan_paths).toEqual([]);
  });

  it('toggles reduced_motion flag cleanly', () => {
    useStore.getState().setReducedMotion(true);
    expect(useStore.getState().reduced_motion).toBe(true);
  });
});

describe('Animation & Status Components', () => {
  it('renders Progress indeterminate mode without fake aria-valuenow', () => {
    render(<Progress value={0} max={100} indeterminate ariaLabel="Drive scan" />);
    const bar = screen.getByRole('progressbar', { name: 'Drive scan' });
    expect(bar.getAttribute('aria-valuenow')).toBeNull();
    expect(bar.getAttribute('aria-valuetext')).toContain('total count unknown');
  });

  it('renders ScanActivityPanel with real counters, honest progress, tooltip, and Cancel action', () => {
    const onCancel = vi.fn();
    render(
      <ScanActivityPanel
        progress={{
          stage: 'hashing',
          current_path: 'C:\\Temp\\sample_payload.bin',
          files_scanned: 420,
          directories_scanned: 18,
          total_size: 20480,
          errors: 0,
          start_time: 1000,
          current_drive: 'C',
          current_is_directory: false,
          files_per_second: 140,
          files_hashed: 200,
          drives_completed: 0,
          total_drives: 2,
        }}
        elapsedSeconds={3}
        scanType="full"
        activity={[
          { timestamp_ms: 1000, files_scanned: 100, directories_scanned: 5, total_size: 5000, files_per_second: 100 },
          { timestamp_ms: 2000, files_scanned: 420, directories_scanned: 18, total_size: 20480, files_per_second: 140 },
        ]}
        recentPaths={[
          { path: 'C:\\Temp\\sample_payload.bin', is_directory: false, stage: 'hashing' },
          { path: 'C:\\Temp\\previous_file.bin', is_directory: false, stage: 'scanning' },
        ]}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText(/420 files/)).toBeInTheDocument();
    expect(screen.getByText(/Cur: 320 files\/s/)).toBeInTheDocument();
    expect(screen.getAllByText('Hashing').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('200 hashed')).toBeInTheDocument();
    expect(screen.getByTitle('C:\\Temp\\sample_payload.bin')).toBeInTheDocument();
    expect(screen.getByText('sample_payload.bin')).toBeInTheDocument();
    expect(screen.getByText('0 / 2 drives done')).toBeInTheDocument();
    expect(screen.getByText('Overall drive progress')).toBeInTheDocument();
    expect(screen.getByText('Total unknown')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'MB/s' }));
    expect(screen.getByText(/Cur: 15\.12 KB\/s/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancel Scan/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('splits Windows paths cleanly and computes true rolling throughput intervals', () => {
    expect(splitPathParts('C:\\Users\\Demo\\report.pdf')).toEqual({
      name: 'report.pdf',
      parent: 'C:\\Users\\Demo',
    });
    expect(splitPathParts('C:\\pagefile.sys')).toEqual({
      name: 'pagefile.sys',
      parent: 'C:\\',
    });

    // Insufficient data returns null rates
    expect(computeThroughputSeries([]).samples).toHaveLength(0);
    expect(
      computeThroughputSeries([
        { timestamp_ms: 1000, files_scanned: 10, total_size: 1000, files_per_second: 10 },
      ]).currentFilesPerSec
    ).toBeNull();

    // Rolling interval differs from flattened cumulative average
    const series = computeThroughputSeries(
      [
        { timestamp_ms: 0, files_scanned: 0, total_size: 0, files_per_second: 0 },
        { timestamp_ms: 1000, files_scanned: 1000, total_size: 100000, files_per_second: 1000 },
        { timestamp_ms: 2000, files_scanned: 1100, total_size: 110000, files_per_second: 550 },
        { timestamp_ms: 3000, files_scanned: 1200, total_size: 120000, files_per_second: 400 },
      ],
      30_000
    );
    expect(series.currentFilesPerSec).toBe(100);
    expect(series.avgFilesPerSec).toBe(400);
    expect(series.peakFilesPerSec).toBe(1000);
    expect(series.windowSeconds).toBe(2);

    // Zero interval renders cleanly
    const zero = computeThroughputSeries(
      [
        { timestamp_ms: 0, files_scanned: 100, total_size: 5000, files_per_second: 100 },
        { timestamp_ms: 1000, files_scanned: 100, total_size: 5000, files_per_second: 50 },
        { timestamp_ms: 2000, files_scanned: 100, total_size: 5000, files_per_second: 33 },
      ],
      30_000
    );
    expect(zero.currentFilesPerSec).toBe(0);
    expect(zero.peakFilesPerSec).toBe(0);
  });

  it('renders ScanCompletionBanner accurately for completed, cancelled, and failed states', () => {
    const onNavigate = vi.fn();
    const onRetry = vi.fn();
    const base: ScanSession = {
      id: 9,
      drive_letters: ['C'],
      started_at: 100,
      completed_at: 112,
      status: 'completed',
      total_files: 500,
      total_directories: 40,
      total_size: 1048576,
      error_count: 0,
    };

    const { rerender } = render(
      <ScanCompletionBanner session={base} onNavigate={onNavigate} showAnalyzeLink />
    );
    expect(screen.getByText(/Scan completed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View Analysis/i }));
    expect(onNavigate).toHaveBeenCalledWith('/drives?drive=C');

    rerender(
      <ScanCompletionBanner
        session={{ ...base, status: 'cancelled' }}
        onNavigate={onNavigate}
        onRetry={onRetry}
      />
    );
    expect(screen.getByText('Scan cancelled')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Scan Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ScanCompletionBanner
        session={{ ...base, status: 'failed' }}
        onNavigate={onNavigate}
        onRetry={onRetry}
      />
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Scan failed')).toBeInTheDocument();
  });

  it('unsubscribes scan event listeners when Layout unmounts', async () => {
    const unlistenProgress = vi.fn();
    const unlistenCompleted = vi.fn();
    const unlistenError = vi.fn();
    const unlistenCancelled = vi.fn();
    vi.mocked(scannerApi.onScanProgress).mockResolvedValue(unlistenProgress);
    vi.mocked(scannerApi.onScanCompleted).mockResolvedValue(unlistenCompleted);
    vi.mocked(scannerApi.onScanError).mockResolvedValue(unlistenError);
    vi.mocked(scannerApi.onScanCancelled).mockResolvedValue(unlistenCancelled);

    const { unmount } = render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(scannerApi.onScanCancelled).toHaveBeenCalledTimes(1);
    });
    // Flush the final await microtask before unmounting
    await new Promise((resolve) => setTimeout(resolve, 0));
    unmount();

    expect(unlistenProgress).toHaveBeenCalledTimes(1);
    expect(unlistenCompleted).toHaveBeenCalledTimes(1);
    expect(unlistenError).toHaveBeenCalledTimes(1);
    expect(unlistenCancelled).toHaveBeenCalledTimes(1);
  });
});
