import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useStore } from './store';

describe('Store', () => {
  beforeEach(() => {
    // Reset store to initial state before each test
    useStore.setState({
      drives: [],
      selected_drives: [],
      scan_progress: null,
      current_session: null,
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
        large_file_thresholds: [100 * 1024 * 1024, 500 * 1024 * 1024, 1024 * 1024 * 1024, 5 * 1024 * 1024 * 1024],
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
    vi.clearAllMocks();
  });

  describe('Drive Management', () => {
    it('sets drives correctly', () => {
      const drives = [
        { letter: 'C', label: 'System', filesystem: 'NTFS', total_space: 100000000000, used_space: 50000000000, free_space: 50000000000, drive_type: 'fixed' as const, is_accessible: true, is_system_drive: true },
        { letter: 'D', label: 'Data', filesystem: 'NTFS', total_space: 200000000000, used_space: 100000000000, free_space: 100000000000, drive_type: 'fixed' as const, is_accessible: true, is_system_drive: false },
      ];
      useStore.getState().setDrives(drives);
      expect(useStore.getState().drives).toEqual(drives);
    });

    it('sets selected drives', () => {
      useStore.getState().setSelectedDrives(['C', 'D']);
      expect(useStore.getState().selected_drives).toEqual(['C', 'D']);
    });

    it('toggles drive selection', () => {
      useStore.getState().setSelectedDrives(['C']);
      expect(useStore.getState().selected_drives).toContain('C');
      
      useStore.getState().toggleDrive('C');
      expect(useStore.getState().selected_drives).not.toContain('C');
      
      useStore.getState().toggleDrive('D');
      expect(useStore.getState().selected_drives).toContain('D');
    });
  });

  describe('Scan Progress', () => {
    it('sets scan progress', () => {
      const progress = {
        stage: 'scanning' as const,
        current_path: 'C:\\Users\\Test',
        files_scanned: 1000,
        directories_scanned: 100,
        total_size: 1000000,
        errors: 0,
        start_time: Date.now(),
      };
      useStore.getState().setScanProgress(progress);
      expect(useStore.getState().scan_progress).toEqual(progress);
    });

    it('clears scan progress', () => {
      useStore.getState().setScanProgress(null);
      expect(useStore.getState().scan_progress).toBeNull();
    });
  });

  describe('Session Management', () => {
    it('sets current session', () => {
      const session = {
        id: 1,
        drive_letters: ['C'],
        started_at: Date.now(),
        completed_at: undefined,
        status: 'running' as const,
        total_files: 1000,
        total_directories: 100,
        total_size: 1000000,
        error_count: 0,
      };
      useStore.getState().setCurrentSession(session);
      expect(useStore.getState().current_session).toEqual(session);
    });

    it('clears current session', () => {
      useStore.getState().setCurrentSession(null);
      expect(useStore.getState().current_session).toBeNull();
    });
  });

  describe('Category Stats', () => {
    it('sets category stats', () => {
      const stats = [
        { category: 'images' as const, count: 100, total_size: 1000000, percentage: 50 },
        { category: 'videos' as const, count: 10, total_size: 1000000, percentage: 50 },
      ];
      useStore.getState().setCategoryStats(stats);
      expect(useStore.getState().category_stats).toEqual(stats);
    });
  });

  describe('Large Files', () => {
    it('sets large files', () => {
      const files = [
        { path: 'C:\\large.mp4', name: 'large.mp4', size: 2000000000, extension: 'mp4', category: 'videos' as const, modified_at: Date.now(), parent_path: 'C:\\Videos' },
      ];
      useStore.getState().setLargeFiles(files);
      expect(useStore.getState().large_files).toHaveLength(1);
    });
  });

  describe('Duplicate Groups', () => {
    it('sets duplicate groups', () => {
      const groups = [
        {
          id: 1,
          hash: 'abc123',
          size: 1000000,
          file_count: 2,
          files: [
            { path: 'C:\\file1.txt', name: 'file1.txt', size: 1000, modified_at: Date.now(), hash: 'abc123' },
            { path: 'D:\\file2.txt', name: 'file2.txt', size: 1000, modified_at: Date.now(), hash: 'abc123' },
          ],
          potential_reclaimable: 1000,
        },
      ];
      useStore.getState().setDuplicateGroups(groups);
      expect(useStore.getState().duplicate_groups).toHaveLength(1);
    });
  });

  describe('Recommendations', () => {
    it('sets recommendations', () => {
      const recommendations = [
        {
          id: 1,
          rec_type: 'temporary_files' as const,
          path: 'C:\\temp\\file.tmp',
          name: 'file.tmp',
          size: 1000,
          category: 'temporary' as const,
          risk_level: 'green' as const,
          reason: 'Temporary file',
          description: 'Temporary file, 10 days old',
          estimated_reclaimable: 1000,
          is_eligible: true,
          scan_session_id: 1,
        },
      ];
      useStore.getState().setRecommendations(recommendations);
      expect(useStore.getState().recommendations).toHaveLength(1);
    });

    it('clears selection when recommendations are set', () => {
      useStore.getState().setRecommendations([
        { id: 1, rec_type: 'temporary_files', path: 'C:\\temp\\file.tmp', name: 'file.tmp', size: 1000, category: 'temporary', risk_level: 'green', reason: 'test', description: 'test', estimated_reclaimable: 1000, is_eligible: true, scan_session_id: 1 },
      ]);
      useStore.getState().toggleRecommendation(1);
      expect(useStore.getState().selected_recommendations.has(1)).toBe(true);

      useStore.getState().setRecommendations([]);
      expect(useStore.getState().selected_recommendations.size).toBe(0);
    });

    it('toggles recommendation selection', () => {
      useStore.getState().setRecommendations([
        { id: 1, rec_type: 'temporary_files', path: 'C:\\temp\\file.tmp', name: 'file.tmp', size: 1000, category: 'temporary', risk_level: 'green', reason: 'test', description: 'test', estimated_reclaimable: 1000, is_eligible: true, scan_session_id: 1 },
      ]);
      
      useStore.getState().toggleRecommendation(1);
      expect(useStore.getState().selected_recommendations.has(1)).toBe(true);
      
      useStore.getState().toggleRecommendation(1);
      expect(useStore.getState().selected_recommendations.has(1)).toBe(false);
    });

    it('selects all recommendations with specific risk level', () => {
      useStore.getState().setRecommendations([
        { id: 1, rec_type: 'temporary_files', path: 'C:\\temp\\file1.tmp', name: 'file1.tmp', size: 1000, category: 'temporary', risk_level: 'green', reason: 'test', description: 'test', estimated_reclaimable: 1000, is_eligible: true, scan_session_id: 1 },
        { id: 2, rec_type: 'app_cache', path: 'C:\\cache\\file2.tmp', name: 'file2.tmp', size: 2000, category: 'temporary', risk_level: 'green', reason: 'test', description: 'test', estimated_reclaimable: 2000, is_eligible: true, scan_session_id: 1 },
        { id: 3, rec_type: 'crash_dumps', path: 'C:\\dumps\\dump.dmp', name: 'dump.dmp', size: 3000, category: 'temporary', risk_level: 'yellow', reason: 'test', description: 'test', estimated_reclaimable: 3000, is_eligible: true, scan_session_id: 1 },
      ]);
      
      useStore.getState().selectAllRecommendations('green');
      expect(useStore.getState().selected_recommendations.size).toBe(2);
      expect(useStore.getState().selected_recommendations.has(1)).toBe(true);
      expect(useStore.getState().selected_recommendations.has(2)).toBe(true);
      expect(useStore.getState().selected_recommendations.has(3)).toBe(false);
    });

    it('clears recommendation selection', () => {
      useStore.getState().setRecommendations([
        { id: 1, rec_type: 'temporary_files', path: 'C:\\temp\\file.tmp', name: 'file.tmp', size: 1000, category: 'temporary', risk_level: 'green', reason: 'test', description: 'test', estimated_reclaimable: 1000, is_eligible: true, scan_session_id: 1 },
      ]);
      useStore.getState().toggleRecommendation(1);
      expect(useStore.getState().selected_recommendations.size).toBe(1);
      
      useStore.getState().clearRecommendationSelection();
      expect(useStore.getState().selected_recommendations.size).toBe(0);
    });
  });

  describe('Cleanup History', () => {
    it('sets cleanup history', () => {
      const history = [
        { id: 1, scan_session_id: 1, started_at: Date.now(), completed_at: Date.now(), status: 'completed' as const, total_selected: 10, total_size: 1000000, succeeded_count: 10, failed_count: 0, method: 'recycle_bin' as const },
      ];
      useStore.getState().setCleanupHistory(history);
      expect(useStore.getState().cleanup_history).toHaveLength(1);
    });
  
    it('adds cleanup operation', () => {
      const operation = { id: 1, scan_session_id: 1, started_at: Date.now(), completed_at: undefined, status: 'running' as const, total_selected: 5, total_size: 500000, succeeded_count: 0, failed_count: 0, method: 'recycle_bin' as const };
      useStore.getState().addCleanupOperation(operation);
      expect(useStore.getState().cleanup_history).toHaveLength(1);
      expect(useStore.getState().cleanup_history[0]).toEqual(operation);
    });
  
    it('updates cleanup operation', () => {
      useStore.getState().setCleanupHistory([{ id: 1, scan_session_id: 1, started_at: Date.now(), completed_at: undefined, status: 'running' as const, total_selected: 5, total_size: 500000, succeeded_count: 0, failed_count: 0, method: 'recycle_bin' as const }]);
      useStore.getState().updateCleanupOperation(1, { status: 'completed', succeeded_count: 5, failed_count: 0, completed_at: Date.now() });
      expect(useStore.getState().cleanup_history[0].status).toBe('completed');
      expect(useStore.getState().cleanup_history[0].succeeded_count).toBe(5);
    });
  });

  describe('Settings', () => {
    it('updates settings partially', () => {
      useStore.getState().setSettings({ theme: 'light' });
      expect(useStore.getState().settings.theme).toBe('light');
      
      useStore.getState().setSettings({ scan_hidden_files: true });
      expect(useStore.getState().settings.scan_hidden_files).toBe(true);
      expect(useStore.getState().settings.theme).toBe('light'); // Previous setting preserved
    });

    it('updates excluded paths', () => {
      useStore.getState().setSettings({ excluded_paths: ['C:\\Windows\\Temp', 'C:\\Users\\Test\\Exclude'] });
      expect(useStore.getState().settings.excluded_paths).toEqual(['C:\\Windows\\Temp', 'C:\\Users\\Test\\Exclude']);
    });

    it('updates large file thresholds', () => {
      useStore.getState().setSettings({ large_file_thresholds: [50 * 1024 * 1024, 100 * 1024 * 1024] });
      expect(useStore.getState().settings.large_file_thresholds).toEqual([50 * 1024 * 1024, 100 * 1024 * 1024]);
    });
  });

  describe('Scan State', () => {
    it('sets scanning state', () => {
      useStore.getState().setIsScanning(true);
      expect(useStore.getState().is_scanning).toBe(true);
      
      useStore.getState().setIsScanning(false);
      expect(useStore.getState().is_scanning).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('sets last error', () => {
      useStore.getState().setLastError('Test error');
      expect(useStore.getState().last_error).toBe('Test error');
      
      useStore.getState().setLastError(null);
      expect(useStore.getState().last_error).toBeNull();
    });
  });

  describe('Reset Scan Data', () => {
    it('resets all scan data', () => {
      useStore.getState().setCurrentSession({ id: 1, drive_letters: ['C'], started_at: Date.now(), status: 'running', total_files: 100, total_directories: 10, total_size: 1000000, error_count: 0 });
      useStore.getState().setCategoryStats([{ category: 'images', count: 10, total_size: 1000, percentage: 50 }]);
      useStore.getState().setLargeFiles([{ path: 'C:\\large.mp4', name: 'large.mp4', size: 2000000000, extension: 'mp4', category: 'videos', modified_at: Date.now(), parent_path: 'C:\\Videos' }]);
      useStore.getState().setDuplicateGroups([{ id: 1, hash: 'abc', size: 1000, file_count: 2, files: [], potential_reclaimable: 1000 }]);
      useStore.getState().setRecommendations([{ id: 1, rec_type: 'temporary_files', path: 'C:\\temp.tmp', name: 'temp.tmp', size: 1000, category: 'temporary', risk_level: 'green', reason: 'test', description: 'test', estimated_reclaimable: 1000, is_eligible: true, scan_session_id: 1 }]);
      useStore.getState().setScanProgress({ stage: 'scanning', current_path: 'C:\\', files_scanned: 100, directories_scanned: 10, total_size: 1000000, errors: 0, start_time: Date.now() });
      useStore.getState().setIsScanning(true);
      useStore.getState().setLastError('Test error');
      
      useStore.getState().resetScanData();
      
      expect(useStore.getState().scan_progress).toBeNull();
      expect(useStore.getState().current_session).toBeNull();
      expect(useStore.getState().category_stats).toEqual([]);
      expect(useStore.getState().large_files).toEqual([]);
      expect(useStore.getState().duplicate_groups).toEqual([]);
      expect(useStore.getState().recommendations).toEqual([]);
      expect(useStore.getState().selected_recommendations.size).toBe(0);
      expect(useStore.getState().is_scanning).toBe(false);
      expect(useStore.getState().last_error).toBeNull();
    });
  });
});