import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type {
  Drive,
  ScanProgress,
  ScanSession,
  CategoryStats,
  LargeFile,
  DuplicateGroup,
  Recommendation,
  CleanupOperation,
  QuarantineRecord,
  UserSettings,
  FolderNode,
  ExtensionStat,
} from '@/types';

export const drivesApi = {
  getDrives: () => invoke<Drive[]>('get_drives'),
  refreshDrive: (letter: string) => invoke<Drive>('refresh_drive', { letter }),
  getDriveInfo: (letter: string) => invoke<Drive>('get_drive_info', { letter }),
};

export const scannerApi = {
  startScan: (driveLetters: string[], scanType?: string) => invoke<ScanSession>('start_scan', { driveLetters, scanType }),
  cancelScan: () => invoke<void>('cancel_scan'),
  
  onScanProgress: (callback: (progress: ScanProgress) => void) => 
    listen('scan-progress', (event) => callback(event.payload as ScanProgress)),
  onScanCompleted: (callback: (session: ScanSession) => void) => 
    listen('scan-completed', (event) => callback(event.payload as ScanSession)),
  onScanError: (callback: (error: string) => void) => 
    listen('scan-error', (event) => callback(event.payload as string)),
  onScanCancelled: (callback: () => void) => 
    listen('scan-cancelled', () => callback()),
};

export const analyzerApi = {
  analyzeStorage: (scanSessionId: number) => invoke<CategoryStats[]>('analyze_storage', { scanSessionId }),
  getLargeFiles: (scanSessionId: number, threshold: number, limit: number) => 
    invoke<LargeFile[]>('get_large_files', { scanSessionId, threshold, limit }),
  findDuplicates: (scanSessionId: number, minSize: number) => 
    invoke<DuplicateGroup[]>('find_duplicates', { scanSessionId, minSize }),
  generateRecommendations: (scanSessionId: number) => 
    invoke<Recommendation[]>('generate_recommendations', { scanSessionId }),
  getFolderTree: (scanSessionId: number, driveLetter: string, maxDepth: number) => 
    invoke<FolderNode[]>('get_folder_tree', { scanSessionId, driveLetter, maxDepth }),
  getExtensionStats: (scanSessionId: number, driveLetter: string) => 
    invoke<ExtensionStat[]>('get_extension_stats', { scanSessionId, driveLetter }),
};

export const recommendationsApi = {
  getRecommendations: (scanSessionId: number) => 
    invoke<Recommendation[]>('get_recommendations', { scanSessionId }),
};

export const cleanerApi = {
  cleanupFiles: (scanSessionId: number, fileRequests: { path: string; rec_type: string }[], method: string) => 
    invoke<CleanupOperation>('cleanup_files', { scanSessionId, fileRequests, method }),
  restoreFromQuarantine: (quarantineId: number) => 
    invoke<void>('restore_from_quarantine', { quarantineId }),
  getQuarantineSize: () => invoke<number>('get_quarantine_size'),
  clearQuarantine: (olderThanDays?: number) => 
    invoke<number>('clear_quarantine', { olderThanDays }),
};

export const historyApi = {
  getScanHistory: (limit: number) => invoke<ScanSession[]>('get_scan_history', { limit }),
  getCleanupHistory: (limit: number) => invoke<CleanupOperation[]>('get_cleanup_history', { limit }),
  getQuarantineRecords: (limit: number) => invoke<QuarantineRecord[]>('get_quarantine_records', { limit }),
};

export const settingsApi = {
  getSettings: () => invoke<UserSettings>('get_settings'),
  updateSettings: (settings: UserSettings) => invoke<void>('update_settings', { settings }),
  vacuumDatabase: () => invoke<void>('vacuum_database'),
  reindexDatabase: () => invoke<void>('reindex_database'),
};