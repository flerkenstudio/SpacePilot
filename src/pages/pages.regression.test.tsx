import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { useStore } from '@/store';
import Layout from '@/layouts/Layout';
import Dashboard from '@/pages/Dashboard';
import DriveAnalysis from '@/pages/DriveAnalysis';
import SmartCleanup from '@/pages/SmartCleanup';
import DuplicateFinder from '@/pages/DuplicateFinder';
import LargeFiles from '@/pages/LargeFiles';
import ScanHistory from '@/pages/ScanHistory';
import Settings from '@/pages/Settings';
import { analyzerApi, cleanerApi, drivesApi, historyApi, recommendationsApi, scannerApi, settingsApi } from '@/services/api';
import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener';

vi.mock('@tauri-apps/plugin-opener', () => ({
  openPath: vi.fn().mockResolvedValue(undefined),
  revealItemInDir: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/services/api', () => ({
  drivesApi: {
    getDrives: vi.fn().mockResolvedValue([]),
    getDriveInfo: vi.fn().mockResolvedValue(null),
  },
  scannerApi: {
    startScan: vi.fn(),
    cancelScan: vi.fn(),
    onScanProgress: vi.fn().mockResolvedValue(() => {}),
    onScanCompleted: vi.fn().mockResolvedValue(() => {}),
    onScanError: vi.fn().mockResolvedValue(() => {}),
    onScanCancelled: vi.fn().mockResolvedValue(() => {}),
  },
  analyzerApi: {
    analyzeStorage: vi.fn().mockResolvedValue([]),
    getLargeFiles: vi.fn().mockResolvedValue([]),
    findDuplicates: vi.fn().mockResolvedValue([]),
    generateRecommendations: vi.fn().mockResolvedValue([]),
    getFolderTree: vi.fn().mockResolvedValue([]),
    getExtensionStats: vi.fn().mockResolvedValue([]),
  },
  recommendationsApi: {
    getRecommendations: vi.fn().mockResolvedValue([]),
  },
  cleanerApi: {
    cleanupFiles: vi.fn().mockResolvedValue({
      id: 1,
      scan_session_id: 1,
      started_at: 1000,
      status: 'completed',
      total_selected: 1,
      total_size: 1000,
      succeeded_count: 1,
      failed_count: 0,
      method: 'recycle_bin',
    }),
    restoreFromQuarantine: vi.fn().mockResolvedValue(undefined),
    getQuarantineSize: vi.fn().mockResolvedValue(0),
    clearQuarantine: vi.fn().mockResolvedValue(0),
  },
  historyApi: {
    getScanHistory: vi.fn().mockResolvedValue([]),
    getCleanupHistory: vi.fn().mockResolvedValue([]),
    getQuarantineRecords: vi.fn().mockResolvedValue([]),
  },
  settingsApi: {
    getSettings: vi.fn().mockResolvedValue(null),
    updateSettings: vi.fn().mockResolvedValue(undefined),
    vacuumDatabase: vi.fn().mockResolvedValue(undefined),
    reindexDatabase: vi.fn().mockResolvedValue(undefined),
  },
}));

const baseSession = {
  id: 1,
  drive_letters: ['C'],
  started_at: 1000,
  status: 'completed' as const,
  total_files: 10,
  total_directories: 2,
  total_size: 5000,
  error_count: 0,
};

describe('Frontend Regression Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    useStore.setState({
      drives: [],
      selected_drives: [],
      scan_progress: null,
      current_session: baseSession,
      category_stats: [],
      large_files: [],
      duplicate_groups: [],
      recommendations: [],
      selected_recommendations: new Set(),
      cleanup_history: [],
      settings: {
        theme: 'dark',
        scan_hidden_files: false,
        scan_system_files: false,
        excluded_paths: [],
        large_file_thresholds: [100 * 1024 * 1024],
        include_removable_drives: false,
        include_network_drives: false,
        auto_refresh_drives: true,
        quarantine_location: '',
        max_quarantine_size: 10 * 1024 * 1024 * 1024,
        confirm_before_cleanup: true,
        show_protected_files: false,
      },
      is_scanning: false,
      last_error: null,
    });
  });

  describe('Layout global error banner', () => {
    it('renders last_error and dismisses it on click', () => {
      useStore.getState().setLastError('Disk read failure');
      render(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<div>Home</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByRole('alert')).toHaveTextContent('Disk read failure');
      fireEvent.click(screen.getByLabelText('Dismiss error'));
      expect(useStore.getState().last_error).toBeNull();
    });
  });

  describe('SmartCleanup', () => {
    it('selects all eligible filtered items via store and shows confirmation modal when confirm_before_cleanup is true', async () => {
      useStore.getState().setRecommendations([
        {
          id: 1,
          rec_type: 'temporary_files',
          path: 'C:\\Temp\\a.tmp',
          name: 'a.tmp',
          size: 1024,
          category: 'temporary',
          risk_level: 'green',
          reason: 'Temp',
          description: 'Temp',
          estimated_reclaimable: 1024,
          is_eligible: true,
          scan_session_id: 1,
        },
        {
          id: 2,
          rec_type: 'app_cache',
          path: 'C:\\Windows\\protected.sys',
          name: 'protected.sys',
          size: 2048,
          category: 'system',
          risk_level: 'red',
          reason: 'Protected',
          description: 'Protected',
          estimated_reclaimable: 0,
          is_eligible: false,
          scan_session_id: 1,
        },
      ]);

      render(
        <MemoryRouter>
          <SmartCleanup />
        </MemoryRouter>
      );

      const selectAllCheckbox = screen.getByLabelText('Select all filtered recommendations');
      fireEvent.click(selectAllCheckbox);

      expect(useStore.getState().selected_recommendations.has(1)).toBe(true);
      expect(useStore.getState().selected_recommendations.has(2)).toBe(false);

      fireEvent.click(screen.getByText('Move to Recycle Bin (Recommended)'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(cleanerApi.cleanupFiles).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText('Confirm Move to Recycle Bin'));
      await waitFor(() => {
        expect(cleanerApi.cleanupFiles).toHaveBeenCalledWith(
          1,
          [{ path: 'C:\\Temp\\a.tmp', rec_type: 'temporary_files' }],
          'recycle_bin'
        );
      });
    });
  });

  describe('DuplicateFinder', () => {
    it('reloads on minSize change, wires Preview/Open folder, and cleans selected duplicates', async () => {
      const sampleGroups = [
        {
          id: 1,
          hash: 'abcdef1234567890abcdef',
          size: 2048,
          file_count: 2,
          potential_reclaimable: 2048,
          files: [
            { path: 'C:\\Docs\\orig.txt', name: 'orig.txt', size: 2048, modified_at: 1000, hash: 'abcdef' },
            { path: 'C:\\Docs\\copy.txt', name: 'copy.txt', size: 2048, modified_at: 1000, hash: 'abcdef' },
          ],
        },
      ];
      vi.mocked(analyzerApi.findDuplicates).mockResolvedValue(sampleGroups);
      useStore.getState().setDuplicateGroups(sampleGroups);

      render(
        <MemoryRouter>
          <DuplicateFinder />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByLabelText('Min size:'), { target: { value: String(1024 * 1024) } });
      await waitFor(() => {
        expect(analyzerApi.findDuplicates).toHaveBeenCalledWith(1, 1024 * 1024);
      });

      // Expand group
      fireEvent.click(screen.getByLabelText('Expand'));

      fireEvent.click(screen.getAllByLabelText('Preview')[0]);
      expect(openPath).toHaveBeenCalledWith('C:\\Docs\\orig.txt');

      fireEvent.click(screen.getAllByLabelText('Open folder')[0]);
      expect(revealItemInDir).toHaveBeenCalledWith('C:\\Docs\\orig.txt');

      fireEvent.click(screen.getByText('Select Duplicates'));
      fireEvent.click(screen.getByText('Move to Recycle Bin (Recommended)'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.click(screen.getByText('Confirm Move to Recycle Bin'));

      await waitFor(() => {
        expect(cleanerApi.cleanupFiles).toHaveBeenCalledWith(
          1,
          [{ path: 'C:\\Docs\\copy.txt', rec_type: 'duplicate_files' }],
          'recycle_bin'
        );
      });
    });
  });

  describe('LargeFiles', () => {
    it('reloads on threshold change and wires Open containing folder', async () => {
      const sampleLargeFiles = [
        {
          path: 'C:\\Videos\\movie.mkv',
          name: 'movie.mkv',
          size: 500 * 1024 * 1024,
          extension: 'mkv',
          category: 'videos' as const,
          modified_at: 1000,
          parent_path: 'C:\\Videos',
        },
      ];
      vi.mocked(analyzerApi.getLargeFiles).mockResolvedValue(sampleLargeFiles);
      useStore.getState().setLargeFiles(sampleLargeFiles);

      render(
        <MemoryRouter>
          <LargeFiles />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByLabelText('Threshold:'), { target: { value: String(500 * 1024 * 1024) } });
      await waitFor(() => {
        expect(analyzerApi.getLargeFiles).toHaveBeenCalledWith(1, 500 * 1024 * 1024, 500);
      });

      fireEvent.click(screen.getByLabelText('Open containing folder'));
      expect(revealItemInDir).toHaveBeenCalledWith('C:\\Videos\\movie.mkv');
    });
  });

  describe('Settings', () => {
    it('does not overwrite quarantine_location with cleanup method and aligns excludedPathErrors per index', async () => {
      useStore.getState().setSettings({
        excluded_paths: ['', 'C:\\Windows'],
        quarantine_location: 'D:\\Quarantine',
      });

      render(
        <MemoryRouter>
          <Settings />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByText('Cleanup'));
      fireEvent.change(screen.getByLabelText('Default Cleanup Method'), { target: { value: 'quarantine' } });
      expect(useStore.getState().settings.quarantine_location).toBe('D:\\Quarantine');

      fireEvent.click(screen.getByText('Scanning'));
      const inputs = screen.getAllByPlaceholderText('C:\\\\Path\\\\To\\\\Exclude');
      fireEvent.change(inputs[1], { target: { value: 'C:\\Windows\\System32' } });
      expect(screen.getByText('System paths cannot be excluded')).toBeInTheDocument();
    });

    it('surfaces save errors when updateSettings rejects', async () => {
      vi.mocked(settingsApi.updateSettings).mockRejectedValueOnce(new Error('DB write failed'));

      render(
        <MemoryRouter>
          <Settings />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByText('Save Settings'));
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Failed to save settings: DB write failed');
      });
    });

    it('persists theme changes immediately via updateSettings', async () => {
      render(
        <MemoryRouter>
          <Settings />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByText('Light'));
      await waitFor(() => {
        expect(settingsApi.updateSettings).toHaveBeenCalledWith(
          expect.objectContaining({ theme: 'light' })
        );
      });
      expect(document.documentElement.classList.contains('light')).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });

  describe('Dashboard, DriveAnalysis, SmartCleanup & ScanHistory workflows', () => {
    it('Dashboard keeps is_scanning true when starting a scan', async () => {
      vi.mocked(drivesApi.getDrives).mockResolvedValue([
        {
          letter: 'C',
          label: 'System',
          filesystem: 'NTFS',
          total_space: 500_000_000_000,
          used_space: 200_000_000_000,
          free_space: 300_000_000_000,
          drive_type: 'fixed',
          is_accessible: true,
          is_system_drive: true,
        },
      ]);
      vi.mocked(scannerApi.startScan).mockResolvedValue({
        ...baseSession,
        status: 'running',
      });

      render(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/drives" element={<div>Drive Analysis Route</div>} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getAllByText('Scan All Drives').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getAllByText('Scan All Drives')[0]);
      await waitFor(() => {
        expect(scannerApi.startScan).toHaveBeenCalledWith(['C'], 'full');
      });
      expect(useStore.getState().is_scanning).toBe(true);
    });

    it('DriveAnalysis switches drives and renders nested folder hierarchy', async () => {
      vi.mocked(drivesApi.getDrives).mockResolvedValue([
        {
          letter: 'C',
          label: 'System',
          filesystem: 'NTFS',
          total_space: 500_000_000_000,
          used_space: 200_000_000_000,
          free_space: 300_000_000_000,
          drive_type: 'fixed',
          is_accessible: true,
          is_system_drive: true,
        },
      ]);
      vi.mocked(analyzerApi.getFolderTree).mockResolvedValue([
        {
          path: 'C:\\Projects',
          name: 'Projects',
          size: 1024 * 1024,
          file_count: 5,
          directory_count: 1,
          modified_at: 1000,
          parent_path: 'C:\\',
          children: [
            {
              path: 'C:\\Projects\\Sub',
              name: 'Sub',
              size: 512 * 1024,
              file_count: 2,
              directory_count: 0,
              modified_at: 1000,
              parent_path: 'C:\\Projects',
              children: [],
            },
          ],
        },
      ]);

      render(
        <MemoryRouter initialEntries={['/drives?drive=C']}>
          <DriveAnalysis />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByText('Folder Hierarchy'));
      await waitFor(() => {
        expect(screen.getByText('Projects')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Projects'));
      expect(screen.getByText('Sub')).toBeInTheDocument();
    });

    it('SmartCleanup generates recommendations automatically when DB has none', async () => {
      vi.mocked(recommendationsApi.getRecommendations).mockResolvedValueOnce([]);
      vi.mocked(analyzerApi.generateRecommendations).mockResolvedValueOnce([
        {
          id: 10,
          rec_type: 'temporary_files',
          path: 'C:\\Temp\\old.tmp',
          name: 'old.tmp',
          size: 2048,
          category: 'temporary',
          risk_level: 'green',
          reason: 'Temporary file detected',
          description: '12 days old',
          estimated_reclaimable: 2048,
          is_eligible: true,
          scan_session_id: 1,
        },
      ]);

      render(
        <MemoryRouter>
          <SmartCleanup />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(analyzerApi.generateRecommendations).toHaveBeenCalledWith(1);
        expect(screen.getByText('old.tmp')).toBeInTheDocument();
      });
    });

    it('ScanHistory formats short durations and confirms quarantine restore via dialog', async () => {
      vi.mocked(historyApi.getScanHistory).mockResolvedValue([
        {
          ...baseSession,
          started_at: 1000,
          completed_at: 1020,
          scan_type: 'quick',
        },
      ]);
      vi.mocked(historyApi.getQuarantineRecords).mockResolvedValue([
        {
          id: 7,
          original_path: 'C:\\Temp\\q.tmp',
          quarantine_path: 'C:\\Quarantine\\q.tmp',
          name: 'q.tmp',
          size: 1024,
          deleted_at: 1020,
          cleanup_operation_id: 1,
        },
      ]);

      render(
        <MemoryRouter>
          <ScanHistory />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('20s')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Quarantine'));
      await waitFor(() => {
        expect(screen.getByText('q.tmp')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Restore'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.click(screen.getAllByText('Restore').slice(-1)[0]);

      await waitFor(() => {
        expect(cleanerApi.restoreFromQuarantine).toHaveBeenCalledWith(7);
      });
    });
  });
});
